import { redirect } from "next/navigation";
import { requireActor } from "@/lib/session";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { syllabusReviewQueue } from "@/lib/queries";
import { EmptyState, PageHeader } from "@/components/ui";
import { SyllabusEditor } from "@/components/syllabus-editor";
import { ReviewPanel } from "@/components/review-panel";

export default async function SyllabusPage() {
  const actor = await requireActor();

  const mayUpload = can(actor.role, "syllabus:upload");
  const mayReview = can(actor.role, "syllabus:review");
  if (!mayUpload && !mayReview) redirect("/dashboard?denied=syllabus:upload");

  const mySections = mayUpload
    ? await prisma.classSection.findMany({
        where: { schoolId: actor.schoolId, teacherId: actor.id },
        include: {
          course: true,
          syllabus: { include: { reviewer: { select: { name: true } } } },
        },
        orderBy: { code: "asc" },
      })
    : [];

  // Never ask someone to review their own submission.
  const queue = mayReview
    ? (await syllabusReviewQueue()).filter((s) => s.authorId !== actor.id)
    : [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Syllabus"
        subtitle="Teachers upload and version the outline; a professor or the principal signs it off."
      />

      {mayReview && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Awaiting your review</h2>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">
              {queue.length} pending
            </span>
          </div>
          {queue.length === 0 ? (
            <div className="card">
              <EmptyState>Queue is clear.</EmptyState>
            </div>
          ) : (
            <div className="space-y-3">
              {queue.map((s) => (
                <ReviewPanel
                  key={s.id}
                  syllabusId={s.id}
                  courseTitle={s.section.course.title}
                  sectionCode={s.section.code}
                  authorName={s.author.name}
                  content={s.content}
                  version={s.version}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {mayUpload && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Your sections</h2>
          {mySections.length === 0 ? (
            <div className="card">
              <EmptyState>You have no sections assigned this term.</EmptyState>
            </div>
          ) : (
            <div className="space-y-3">
              {mySections.map((s) => (
                <SyllabusEditor
                  key={s.id}
                  sectionId={s.id}
                  sectionLabel={s.code}
                  courseTitle={s.course.title}
                  initial={
                    s.syllabus
                      ? {
                          title: s.syllabus.title,
                          content: s.syllabus.content ?? "",
                          fileName: s.syllabus.fileName,
                          status: s.syllabus.status,
                          version: s.syllabus.version,
                          updatedAt: s.syllabus.updatedAt.toISOString(),
                          reviewNote: s.syllabus.reviewNote,
                          reviewerName: s.syllabus.reviewer?.name ?? null,
                        }
                      : null
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
