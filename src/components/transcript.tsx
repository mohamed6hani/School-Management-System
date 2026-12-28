/**
 * The transcript renderer, shared by the two places a transcript is read: a
 * student looking at their own record (/grades) and a parent looking at their
 * child's (/children/[studentId]). One component so the two can never drift —
 * a parent seeing a different average from their child is the worst bug this
 * feature could ship.
 */
import { formatPct, toLetter } from "@/lib/grades";
import type { Transcript, TranscriptCourse } from "@/lib/queries";
import { Card, EmptyState, Meter, StatCard } from "./ui";
import { TONE_TEXT } from "./role-ui";

export function TranscriptStats({ gpa, courses }: Transcript) {
  const credits = courses.reduce((s, c) => s + c.credits, 0);
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard
        label="Cumulative GPA"
        value={gpa === null ? "—" : gpa.toFixed(2)}
        hint="4.0 scale, credit-weighted"
      />
      <StatCard label="Courses" value={courses.length} />
      <StatCard label="Credits" value={credits} />
    </div>
  );
}

export function CourseTranscript({ course }: { course: TranscriptCourse }) {
  const letter = toLetter(course.pct);
  return (
    <Card
      title={course.course.title}
      description={`${course.course.code} · ${course.section.teacher?.name ?? "Unassigned"} · ${course.credits} credits`}
      actions={
        <div className="text-right">
          <div className={`text-2xl font-semibold ${letter ? TONE_TEXT[letter.tone] : ""}`}>
            {letter?.letter ?? "—"}
          </div>
          <div className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
            {formatPct(course.pct)}
          </div>
        </div>
      }
    >
      <div className="px-5 pt-4">
        <Meter pct={course.pct} tone={letter?.tone} />
      </div>
      <div className="scroll-x mt-4">
        {/* rem, not px: the min-width exists to keep columns from
            crowding, so it has to grow with the fluid root font size. */}
        <table className="w-full min-w-[38.75rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left dark:border-zinc-800">
              <th className="px-5 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">
                Assessment
              </th>
              <th className="px-5 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">
                Due
              </th>
              <th className="px-5 py-2.5 font-medium text-zinc-500 dark:text-zinc-400">
                Weight
              </th>
              <th className="px-5 py-2.5 text-right font-medium text-zinc-500 dark:text-zinc-400">
                Score
              </th>
            </tr>
          </thead>
          <tbody>
            {course.items.map((i) => (
              <tr
                key={i.assessment.id}
                className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
              >
                <td className="px-5 py-3">
                  <div className="font-medium">{i.assessment.title}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {i.assessment.kind.toLowerCase()}
                  </div>
                  {i.grade?.feedback && (
                    <p className="mt-1 text-xs text-zinc-600 italic dark:text-zinc-400">
                      “{i.grade.feedback}”
                    </p>
                  )}
                </td>
                <td className="px-5 py-3 text-zinc-600 tabular-nums dark:text-zinc-400">
                  {i.assessment.dueOn?.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  }) ?? "—"}
                </td>
                <td className="px-5 py-3 text-zinc-600 tabular-nums dark:text-zinc-400">
                  {Math.round(i.weight * 100)}%
                </td>
                <td className="px-5 py-3 text-right tabular-nums">
                  {i.score === null ? (
                    <span className="text-zinc-400 dark:text-zinc-600">Not graded</span>
                  ) : (
                    <span className="font-medium">
                      {i.score}
                      <span className="text-zinc-400"> / {i.maxScore}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function TranscriptCourses({
  courses,
  empty,
}: {
  courses: TranscriptCourse[];
  empty: string;
}) {
  if (courses.length === 0) {
    return (
      <Card>
        <EmptyState>{empty}</EmptyState>
      </Card>
    );
  }
  return (
    <>
      {courses.map((c) => (
        <CourseTranscript key={c.section.id} course={c} />
      ))}
    </>
  );
}
