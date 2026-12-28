import { requirePermission } from "@/lib/session";
import { courseCatalog } from "@/lib/queries";
import { can } from "@/lib/rbac";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export default async function CoursesPage() {
  const actor = await requirePermission("course:read");
  const courses = await courseCatalog();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Course catalogue"
        subtitle={
          can(actor.role, "course:manage")
            ? "You can author and revise course definitions."
            : "Read-only. Course definitions are owned by department heads."
        }
      />

      {courses.length === 0 ? (
        <Card>
          <EmptyState>No courses defined.</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {courses.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{c.title}</h2>
                  <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {c.code} · {c.department.name}
                  </p>
                </div>
                <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {c.credits} credits
                </span>
              </div>

              {c.description && (
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
                  {c.description}
                </p>
              )}

              <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="label">Sections</div>
                <ul className="mt-2 space-y-1.5">
                  {c.sections.length === 0 && (
                    <li className="text-sm text-zinc-500 dark:text-zinc-400">
                      Not offered this term.
                    </li>
                  )}
                  {c.sections.map((s) => (
                    <li key={s.id} className="flex justify-between gap-3 text-sm">
                      <span className="text-zinc-700 dark:text-zinc-300">
                        <span className="font-mono text-xs">{s.code}</span> ·{" "}
                        {s.teacher?.name ?? "Unassigned"}
                      </span>
                      <span className="shrink-0 text-zinc-500 tabular-nums dark:text-zinc-400">
                        {s._count.enrollments}/{s.capacity}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
