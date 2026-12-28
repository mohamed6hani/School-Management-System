import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { isGuardianOf, staffContactsFor, studentTranscript } from "@/lib/queries";
import { Card, EmptyState, PageHeader, RoleBadge, StatusBadge } from "@/components/ui";
import { TranscriptCourses, TranscriptStats } from "@/components/transcript";

export default async function ChildRecordPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const actor = await requirePermission("child:read");

  // The capability says "a parent may read a child"; only this link says *which*
  // child. 404 rather than 403: an unlinked student is not a record this account
  // gets to confirm the existence of.
  if (!(await isGuardianOf(actor.id, studentId))) notFound();

  const student = await prisma.user.findFirst({
    where: { id: studentId, schoolId: actor.schoolId },
    select: { id: true, name: true, email: true, title: true },
  });
  if (!student) notFound();

  const transcript = await studentTranscript(studentId);
  const contacts = can(actor.role, "staff:contact")
    ? await staffContactsFor(studentId)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={student.name}
        subtitle={`${student.title ?? "Student"} · ${student.email}`}
        actions={
          <Link href="/children" className="btn-ghost">
            All children
          </Link>
        }
      />

      <TranscriptStats {...transcript} />

      <Card title="Timetable" description="Where to find each class this term.">
        {transcript.courses.length === 0 ? (
          <EmptyState>No classes this term.</EmptyState>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[38.75rem] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left dark:border-zinc-800">
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Course
                  </th>
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Teacher
                  </th>
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Schedule
                  </th>
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Room
                  </th>
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Syllabus
                  </th>
                </tr>
              </thead>
              <tbody>
                {transcript.courses.map((c) => (
                  <tr
                    key={c.section.id}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium">{c.course.title}</div>
                      <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {c.section.code}
                      </div>
                    </td>
                    <td className="px-5 py-3">{c.section.teacher?.name ?? "—"}</td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">
                      {c.section.schedule ?? "TBC"}
                    </td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">
                      {c.section.room ?? "TBC"}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={c.section.syllabus?.status ?? "MISSING"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {can(actor.role, "staff:contact") && (
        <Card
          title="Who to contact"
          description="The staff attached to this student, closest first."
        >
          {contacts.length === 0 ? (
            <EmptyState>No staff are attached to this student yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {contacts.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {c.reason}
                    </div>
                    <a
                      href={`mailto:${c.email}`}
                      className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {c.email}
                    </a>
                  </div>
                  <RoleBadge role={c.role} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div className="space-y-6">
        <h2 className="text-lg font-semibold">Grades in detail</h2>
        <TranscriptCourses
          courses={transcript.courses}
          empty="No graded work yet."
        />
      </div>
    </div>
  );
}
