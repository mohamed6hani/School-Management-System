"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { requireActor } from "@/lib/session";

export interface ActionResult {
  ok: boolean;
  message?: string;
  /** The saved syllabus timestamp, sent back with the next edit. */
  updatedAt?: string;
}

/**
 * Create or replace the syllabus for a section, and optionally submit it.
 * Only the assigned teacher may author it — a professor reviewing the work
 * cannot quietly rewrite it, which keeps the review trail meaningful.
 *
 * `expectedUpdatedAt` is the timestamp of the copy the editor was opened with
 * (null when there was none). If it no longer matches, the save is refused so
 * an old copy cannot overwrite newer work.
 */
export async function upsertSyllabus(
  sectionId: string,
  input: {
    title: string;
    content: string;
    fileName?: string;
    submit: boolean;
    expectedUpdatedAt: string | null;
  },
): Promise<ActionResult> {
  const actor = await requireActor();

  if (
    typeof sectionId !== "string" ||
    !sectionId ||
    !input ||
    typeof input !== "object" ||
    typeof input.title !== "string" ||
    typeof input.content !== "string" ||
    typeof input.submit !== "boolean" ||
    (input.fileName !== undefined && typeof input.fileName !== "string") ||
    (input.expectedUpdatedAt !== null && typeof input.expectedUpdatedAt !== "string")
  ) {
    return { ok: false, message: "Invalid syllabus request." };
  }

  if (!can(actor.role, "syllabus:upload")) {
    return { ok: false, message: "Your role cannot upload syllabi." };
  }

  const section = await prisma.classSection.findFirst({
    where: { id: sectionId, schoolId: actor.schoolId },
    select: { teacherId: true },
  });
  if (!section) return { ok: false, message: "Section not found." };
  if (section.teacherId !== actor.id) {
    return { ok: false, message: "You are not the teacher of this section." };
  }

  const title = input.title.trim();
  const content = input.content.trim();
  if (title.length < 3) return { ok: false, message: "Give the syllabus a title." };
  if (title.length > 160) return { ok: false, message: "Keep the title under 160 characters." };
  if (content.length < 20) {
    return { ok: false, message: "Add some outline content before submitting." };
  }
  if (content.length > 50_000) {
    return { ok: false, message: "Keep the syllabus outline under 50,000 characters." };
  }
  if ((input.fileName?.length ?? 0) > 255) {
    return { ok: false, message: "The attachment name is too long." };
  }

  const status = input.submit ? "SUBMITTED" : "DRAFT";
  let writeResult: "locked" | "stale" | { updatedAt: Date };
  try {
    writeResult = await prisma.$transaction(async (tx) => {
      const current = await tx.syllabus.findFirst({
        where: { sectionId, schoolId: actor.schoolId },
      });

      // Submitted content is immutable until a reviewer returns or approves it.
      // This is a server-side state rule; the disabled editor is UX only.
      if (current?.status === "SUBMITTED") return "locked" as const;

      if ((current?.updatedAt.toISOString() ?? null) !== input.expectedUpdatedAt) {
        return "stale" as const;
      }

      if (!current) {
        return tx.syllabus.create({
          data: {
            schoolId: actor.schoolId,
            sectionId,
            title,
            content,
            fileName: input.fileName || null,
            authorId: actor.id,
            status,
            version: 1,
            submittedAt: input.submit ? new Date() : null,
          },
          select: { updatedAt: true },
        });
      }

      // A returned/approved syllabus that gets edited becomes a new version.
      const version =
        current.status === "REJECTED" || current.status === "APPROVED"
          ? current.version + 1
          : current.version;
      const transition = await tx.syllabus.updateMany({
        where: {
          id: current.id,
          schoolId: actor.schoolId,
          status: current.status,
          updatedAt: current.updatedAt,
        },
        data: {
          title,
          content,
          fileName: input.fileName || current.fileName || null,
          status,
          version,
          submittedAt: input.submit ? new Date() : null,
          reviewerId: null,
          reviewNote: null,
          reviewedAt: null,
        },
      });
      if (transition.count !== 1) return "stale" as const;
      return tx.syllabus.findUniqueOrThrow({
        where: { id: current.id },
        select: { updatedAt: true },
      });
    });
  } catch (error) {
    // Two first-time writes can race on the unique section key. Treat the
    // loser as stale instead of surfacing a database error.
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      writeResult = "stale";
    } else {
      throw error;
    }
  }

  if (writeResult === "locked") {
    return { ok: false, message: "This syllabus is awaiting review and cannot be edited." };
  }
  if (writeResult === "stale") {
    return { ok: false, message: "The syllabus changed while you were editing. Refresh and try again." };
  }

  revalidatePath("/syllabus");
  revalidatePath("/classes");
  return { ok: true, updatedAt: writeResult.updatedAt.toISOString() };
}

