import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/lib/session";
import { can } from "@/lib/rbac";
import { sectionGradebook } from "@/lib/queries";
import { formatPct, toLetter } from "@/lib/grades";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { TONE_TEXT } from "@/components/role-ui";
import { GradeCell } from "@/components/grade-cell";

export default async function SectionGradebookPage({
  params,
}: {
  params: Promise<{ sectionId: string }>;
}) {
  const { sectionId } = await params;
  const actor = await requireActor();

  const data = await sectionGradebook(sectionId);
  if (!data) notFound();
  const { section, rows } = data;

  // Read gate: own the section, or hold school-wide grade visibility.
  const ownsSection = section.teacherId === actor.id;
  const mayRead = ownsSection
    ? can(actor.role, "grade:read:section")
    : can(actor.role, "grade:read:any");
  if (!mayRead) redirect("/dashboard?denied=grade:read:any");

  // Write gate is separate and narrower — see actions.ts for the same rule
  // enforced server-side. This flag only decides whether inputs render.
  const mayWrite =
    (ownsSection && can(actor.role, "grade:write")) || can(actor.role, "grade:override");

  const classAverage =
    rows.filter((r) => r.pct !== null).length > 0
      ? rows.reduce((s, r) => s + (r.pct ?? 0), 0) /
        rows.filter((r) => r.pct !== null).length
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={section.course.title}
        subtitle={`${section.code} · ${section.term.name} · ${section.teacher?.name ?? "Unassigned"} · Room ${section.room ?? "TBC"}`}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Students" value={rows.length} />
        <StatCard label="Assessments" value={section.assessments.length} />
        <StatCard
          label="Class average"
          value={formatPct(classAverage)}
          hint="Graded work only"
        />
      </div>

      {mayWrite && (
        <p className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {ownsSection
            ? "Type a mark and press Enter or click away to save. Leave blank to clear."
            : "You are editing outside your own section — every change is recorded as an override in the audit log."}
        </p>
      )}

      <Card title="Gradebook">
        {rows.length === 0 ? (
          <EmptyState>No students enrolled.</EmptyState>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[51.25rem] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="sticky left-0 bg-white px-5 py-3 text-left font-medium text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                    Student
                  </th>
                  {section.assessments.map((a) => (
                    <th key={a.id} className="px-3 py-3 text-right font-medium">
                      <div className="text-xs text-zinc-700 dark:text-zinc-300">
                        {a.title}
                      </div>
                      <div className="text-[10px] font-normal text-zinc-500 dark:text-zinc-400">
                        /{a.maxScore} · {Math.round(a.weight * 100)}%
                      </div>
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right font-medium text-zinc-500 dark:text-zinc-400">
                    Average
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const letter = toLetter(r.pct);
                  return (
                    <tr
                      key={r.student.id}
                      className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
                    >
                      <td className="sticky left-0 bg-white px-5 py-3 dark:bg-zinc-900">
                        <div className="font-medium">{r.student.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {r.student.email}
                        </div>
                      </td>
                      {r.items.map((i) => (
                        <td key={i.assessmentId} className="px-3 py-3 text-right">
                          <GradeCell
                            sectionId={section.id}
                            assessmentId={i.assessmentId}
                            studentId={r.student.id}
                            initial={i.score}
                            maxScore={i.maxScore}
                            editable={mayWrite}
                          />
                        </td>
                      ))}
                      <td className="px-5 py-3 text-right tabular-nums">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          {formatPct(r.pct)}
                        </span>{" "}
                        <span
                          className={`font-semibold ${letter ? TONE_TEXT[letter.tone] : ""}`}
                        >
                          {letter?.letter ?? "—"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
