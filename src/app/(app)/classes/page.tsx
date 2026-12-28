import Link from "next/link";
import { requireActor } from "@/lib/session";
import { visibleSections } from "@/lib/queries";
import { can } from "@/lib/rbac";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export default async function ClassesPage() {
  const actor = await requireActor();
  const sections = await visibleSections(actor);

  const scope = can(actor.role, "section:read:any")
    ? "Every section across the school."
    : can(actor.role, "section:read:children")
      ? "The classes your children are enrolled in."
      : actor.role === "STUDENT"
        ? "The classes you are enrolled in."
        : "The sections assigned to you.";

  return (
    <div className="space-y-6">
      <PageHeader title="Classes" subtitle={scope} />

      <Card>
        {sections.length === 0 ? (
          <EmptyState>No classes to show.</EmptyState>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[47.5rem] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left dark:border-zinc-800">
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Section
                  </th>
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
                    Enrolled
                  </th>
                  <th className="px-5 py-3 font-medium text-zinc-500 dark:text-zinc-400">
                    Syllabus
                  </th>
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
                  >
                    <td className="px-5 py-3 font-mono text-xs">{s.code}</td>
                    <td className="px-5 py-3">
                      {can(actor.role, "grade:read:section") ? (
                        <Link
                          href={`/grades/${s.id}`}
                          className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          {s.course.title}
                        </Link>
                      ) : (
                        <span className="font-medium">{s.course.title}</span>
                      )}
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {s.course.code} · {s.term.name}
                      </div>
                    </td>
                    <td className="px-5 py-3">{s.teacher?.name ?? "—"}</td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">
                      {s.schedule ?? "TBC"}
                    </td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">
                      {s.room ?? "TBC"}
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      {s._count.enrollments}/{s.capacity}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={s.syllabus?.status ?? "MISSING"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
