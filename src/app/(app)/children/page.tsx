import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { familyOverview } from "@/lib/queries";
import { formatPct, toLetter } from "@/lib/grades";
import { Card, EmptyState, Meter, PageHeader, StatCard } from "@/components/ui";
import { RELATION_LABEL, TONE_TEXT } from "@/components/role-ui";

export default async function ChildrenPage() {
  const actor = await requirePermission("child:read");
  const family = await familyOverview(actor.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={family.length === 1 ? "Your child" : "Your children"}
        subtitle="Everything the school records for the students linked to you — read-only."
      />

      {family.length === 0 && (
        <Card>
          <EmptyState>
            No student is linked to your account yet. The registrar creates that
            link; until they do there is nothing for you to see here.
          </EmptyState>
        </Card>
      )}

      {family.map(({ link, student, courses, gpa }) => {
        const credits = courses.reduce((s, c) => s + c.credits, 0);
        const ungraded = courses.flatMap((c) =>
          c.items.filter((i) => i.score === null),
        );

        return (
          <section key={student.id} className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">{student.name}</h2>
                <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                  {student.title ?? "Student"} ·{" "}
                  {RELATION_LABEL[link.relation] ?? "Parent"}
                  {link.isPrimary ? " · primary contact" : ""}
                </p>
              </div>
              <Link href={`/children/${student.id}`} className="btn-ghost">
                Full record
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Cumulative GPA"
                value={gpa === null ? "—" : gpa.toFixed(2)}
                hint="Credit-weighted, graded work only"
              />
              <StatCard label="Courses" value={courses.length} />
              <StatCard label="Credits" value={credits} />
              <StatCard
                label="Awaiting a mark"
                value={ungraded.length}
                hint={ungraded.length ? "Not yet graded" : "Everything is marked"}
              />
            </div>

            <Card
              title="Courses"
              description="Averages count only work that has been graded."
            >
              {courses.length === 0 ? (
                <EmptyState>Not enrolled in any classes yet.</EmptyState>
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
                              {c.course.code} ·{" "}
                              {c.section.teacher?.name ?? "Unassigned"}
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
          </section>
        );
      })}
    </div>
  );
}
