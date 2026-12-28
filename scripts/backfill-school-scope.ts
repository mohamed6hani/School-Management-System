import { PrismaClient, type Prisma } from "../src/generated/prisma/index.js";
import { DEPLOYMENT_SCHOOL_ID } from "../src/lib/deployment.js";

const prisma = new PrismaClient();
const LEGACY_SCOPE = "core-academy";

async function distinctScopes(client: Prisma.TransactionClient): Promise<Set<string>> {
  const [schools, ...rows] = await Promise.all([
    client.school.findMany({ select: { id: true } }),
    client.user.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.department.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.term.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.course.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.classSection.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.enrollment.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.guardian.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.syllabus.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.assessment.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.grade.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.announcement.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    client.auditEvent.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
  ]);
  return new Set([
    ...schools.map((school) => school.id),
    ...rows.flat().map((row) => row.schoolId),
  ]);
}

function assertSafeScopeSet(scopes: Set<string>) {
  const ordered = [...scopes].sort();
  if (ordered.length > 1) {
    throw new Error(
      `Refusing dedicated-school backfill: database contains multiple school scopes (${ordered.join(", ")}).`,
    );
  }

  const scope = ordered[0];
  if (scope && scope !== LEGACY_SCOPE && scope !== DEPLOYMENT_SCHOOL_ID) {
    throw new Error(
      `Refusing dedicated-school backfill: database belongs to school scope ${scope}, not ${DEPLOYMENT_SCHOOL_ID}.`,
    );
  }
}

async function main() {
  await prisma.$transaction(async (tx) => {
    // Composite tenant FKs form a connected graph (User ↔ Department ↔ Course
    // ↔ Section, plus enrollments/grades/etc.). SQLite checks them immediately
    // by default, so changing one table first would fail while its dependants
    // still carry the legacy scope. Defer only until this transaction's commit;
    // the explicit foreign_key_check below still runs before any change lands.
    await tx.$executeRawUnsafe("PRAGMA defer_foreign_keys = ON");
    const deferState = await tx.$queryRawUnsafe<Array<{ defer_foreign_keys: bigint | number }>>(
      "PRAGMA defer_foreign_keys",
    );
    if (Number(deferState[0]?.defer_foreign_keys ?? 0) !== 1) {
      throw new Error("SQLite refused to defer foreign keys for the atomic school-scope rewrite.");
    }

    assertSafeScopeSet(await distinctScopes(tx));

    await tx.school.upsert({
      where: { id: DEPLOYMENT_SCHOOL_ID },
      create: {
        id: DEPLOYMENT_SCHOOL_ID,
        name: process.env.CORE_SCHOOL_NAME?.trim() || "CORE Academy",
      },
      update: {},
    });

    const schoolId = DEPLOYMENT_SCHOOL_ID;
    const legacyRows = { schoolId: LEGACY_SCOPE };
    await tx.user.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.department.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.term.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.course.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.classSection.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.enrollment.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.guardian.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.syllabus.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.assessment.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.grade.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.announcement.updateMany({ where: legacyRows, data: { schoolId } });
    await tx.auditEvent.updateMany({ where: legacyRows, data: { schoolId } });

    // A dedicated database has exactly one tenant identity. This runs only
    // after every child row points at the active school.
    await tx.school.deleteMany({ where: { id: { not: schoolId } } });

    const finalScopes = await distinctScopes(tx);
    if (finalScopes.size !== 1 || !finalScopes.has(schoolId)) {
      throw new Error(
        `School-scope backfill did not converge on ${schoolId} (${[...finalScopes].sort().join(", ") || "none"}).`,
      );
    }

    // Verify before commit so unrelated FK corruption rolls the scope rewrite
    // back instead of returning an error after destructive changes.
    const violations = await tx.$queryRawUnsafe<unknown[]>("PRAGMA foreign_key_check");
    if (violations.length > 0) {
      throw new Error(`School-scope backfill left ${violations.length} foreign-key violation(s).`);
    }
  });

  console.log(`School scope verified: ${DEPLOYMENT_SCHOOL_ID}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
