import { PrismaClient } from "../src/generated/prisma/index.js";
import { DEPLOYMENT_SCHOOL_ID } from "../src/lib/deployment.js";

const prisma = new PrismaClient();
const LEGACY_SCOPE = "core-academy";
const SCHOOL_OWNED_TABLES = [
  "User",
  "Department",
  "Term",
  "Course",
  "ClassSection",
  "Enrollment",
  "Guardian",
  "Syllabus",
  "Assessment",
  "Grade",
  "Announcement",
  "AuditEvent",
] as const;

type NamedRow = { name: string };
type CountRow = { rowCount: bigint | number };
type ScopeRow = { schoolId: string | null };
type SchoolRow = { id: string | null };

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

async function main() {
  const tableRows = await prisma.$queryRawUnsafe<NamedRow[]>(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  );
  const tables = new Set(tableRows.map((row) => row.name));
  const schoolScopes = new Set<string>();
  const rowScopes = new Set<string>();
  let hasPopulatedUnscopedTable = false;

  if (tables.has("School")) {
    const schools = await prisma.$queryRawUnsafe<SchoolRow[]>(
      'SELECT DISTINCT "id" FROM "School"',
    );
    for (const school of schools) {
      if (school.id) schoolScopes.add(school.id);
    }
  }

  for (const table of SCHOOL_OWNED_TABLES) {
    if (!tables.has(table)) continue;
    const quotedTable = quoteIdentifier(table);
    const countRows = await prisma.$queryRawUnsafe<CountRow[]>(
      `SELECT COUNT(*) AS rowCount FROM ${quotedTable}`,
    );
    if (Number(countRows[0]?.rowCount ?? 0) === 0) continue;

    const columns = await prisma.$queryRawUnsafe<NamedRow[]>(
      `PRAGMA table_info(${quotedTable})`,
    );
    if (!columns.some((column) => column.name === "schoolId")) {
      hasPopulatedUnscopedTable = true;
      continue;
    }

    const rows = await prisma.$queryRawUnsafe<ScopeRow[]>(
      `SELECT DISTINCT "schoolId" FROM ${quotedTable}`,
    );
    for (const row of rows) {
      if (row.schoolId) rowScopes.add(row.schoolId);
    }
  }

  const preparedLegacyParent =
    schoolScopes.size === 1 && schoolScopes.has(LEGACY_SCOPE) && rowScopes.size === 0;
  if (
    (hasPopulatedUnscopedTable &&
      (rowScopes.size > 0 || (schoolScopes.size > 0 && !preparedLegacyParent))) ||
    new Set([...schoolScopes, ...rowScopes]).size > 1
  ) {
    throw new Error(
      "Refusing school-scope preparation: preflight-safe single-scope state is required.",
    );
  }

  const scopes = new Set([...schoolScopes, ...rowScopes]);
  const existingScope = [...scopes][0];
  if (
    existingScope &&
    existingScope !== LEGACY_SCOPE &&
    existingScope !== DEPLOYMENT_SCHOOL_ID
  ) {
    throw new Error(
      `Refusing school-scope preparation: database belongs to ${existingScope}, not ${DEPLOYMENT_SCHOOL_ID}.`,
    );
  }

  const seedScope =
    existingScope ?? (hasPopulatedUnscopedTable ? LEGACY_SCOPE : DEPLOYMENT_SCHOOL_ID);
  const seedName =
    seedScope === DEPLOYMENT_SCHOOL_ID
      ? process.env.CORE_SCHOOL_NAME?.trim() || "CORE Academy"
      : "Legacy CORE Academy scope";

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "School" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `);
    await tx.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "School" ("id", "name", "createdAt", "updatedAt")
       VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      seedScope,
      seedName,
    );
  });

  console.log(`School scope prepared for schema push: ${seedScope}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
