import Link from "next/link";
import { requireActor } from "@/lib/session";
import { can, isFaculty, ROLES } from "@/lib/rbac";
import {
  studentTranscript,
  teacherSections,
  institutionStats,
  announcementsFor,
  syllabusReviewQueue,
  familyOverview,
  guardiansOf,
} from "@/lib/queries";
import { formatPct, toLetter } from "@/lib/grades";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, Meter, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { RELATION_LABEL, TONE_TEXT } from "@/components/role-ui";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const actor = await requireActor();
  const { denied } = await searchParams;
  const announcements = await announcementsFor(actor.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${actor.name.split(" ")[0]}`}
        subtitle={`${ROLES[actor.role].label}${actor.title ? ` · ${actor.title}` : ""}`}
      />

      {denied && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          Your role does not include the{" "}
          <code className="font-mono text-xs">{denied}</code> capability, so that
          page was not opened.{" "}
          <Link href="/hierarchy" className="underline">
            See what your role can do
          </Link>
          .
        </div>
      )}

      {actor.role === "STUDENT" && <StudentHome actorId={actor.id} />}
      {can(actor.role, "child:read") && <ParentHome actorId={actor.id} />}
      {isFaculty(actor.role) && <FacultyHome actorId={actor.id} role={actor.role} />}
      {can(actor.role, "user:manage") && <LeadershipHome schoolId={actor.schoolId} />}

      <Card title="Announcements">
        {announcements.length === 0 ? (
          <EmptyState>Nothing posted yet.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {announcements.map((a) => (
              <li key={a.id} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-medium">{a.title}</h3>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {a.author.name} ·{" "}
                    {a.createdAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{a.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

async function ParentHome({ actorId }: { actorId: string }) {
  const family = await familyOverview(actorId);

  // One merged deadline list across every child — the thing a parent with two
  // children at the same school actually wants, and cannot get from two
  // separate student logins.
  const upcoming = family
    .flatMap(({ student, courses }) =>
      courses.flatMap((c) =>
        c.items
          .filter((i) => i.score === null && i.assessment.dueOn)
          .map((i) => ({ student, course: c.course, assessment: i.assessment })),
      ),
    )
    .sort((a, b) => +a.assessment.dueOn! - +b.assessment.dueOn!);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Children linked" value={family.length} />
        <StatCard
          label="Courses tracked"
          value={family.reduce((s, f) => s + f.courses.length, 0)}
        />
        <StatCard label="Upcoming assessments" value={upcoming.length} />
      </div>

      <Card
        title="Your children"
        actions={
          <Link href="/children" className="btn-ghost">
            Family view
          </Link>
        }
      >
        {family.length === 0 ? (
          <EmptyState>
            No student is linked to your account yet. The registrar creates that link.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {family.map(({ link, student, courses, gpa }) => (
              <li
                key={student.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div>
                  <Link
                    href={`/children/${student.id}`}
                    className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    {student.name}
                  </Link>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {student.title ?? "Student"} ·{" "}
                    {RELATION_LABEL[link.relation] ?? "Parent"} · {courses.length}{" "}
                    courses
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold tabular-nums">
                    {gpa === null ? "—" : gpa.toFixed(2)}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">GPA</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {family.length > 0 && (
        <Card title="Coming up">
          {upcoming.length === 0 ? (
            <EmptyState>No assessments with a due date are waiting for a mark.</EmptyState>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {upcoming.slice(0, 5).map((u) => (
                <li
                  key={`${u.student.id}-${u.assessment.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {u.assessment.title}
                    </div>
                    <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {u.student.name} · {u.course.code} · worth{" "}
                      {Math.round(u.assessment.weight * 100)}%
                    </div>
                  </div>
                  <span className="shrink-0 text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
                    {u.assessment.dueOn?.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}

async function StudentHome({ actorId }: { actorId: string }) {
  const { courses, gpa } = await studentTranscript(actorId);
  const guardians = await guardiansOf(actorId);

  const upcoming = courses
    .flatMap((c) =>
      c.items
        .filter((i) => i.score === null && i.assessment.dueOn)
        .map((i) => ({ course: c.course, assessment: i.assessment })),
    )
    .sort((a, b) => +a.assessment.dueOn! - +b.assessment.dueOn!);

  const credits = courses.reduce((s, c) => s + c.credits, 0);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Cumulative GPA"
          value={gpa === null ? "—" : gpa.toFixed(2)}
          hint="Credit-weighted, graded work only"
        />
        <StatCard label="Enrolled courses" value={courses.length} />
        <StatCard label="Credits this term" value={credits} />
        <StatCard label="Upcoming assessments" value={upcoming.length} />
      </div>

      <Card
        title="Your courses"
        description="Averages count only work that has been graded."
        actions={
          <Link href="/grades" className="btn-ghost">
            Full gradebook
          </Link>
        }
      >
        {courses.length === 0 ? (
          <EmptyState>You are not enrolled in any classes yet.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {courses.map((c) => {
              const letter = toLetter(c.pct);
              return (
                <li key={c.section.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-medium">{c.course.title}</span>{" "}
                      <span className="text-sm text-zinc-500 dark:text-zinc-400">
                        {c.course.code} · {c.section.teacher?.name ?? "Unassigned"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-sm text-zinc-500 dark:text-zinc-400">
                        {formatPct(c.pct)}
                      </span>
                      <span
                        className={`text-lg font-semibold ${
                          letter ? TONE_TEXT[letter.tone] : "text-zinc-400"
                        }`}
                      >
                        {letter?.letter ?? "—"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5">
                    <Meter pct={c.pct} tone={letter?.tone} />
                  </div>
                  <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {c.section.schedule ?? "Schedule TBC"} · Room{" "}
                    {c.section.room ?? "TBC"}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Coming up">
        {upcoming.length === 0 ? (
          <EmptyState>No assessments with a due date are waiting for a mark.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {upcoming.slice(0, 4).map((u) => (
              <li
                key={u.assessment.id}
                className="flex items-center justify-between px-5 py-3"
              >
                <div>
                  <div className="text-sm font-medium">{u.assessment.title}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {u.course.code} · worth {Math.round(u.assessment.weight * 100)}%
                  </div>
                </div>
                <span className="text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
                  {u.assessment.dueOn?.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {guardians.length > 0 && (
        <Card
          title="Your guardians"
          description="These accounts can see this record. Ask the office to change them."
        >
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {guardians.map((g) => (
              <li
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{g.parent.name}</div>
                  <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {g.parent.email}
                  </div>
                </div>
                <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                  {RELATION_LABEL[g.relation] ?? "Parent"}
                  {g.isPrimary ? " · primary contact" : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

async function FacultyHome({ actorId, role }: { actorId: string; role: string }) {
  const sections = await teacherSections(actorId);
  const reviewQueue = can(role, "syllabus:review") ? await syllabusReviewQueue() : [];

  const students = sections.reduce((s, x) => s + x._count.enrollments, 0);
  const needsSyllabus = sections.filter(
    (s) => !s.syllabus || s.syllabus.status === "DRAFT" || s.syllabus.status === "REJECTED",
  ).length;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Sections taught" value={sections.length} />
        <StatCard label="Students" value={students} />
        <StatCard
          label="Syllabi needing action"
          value={needsSyllabus}
          hint={needsSyllabus ? "Draft or returned" : "All submitted"}
        />
        <StatCard
          label="Awaiting your review"
          value={can(role, "syllabus:review") ? reviewQueue.length : "—"}
          hint={can(role, "syllabus:review") ? undefined : "Professors and above"}
        />
      </div>

      <Card
        title="Your classes"
        actions={
          <Link href="/classes" className="btn-ghost">
            All classes
          </Link>
        }
      >
        {sections.length === 0 ? (
          <EmptyState>No sections assigned to you this term.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sections.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <Link
                    href={`/grades/${s.id}`}
                    className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    {s.course.title}
                  </Link>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {s.code} · {s.schedule ?? "TBC"} · Room {s.room ?? "TBC"} ·{" "}
                    {s._count.enrollments} students
                  </div>
                </div>
                <StatusBadge status={s.syllabus?.status ?? "MISSING"} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

async function LeadershipHome({ schoolId }: { schoolId: string }) {
  const stats = await institutionStats();
  const byStatus = await prisma.syllabus.groupBy({
    by: ["status"],
    where: { schoolId },
    _count: { _all: true },
  });

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Students" value={stats.students} />
        <StatCard label="Faculty" value={stats.faculty} />
        <StatCard label="Parents" value={stats.guardians} hint="Linked guardian accounts" />
        <StatCard label="Courses" value={stats.courses} />
        <StatCard label="Sections" value={stats.sections} />
        <StatCard
          label="Syllabi pending"
          value={stats.pendingSyllabi}
          hint={stats.pendingSyllabi ? "Awaiting review" : "Queue clear"}
        />
      </div>

      <Card title="Curriculum pipeline" description="Syllabus status across all sections.">
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {byStatus.map((s) => (
            <li key={s.status} className="flex items-center justify-between px-5 py-3">
              <StatusBadge status={s.status} />
              <span className="text-sm tabular-nums">{s._count._all} sections</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
