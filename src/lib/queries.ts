import { prisma } from "./prisma";
import { can, isFaculty, ROLES, toRole, type RoleKey } from "./rbac";
import { weightedAverage, cumulativeGpa } from "./grades";
import type { Actor } from "./session";
import { DEPLOYMENT_SCHOOL_ID } from "./deployment";

/** ---------------------------------------------------------------------
 * Student views
 * ------------------------------------------------------------------ */

export async function studentTranscript(studentId: string) {
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, studentId, status: { not: "DROPPED" } },
    include: {
      section: {
        include: {
          course: true,
          term: true,
          teacher: { select: { id: true, name: true, title: true } },
          syllabus: { select: { status: true, title: true, version: true } },
          assessments: {
            orderBy: { dueOn: "asc" },
            include: { grades: { where: { studentId } } },
          },
        },
      },
    },
  });

  const courses = enrollments.map((e) => {
    const items = e.section.assessments.map((a) => ({
      assessment: a,
      grade: a.grades[0] ?? null,
      score: a.grades[0]?.score ?? null,
      maxScore: a.maxScore,
      weight: a.weight,
    }));
    const pct = weightedAverage(items);
    return {
      enrollment: e,
      section: e.section,
      course: e.section.course,
      items,
      pct,
      credits: e.section.course.credits,
    };
  });

  return { courses, gpa: cumulativeGpa(courses) };
}

export type Transcript = Awaited<ReturnType<typeof studentTranscript>>;
export type TranscriptCourse = Transcript["courses"][number];

/** ---------------------------------------------------------------------
 * Family views
 *
 * Every one of these resolves through the Guardian table. The role grants the
 * *shape* of the access; these rows grant the *subjects*. Nothing here trusts
 * a studentId that arrived from the client without `isGuardianOf` first.
 * ------------------------------------------------------------------ */

/** The students a parent answers for. Empty for every other role. */
export async function childIdsOf(parentId: string): Promise<string[]> {
  const links = await prisma.guardian.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, parentId },
    select: { studentId: true },
  });
  return links.map((l) => l.studentId);
}

export async function childrenOf(parentId: string) {
  return prisma.guardian.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, parentId },
    include: {
      student: {
        select: { id: true, name: true, email: true, title: true },
      },
    },
    orderBy: [{ isPrimary: "desc" }, { student: { name: "asc" } }],
  });
}

export async function guardiansOf(studentId: string) {
  return prisma.guardian.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, studentId },
    include: {
      parent: { select: { id: true, name: true, email: true, title: true } },
    },
    orderBy: [{ isPrimary: "desc" }, { parent: { name: "asc" } }],
  });
}

/**
 * The single gate for "may this parent open this student's record". Every
 * family-scoped page calls it with the id from the URL before reading anything.
 */
export async function isGuardianOf(parentId: string, studentId: string) {
  const link = await prisma.guardian.findFirst({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, parentId, studentId },
    select: { id: true },
  });
  return link !== null;
}

/** One transcript per linked child, for the family landing page. */
export async function familyOverview(parentId: string) {
  const links = await childrenOf(parentId);
  return Promise.all(
    links.map(async (link) => ({
      link,
      student: link.student,
      ...(await studentTranscript(link.student.id)),
    })),
  );
}

export interface Contact {
  id: string;
  name: string;
  email: string;
  title: string | null;
  role: RoleKey;
  /** Why this person is on the list — the parent's connection to them. */
  reason: string;
}

const OFFICE_REASON: Partial<Record<RoleKey, string>> = {
  ADMIN: "Registrar — enrolment, transfers and records",
  PRINCIPAL: "Principal — appeals, and the only grade override",
  DIRECTOR: "Institution director",
};

/**
 * A parent's whole view of the staff: the people actually attached to their
 * child, in descending order of relevance — the teachers who mark them, the
 * department heads who own those courses, then the office. This is the
 * parent's edge to every other role, and it is derived from the child's
 * enrolments rather than from a directory the parent has no right to read.
 */