/**
 * Approve or return a submitted syllabus. Requires `syllabus:review`.
 * `expectedVersion` is the version the reviewer was shown, so a decision never
 * lands on a newer version they have not read.
 */
export async function reviewSyllabus(
  syllabusId: string,
  decision: "APPROVED" | "REJECTED",
  note: string,
  expectedVersion: number,
): Promise<ActionResult> {
  const actor = await requireActor();

  // Server Action TypeScript types are not runtime validation; callers can
  // invoke the action endpoint directly with an arbitrary serialized value.
  if (decision !== "APPROVED" && decision !== "REJECTED") {
    return { ok: false, message: "Invalid syllabus decision." };
  }
  if (
    typeof syllabusId !== "string" ||
    !syllabusId ||
    typeof note !== "string" ||
    !Number.isInteger(expectedVersion)
  ) {
    return { ok: false, message: "Invalid review request." };
  }

  if (!can(actor.role, "syllabus:review")) {
    return { ok: false, message: "Your role cannot review syllabi." };
  }

  const syllabus = await prisma.syllabus.findFirst({
    where: { id: syllabusId, schoolId: actor.schoolId },
    select: { authorId: true, status: true, version: true },
  });
  if (!syllabus) return { ok: false, message: "Syllabus not found." };
  if (syllabus.status !== "SUBMITTED") {
    return { ok: false, message: "Only submitted syllabi can be reviewed." };
  }
  if (syllabus.version !== expectedVersion) {
    return {
      ok: false,
      message: "A newer version was submitted. Refresh and read it before deciding.",
    };
  }
  // Reviewing your own work defeats the point of the workflow.
  if (syllabus.authorId === actor.id) {
    return { ok: false, message: "You cannot review a syllabus you wrote." };
  }
  if (decision === "REJECTED" && note.trim().length < 5) {
    return { ok: false, message: "Explain what needs changing before returning it." };
  }
  if (note.length > 2_000) {
    return { ok: false, message: "Keep the review note under 2,000 characters." };
  }

  // Treat the state transition and its audit event as one authoritative write.
  // Matching the expected status and version prevents two reviewers from both
  // accepting the same submission after racing through the read above.
  const reviewed = await prisma.$transaction(async (tx) => {
    const transition = await tx.syllabus.updateMany({
      where: {
        id: syllabusId,
        schoolId: actor.schoolId,
        status: "SUBMITTED",
        version: expectedVersion,
      },
      data: {
        status: decision,
        reviewerId: actor.id,
        reviewNote: note.trim() || null,
        reviewedAt: new Date(),
      },
    });

    if (transition.count !== 1) return false;

    await tx.auditEvent.create({
      data: {
        schoolId: actor.schoolId,
        actorId: actor.id,
        action: `syllabus.${decision.toLowerCase()}`,
        target: syllabusId,
      },
    });

    return true;
  });

  if (!reviewed) {
    return {
      ok: false,
      message: "This syllabus was already reviewed. Refresh to see its latest status.",
    };
  }

  revalidatePath("/syllabus");
  revalidatePath("/classes");
  return { ok: true };
}
