import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const PROJECT_ROOT = fileURLToPath(new URL("../../", import.meta.url));

function prismaInvocation() {
  if (process.env.npm_execpath) {
    return { command: process.execPath, prefix: [process.env.npm_execpath] };
  }
  return {
    command: process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    prefix: [] as string[],
  };
}

function expectForeignKey(write: Promise<unknown>) {
  return assert.rejects(write, (error: unknown) => {
    const candidate = error as { code?: string; message?: string };
    return candidate.code === "P2003" || /foreign key constraint/i.test(candidate.message ?? "");
  });
}

test("school-owned relations reject cross-school references", async () => {
  const tempDirectory = await mkdtemp(join(tmpdir(), "core-education-tenant-"));
  const databasePath = join(tempDirectory, "tenant.db");
  const databaseUrl = `file:${databasePath.replaceAll("\\", "/")}`;

  try {
    const invocation = prismaInvocation();
    const push = spawnSync(
      invocation.command,
      [...invocation.prefix, "exec", "prisma", "db", "push", "--skip-generate"],
      {
        cwd: PROJECT_ROOT,
        env: { ...process.env, DATABASE_URL: databaseUrl },
        encoding: "utf8",
      },
    );
    assert.equal(push.status, 0, `${push.error ?? ""}\n${push.stdout}\n${push.stderr}`);

    const { PrismaClient } = await import("../generated/prisma/index.js");
    const prisma = new PrismaClient({ datasourceUrl: databaseUrl });

    try {
      await prisma.school.createMany({
        data: [
          { id: "school-a", name: "School A" },
          { id: "school-b", name: "School B" },
        ],
      });

      await prisma.user.createMany({
        data: [
          { id: "parent-a", schoolId: "school-a", name: "Parent A", email: "parent-a@example.test" },
          { id: "student-a", schoolId: "school-a", name: "Student A", email: "student-a@example.test" },
          { id: "teacher-a", schoolId: "school-a", name: "Teacher A", email: "teacher-a@example.test" },
          { id: "student-b", schoolId: "school-b", name: "Student B", email: "student-b@example.test" },
          { id: "teacher-b", schoolId: "school-b", name: "Teacher B", email: "teacher-b@example.test" },
        ],
      });

      await prisma.department.createMany({
        data: [
          { id: "department-a", schoolId: "school-a", code: "A", name: "Department A" },
          { id: "department-b", schoolId: "school-b", code: "B", name: "Department B" },
        ],
      });
      await prisma.term.createMany({
        data: [
          {
            id: "term-a",
            schoolId: "school-a",
            name: "Term A",
            startsOn: new Date("2026-01-01"),
            endsOn: new Date("2026-06-01"),
          },
          {
            id: "term-b",
            schoolId: "school-b",
            name: "Term B",
            startsOn: new Date("2026-01-01"),
            endsOn: new Date("2026-06-01"),
          },
        ],
      });
      await prisma.course.create({
        data: {
          id: "course-a",
          schoolId: "school-a",
          departmentId: "department-a",
          code: "COURSE-A",
          title: "Course A",
        },
      });
      await prisma.classSection.create({
        data: {
          id: "section-a",
          schoolId: "school-a",
          code: "SECTION-A",
          courseId: "course-a",
          termId: "term-a",
          teacherId: "teacher-a",
        },
      });
      await prisma.assessment.create({
        data: {
          id: "assessment-a",
          schoolId: "school-a",
          sectionId: "section-a",
          title: "Assessment A",
        },
      });

      await expectForeignKey(
        prisma.guardian.create({
          data: { schoolId: "school-a", parentId: "parent-a", studentId: "student-b" },
        }),
      );
      await expectForeignKey(
        prisma.course.create({
          data: {
            id: "cross-course",
            schoolId: "school-a",
            departmentId: "department-b",
            code: "CROSS",
            title: "Cross-school course",
          },
        }),
      );
      await expectForeignKey(
        prisma.user.update({
          where: { id: "teacher-a" },
          data: { departmentId: "department-b" },
        }),
      );
      await expectForeignKey(
        prisma.department.update({
          where: { id: "department-a" },
          data: { headId: "teacher-b" },
        }),
      );
      await expectForeignKey(
        prisma.classSection.create({
          data: {
            id: "cross-section",
            schoolId: "school-a",
            code: "CROSS-SECTION",
            courseId: "course-a",
            termId: "term-b",
            teacherId: "teacher-a",
          },
        }),
      );
      await expectForeignKey(
        prisma.classSection.create({
          data: {
            id: "cross-teacher-section",
            schoolId: "school-a",
            code: "CROSS-TEACHER",
            courseId: "course-a",
            termId: "term-a",
            teacherId: "teacher-b",
          },
        }),
      );
      await expectForeignKey(
        prisma.enrollment.create({
          data: { schoolId: "school-a", studentId: "student-b", sectionId: "section-a" },
        }),
      );
      await expectForeignKey(
        prisma.syllabus.create({
          data: {
            schoolId: "school-a",
            sectionId: "section-a",
            authorId: "teacher-b",
            title: "Cross-school syllabus",
          },
        }),
      );
      await expectForeignKey(
        prisma.assessment.create({
          data: {
            id: "cross-assessment",
            schoolId: "school-b",
            sectionId: "section-a",
            title: "Cross-school assessment",
          },
        }),
      );
      await expectForeignKey(
        prisma.grade.create({
          data: {
            schoolId: "school-a",
            assessmentId: "assessment-a",
            studentId: "student-b",
          },
        }),
      );
      await expectForeignKey(
        prisma.grade.create({
          data: {
            schoolId: "school-a",
            assessmentId: "assessment-a",
            studentId: "student-a",
            gradedById: "teacher-b",
          },
        }),
      );
      await expectForeignKey(
        prisma.announcement.create({
          data: {
            schoolId: "school-a",
            authorId: "teacher-b",
            title: "Cross-school announcement",
            body: "This must not be accepted.",
          },
        }),
      );
      await expectForeignKey(
        prisma.auditEvent.create({
          data: { schoolId: "school-a", actorId: "teacher-b", action: "cross-school" },
        }),
      );

      await prisma.guardian.create({
        data: { schoolId: "school-a", parentId: "parent-a", studentId: "student-a" },
      });
      assert.equal(await prisma.guardian.count({ where: { schoolId: "school-a" } }), 1);
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
