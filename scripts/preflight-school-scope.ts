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

function assertSafeScopeSet(scopes: Set<string>) {
  const ordered = [...scopes].sort();
  if (ordered.length > 1) {
    throw new Error(
      `Refusing schema push: database contains multiple school scopes (${ordered.join(", ")}).`,
    );
  }

  const scope = ordered[0];
  if (scope && scope !== LEGACY_SCOPE && scope !== DEPLOYMENT_SCHOOL_ID) {
    throw new Error(
      `Refusing schema push: database belongs to school scope ${scope}, not ${DEPLOYMENT_SCHOOL_ID}.`,
    );
  }
}

async function main() {
  const tableRows = await prisma.$queryRawUnsafe<NamedRow[]>(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  );
  const tables = new Set(tableRows.map((row) => row.name));
  const schoolScopes = new Set<string>();
  const rowScopes = new Set<string>();
  const populatedLegacyTables: string[] = [];

  if (tables.has("School")) {
    const schools = await prisma.$queryRawUnsafe<SchoolRow[]>(
      'SELECT DISTINCT "id" FROM "School"',
    );
    for (const school of schools) {
      if (!school.id) throw new Error("Refusing schema push: School contains an empty id.");
      schoolScopes.add(school.id);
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
      populatedLegacyTables.push(table);
      continue;
    }

    const rows = await prisma.$queryRawUnsafe<ScopeRow[]>(
      `SELECT DISTINCT "schoolId" FROM ${quotedTable}`,
    );
    for (const row of rows) {
      if (!row.schoolId) {
        throw new Error(`Refusing schema push: ${table} contains an empty schoolId.`);
      }
      rowScopes.add(row.schoolId);
    }
  }

  if (populatedLegacyTables.length > 0) {
    const preparedLegacyParent =
      schoolScopes.size === 1 && schoolScopes.has(LEGACY_SCOPE) && rowScopes.size === 0;
    if (rowScopes.size > 0 || (schoolScopes.size > 0 && !preparedLegacyParent)) {
      throw new Error(
        `Refusing schema push: database mixes unscoped legacy rows (${populatedLegacyTables.join(", ")}) with scoped school data.`,
      );
    }
  }

  const scopes = new Set([...schoolScopes, ...rowScopes]);
  assertSafeScopeSet(scopes);

  if (populatedLegacyTables.length > 0) {
    console.log(
      `School scope preflight passed: legacy unscoped data will migrate to ${DEPLOYMENT_SCHOOL_ID}.`,
    );
  } else if (scopes.size === 0) {
    console.log(`School scope preflight passed: empty database will use ${DEPLOYMENT_SCHOOL_ID}.`);
  } else {
    console.log(`School scope preflight passed: ${[...scopes][0]}.`);
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