export async function staffContactsFor(studentId: string): Promise<Contact[]> {
  const [enrollments, office] = await Promise.all([
    prisma.enrollment.findMany({
      where: { schoolId: DEPLOYMENT_SCHOOL_ID, studentId, status: { not: "DROPPED" } },
      include: {
        section: {
          include: {
            teacher: { select: { id: true, name: true, email: true, title: true, role: true } },
            course: {
              include: {
                department: {
                  include: {
                    head: { select: { id: true, name: true, email: true, title: true, role: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { section: { code: "asc" } },
    }),
    prisma.user.findMany({
      where: {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        role: { in: ["ADMIN", "PRINCIPAL", "DIRECTOR"] },
      },
      select: { id: true, name: true, email: true, title: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const contacts = new Map<string, Contact>();
  const add = (
    person: { id: string; name: string; email: string; title: string | null; role: string } | null,
    reason: string,
  ) => {
    // First reason wins: a professor who also teaches the child should read as
    // "Teaches Algebra II", not as a distant department head.
    if (!person || contacts.has(person.id)) return;
    contacts.set(person.id, { ...person, role: toRole(person.role), reason });
  };

  for (const e of enrollments) {
    add(e.section.teacher, `Teaches ${e.section.course.title} · ${e.section.code}`);
  }
  for (const e of enrollments) {
    add(e.section.course.department.head, `Head of ${e.section.course.department.name}`);
  }
  for (const person of office) {
    add(person, OFFICE_REASON[toRole(person.role)] ?? ROLES[toRole(person.role)].label);
  }

  return [...contacts.values()];
}

/** ---------------------------------------------------------------------
 * Faculty views
 * ------------------------------------------------------------------ */

export async function teacherSections(teacherId: string) {
  return prisma.classSection.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, teacherId },
    include: {
      course: true,
      term: true,
      syllabus: true,
      _count: { select: { enrollments: true, assessments: true } },
    },
    orderBy: { code: "asc" },
  });
}

export async function sectionGradebook(sectionId: string) {
  const section = await prisma.classSection.findFirst({
    where: { id: sectionId, schoolId: DEPLOYMENT_SCHOOL_ID },
    include: {
      course: true,
      term: true,
      teacher: { select: { id: true, name: true } },
      assessments: { orderBy: { dueOn: "asc" }, include: { grades: true } },
      enrollments: {
        where: { status: { not: "DROPPED" } },
        include: { student: { select: { id: true, name: true, email: true } } },
        orderBy: { student: { name: "asc" } },
      },
    },
  });
  if (!section) return null;

  const rows = section.enrollments.map((e) => {
    const items = section.assessments.map((a) => {
      const g = a.grades.find((x) => x.studentId === e.studentId) ?? null;
      return { assessmentId: a.id, grade: g, score: g?.score ?? null, maxScore: a.maxScore, weight: a.weight };
    });
    return { student: e.student, items, pct: weightedAverage(items) };
  });

  return { section, rows };
}

/** Shared shape for every section list — four scopes, one row layout. */
const SECTION_CARD = {
  course: true,
  term: true,
  teacher: { select: { id: true, name: true } },
  syllabus: { select: { status: true } },
  _count: { select: { enrollments: true } },
} as const;

/**
 * Sections an actor may legitimately open. Teachers see only what they own;
 * a parent sees whatever their linked children are enrolled in; anyone holding
 * `section:read:any` sees the whole timetable.
 */
export async function visibleSections(actor: Actor) {
  if (can(actor.role, "section:read:any")) {
    return prisma.classSection.findMany({
      where: { schoolId: actor.schoolId },
      include: SECTION_CARD,
      orderBy: { code: "asc" },
    });
  }
  if (isFaculty(actor.role)) {
    return prisma.classSection.findMany({
      where: { schoolId: actor.schoolId, teacherId: actor.id },
      include: SECTION_CARD,
      orderBy: { code: "asc" },
    });
  }
  // Both remaining scopes are "sections some set of students is enrolled in";
  // only the set differs — the actor themselves, or the children they answer for.
  const studentIds = can(actor.role, "section:read:children")
    ? await childIdsOf(actor.id)
    : [actor.id];

  return prisma.classSection.findMany({
    where: {
      schoolId: actor.schoolId,
      enrollments: { some: { studentId: { in: studentIds }, status: { not: "DROPPED" } } },
    },
    include: SECTION_CARD,
    orderBy: { code: "asc" },
  });
}

export async function syllabusReviewQueue() {
  return prisma.syllabus.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, status: "SUBMITTED" },
    include: {
      section: { include: { course: true } },
      author: { select: { id: true, name: true, role: true } },
    },
    orderBy: { submittedAt: "asc" },
  });
}

/** ---------------------------------------------------------------------
 * Shared
 * ------------------------------------------------------------------ */

export async function courseCatalog() {
  return prisma.course.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID },
    include: {
      department: true,
      sections: {
        include: {
          term: true,
          teacher: { select: { name: true } },
          _count: { select: { enrollments: true } },
        },
      },
    },
    orderBy: { code: "asc" },
  });
}

/**
 * Staff directory. Family links come along for the ride so the People page can
 * show both ends of the relationship — whose parent, and whose child — without
 * a second round trip per row.
 */
export async function directory() {
  return prisma.user.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID },
    include: {
      department: { select: { name: true, code: true } },
      children: { include: { student: { select: { id: true, name: true } } } },
      guardians: { include: { parent: { select: { id: true, name: true } } } },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

export async function announcementsFor(role: RoleKey) {
  // Parents read the student feed as well as their own. A notice addressed to
  // students is not a secret kept from the household, and a parent who misses
  // "bring your exam slip" because it was filed under STUDENTS is a support call.
  const audiences =
    role === "STUDENT"
      ? ["ALL", "STUDENTS"]
      : role === "PARENT"
        ? ["ALL", "STUDENTS", "GUARDIANS"]
        : ["ALL", "STAFF"];

  return prisma.announcement.findMany({
    where: { schoolId: DEPLOYMENT_SCHOOL_ID, audience: { in: audiences } },
    include: { author: { select: { name: true, role: true } } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
}

export async function institutionStats() {
  const [students, faculty, guardians, courses, sections, pendingSyllabi] =
    await Promise.all([
      prisma.user.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID, role: "STUDENT" } }),
      prisma.user.count({
        where: {
          schoolId: DEPLOYMENT_SCHOOL_ID,
          role: { in: ["TEACHER", "PROFESSOR"] },
        },
      }),
      prisma.user.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID, role: "PARENT" } }),
      prisma.course.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
      prisma.classSection.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
      prisma.syllabus.count({
        where: { schoolId: DEPLOYMENT_SCHOOL_ID, status: "SUBMITTED" },
      }),
    ]);
  return { students, faculty, guardians, courses, sections, pendingSyllabi };
}
