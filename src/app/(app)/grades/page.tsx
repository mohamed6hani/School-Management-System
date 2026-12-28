import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActor, type Actor } from "@/lib/session";
import { can } from "@/lib/rbac";
import { studentTranscript, visibleSections } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { TranscriptCourses, TranscriptStats } from "@/components/transcript";

export default async function GradesPage() {
  const actor = await requireActor();

  if (can(actor.role, "grade:read:section") || can(actor.role, "grade:read:any")) {
    return <GradebookIndex actor={actor} />;
  }
  // A parent's grades live under a child, so there is nothing to render here —
  // send them to the family view rather than showing them an empty transcript
  // of their own.
  if (can(actor.role, "grade:read:children")) redirect("/children");

  return <StudentGrades actorId={actor.id} />;
}

async function StudentGrades({ actorId }: { actorId: string }) {
  const transcript = await studentTranscript(actorId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your grades"
        subtitle="Every assessment, its weight, and the feedback your teacher left."
      />
      <TranscriptStats {...transcript} />
      <TranscriptCourses
        courses={transcript.courses}
        empty="You have no graded work yet."
      />
    </div>
  );
}

async function GradebookIndex({ actor }: { actor: Actor }) {
  const sections = await visibleSections(actor);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gradebooks"
        subtitle={
          can(actor.role, "grade:read:any")
            ? "All sections. Entering marks is limited to the assigned teacher."
            : "The sections you teach."
        }
      />
      <Card>
        {sections.length === 0 ? (
          <EmptyState>No sections available.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sections.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <Link
                    href={`/grades/${s.id}`}
                    className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    {s.course.title}
                  </Link>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {s.code} · {s.teacher?.name ?? "Unassigned"} ·{" "}
                    {s._count.enrollments} students
                  </div>
                </div>
                <Link href={`/grades/${s.id}`} className="btn-ghost">
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
