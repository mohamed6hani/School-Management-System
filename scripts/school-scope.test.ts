import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { PrismaClient } from "../src/generated/prisma/index.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");

function databaseUrl(path: string): string {
  return `file:${path.replaceAll("\\", "/")}`;
}

function environment(path: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DATABASE_URL: databaseUrl(path),
    CORE_SCHOOL_ID: "school-a",
    NODE_ENV: "production",
  };
}

function run(args: string[], env: NodeJS.ProcessEnv): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, args, {
    cwd: projectRoot,
    env,
    encoding: "utf8",
  });
}

function runPrismaPush(env: NodeJS.ProcessEnv) {
  const result = run(
    [
      prismaCli,
      "db",
      "push",
      "--schema",
      join(projectRoot, "prisma", "schema.prisma"),
      "--skip-generate",
    ],
    env,
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

function runScopeScript(
  name:
    | "preflight-school-scope.ts"
    | "prepare-school-scope.ts"
    | "backfill-school-scope.ts",
  env: NodeJS.ProcessEnv,
) {
  return run(["--import", "tsx", join(projectRoot, "scripts", name)], env);
}

function client(path: string) {
  return new PrismaClient({ datasources: { db: { url: databaseUrl(path) } } });
}

async function withDatabase(
  callback: (path: string, env: NodeJS.ProcessEnv) => Promise<void>,
) {
  const directory = mkdtempSync(join(tmpdir(), "education-school-scope-"));
  const path = join(directory, "review.db");
  const env = environment(path);
  try {
    runPrismaPush(env);
    await callback(path, env);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("legacy schema push keeps valid school foreign keys before backfill", async () => {
  const directory = mkdtempSync(join(tmpdir(), "education-legacy-upgrade-"));
  const path = join(directory, "legacy.db");
  const env = environment(path);

  try {
    let prisma = client(path);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE "User" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "emailVerified" BOOLEAN NOT NULL DEFAULT false,
        "image" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'STUDENT',
        "title" TEXT,
        "bio" TEXT,
        "nationalId" TEXT,
        "departmentId" TEXT
      )
    `);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "User" ("id", "name", "email", "createdAt", "updatedAt")
       VALUES ('legacy-user', 'Legacy User', 'legacy@example.test', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    );
    await prisma.$disconnect();

    const preflight = runScopeScript("preflight-school-scope.ts", env);
    assert.equal(preflight.status, 0, preflight.stderr || preflight.stdout);
    const prepare = runScopeScript("prepare-school-scope.ts", env);
    assert.equal(prepare.status, 0, prepare.stderr || prepare.stdout);

    // An interruption here must be restartable: the prepared legacy School
    // parent exists while the old populated tables are still unscoped.
    const retryPreflight = runScopeScript("preflight-school-scope.ts", env);
    assert.equal(retryPreflight.status, 0, retryPreflight.stderr || retryPreflight.stdout);
    const retryPrepare = runScopeScript("prepare-school-scope.ts", env);
    assert.equal(retryPrepare.status, 0, retryPrepare.stderr || retryPrepare.stdout);
    runPrismaPush(env);

    prisma = client(path);
    assert.deepEqual(await prisma.school.findMany({ select: { id: true } }), [
      { id: "core-academy" },
    ]);
    assert.deepEqual(await prisma.user.findMany({ select: { schoolId: true } }), [
      { schoolId: "core-academy" },
    ]);
    assert.equal(
      (await prisma.$queryRawUnsafe<unknown[]>("PRAGMA foreign_key_check")).length,
      0,
    );
    await prisma.$disconnect();

    const backfill = runScopeScript("backfill-school-scope.ts", env);
    assert.equal(backfill.status, 0, backfill.stderr || backfill.stdout);
    prisma = client(path);
    assert.deepEqual(await prisma.school.findMany({ select: { id: true } }), [
      { id: "school-a" },
    ]);
    assert.deepEqual(await prisma.user.findMany({ select: { schoolId: true } }), [
      { schoolId: "school-a" },
    ]);
    await prisma.$disconnect();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("preflight and backfill refuse mixed legacy and active scopes without mutation", async () => {
  await withDatabase(async (path, env) => {
    let prisma = client(path);
    await prisma.school.createMany({
      data: [
        { id: "core-academy", name: "Legacy or real school" },
        { id: "school-a", name: "Target school" },
      ],
    });
    await prisma.user.createMany({
      data: [
        {
          id: "legacy-user",
          name: "Legacy",
          email: "legacy@example.test",
          schoolId: "core-academy",
        },
        {
          id: "target-user",
          name: "Target",
          email: "target@example.test",
          schoolId: "school-a",
        },
      ],
    });
    await prisma.$disconnect();

    const preflight = runScopeScript("preflight-school-scope.ts", env);
    assert.notEqual(preflight.status, 0);
    assert.match(preflight.stderr, /multiple school scopes \(core-academy, school-a\)/);

    const backfill = runScopeScript("backfill-school-scope.ts", env);
    assert.notEqual(backfill.status, 0);
    assert.match(backfill.stderr, /multiple school scopes \(core-academy, school-a\)/);

    prisma = client(path);
    assert.deepEqual(
      await prisma.school.findMany({ orderBy: { id: "asc" }, select: { id: true } }),
      [{ id: "core-academy" }, { id: "school-a" }],
    );
    assert.deepEqual(
      await prisma.user.groupBy({
        by: ["schoolId"],
        orderBy: { schoolId: "asc" },
        _count: { _all: true },
      }),
      [
        { schoolId: "core-academy", _count: { _all: 1 } },
        { schoolId: "school-a", _count: { _all: 1 } },
      ],
    );
    await prisma.$disconnect();
  });
});

test("a single legacy scope migrates transactionally to the configured school", async () => {
  await withDatabase(async (path, env) => {
    let prisma = client(path);
    await prisma.school.create({ data: { id: "core-academy", name: "Legacy school" } });
    await prisma.department.create({
      data: { id: "department", code: "SCI", name: "Science", schoolId: "core-academy" },
    });
    await prisma.user.createMany({
      data: [
        {
          id: "teacher",
          name: "Teacher",
          email: "teacher@example.test",
          departmentId: "department",
          schoolId: "core-academy",
        },
        {
          id: "student",
          name: "Student",
          email: "student@example.test",
          schoolId: "core-academy",
        },
        {
          id: "parent",
          name: "Parent",
          email: "parent@example.test",
          schoolId: "core-academy",
        },
      ],
    });
    await prisma.department.update({
      where: { id: "department" },
      data: { headId: "teacher" },
    });
    await prisma.term.create({
      data: {
        id: "term",
        name: "Legacy term",
        startsOn: new Date("2026-01-01"),
        endsOn: new Date("2026-06-01"),
        schoolId: "core-academy",
      },
    });
    await prisma.course.create({
      data: {
        id: "course",
        code: "SCI-1",
        title: "Science",
        departmentId: "department",
        schoolId: "core-academy",
      },
    });
    await prisma.classSection.create({
      data: {
        id: "section",
        code: "SCI-1-A",
        courseId: "course",
        termId: "term",
        teacherId: "teacher",
        schoolId: "core-academy",
      },
    });
    await prisma.enrollment.create({
      data: {
        studentId: "student",
        sectionId: "section",
        schoolId: "core-academy",
      },
    });
    await prisma.guardian.create({
      data: {
        parentId: "parent",
        studentId: "student",
        schoolId: "core-academy",
      },
    });
    await prisma.syllabus.create({
      data: {
        sectionId: "section",
        title: "Legacy syllabus",
        authorId: "teacher",
        schoolId: "core-academy",
      },
    });
    await prisma.assessment.create({
      data: {
        id: "assessment",
        sectionId: "section",
        title: "Legacy assessment",
        schoolId: "core-academy",
      },
    });
    await prisma.grade.create({
      data: {
        assessmentId: "assessment",
        studentId: "student",
        gradedById: "teacher",
        score: 90,
        schoolId: "core-academy",
      },
    });
    await prisma.announcement.create({
      data: {
        title: "Legacy announcement",
        body: "Body",
        authorId: "teacher",
        schoolId: "core-academy",
      },
    });
    await prisma.auditEvent.create({
      data: { action: "legacy", actorId: "teacher", schoolId: "core-academy" },
    });
    await prisma.$disconnect();

    const preflight = runScopeScript("preflight-school-scope.ts", env);
    assert.equal(preflight.status, 0, preflight.stderr || preflight.stdout);
    const backfill = runScopeScript("backfill-school-scope.ts", env);
    assert.equal(backfill.status, 0, backfill.stderr || backfill.stdout);

    prisma = client(path);
    assert.deepEqual(await prisma.school.findMany({ select: { id: true } }), [
      { id: "school-a" },
    ]);
    const scopeRows = await Promise.all([
      prisma.user.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.department.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.term.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.course.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.classSection.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.enrollment.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.guardian.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.syllabus.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.assessment.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.grade.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.announcement.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
      prisma.auditEvent.findMany({ distinct: ["schoolId"], select: { schoolId: true } }),
    ]);
    assert.deepEqual(new Set(scopeRows.flat().map((row) => row.schoolId)), new Set(["school-a"]));
    const violations = await prisma.$queryRawUnsafe<unknown[]>("PRAGMA foreign_key_check");
    assert.equal(violations.length, 0);
    await prisma.$disconnect();
  });
});

test("foreign-key verification failure rolls the scope rewrite back", async () => {
  await withDatabase(async (path, env) => {
    let prisma = client(path);
    await prisma.school.create({ data: { id: "core-academy", name: "Legacy school" } });
    await prisma.user.create({
      data: {
        id: "legacy-user",
        name: "Legacy",
        email: "legacy@example.test",
        schoolId: "core-academy",
      },
    });
    await prisma.$executeRawUnsafe("PRAGMA foreign_keys = OFF");
    await prisma.$executeRawUnsafe(
      `INSERT INTO "Session"
        ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId")
       VALUES
        ('broken-session', 4102444800000, 'broken-token', 0, 0, 'missing-user')`,
    );
    await prisma.$executeRawUnsafe("PRAGMA foreign_keys = ON");
    assert.equal((await prisma.$queryRawUnsafe<unknown[]>("PRAGMA foreign_key_check")).length, 1);
    await prisma.$disconnect();

    const backfill = runScopeScript("backfill-school-scope.ts", env);
    assert.notEqual(backfill.status, 0);
    assert.match(backfill.stderr, /foreign-key violation/);

    prisma = client(path);
    assert.deepEqual(await prisma.school.findMany({ select: { id: true } }), [
      { id: "core-academy" },
    ]);
    assert.deepEqual(await prisma.user.findMany({ select: { schoolId: true } }), [
      { schoolId: "core-academy" },
    ]);
    await prisma.$disconnect();
  });
});
