"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { requireActor } from "@/lib/session";

export interface SaveGradeResult {
  ok: boolean;
  message?: string;
}

/**
 * Enter or amend a single mark.
 *
 * Authorisation is deliberately two-branched:
 *   - the assigned teacher may grade their own section (`grade:write`);
 *   - anyone else needs `grade:override`, which only Principal and Director
 *     hold, and every override is written to the audit log.
 * Rank alone is never enough — an Administrator outranks a Teacher but holds
 * neither grant, so they cannot touch marks.
 */
export async function saveGrade(
  sectionId: string,
  assessmentId: string,
  studentId: string,
  rawScore: string,
): Promise<SaveGradeResult> {
  const actor = await requireActor();

  if (
    typeof sectionId !== "string" ||
    !sectionId ||
    typeof assessmentId !== "string" ||
    !assessmentId ||
    typeof studentId !== "string" ||
    !studentId ||
    typeof rawScore !== "string"
  ) {
    return { ok: false, message: "Invalid grade request." };
  }

  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, schoolId: actor.schoolId },
    include: { section: { select: { id: true, teacherId: true } } },
  });

  if (!assessment || assessment.section.id !== sectionId) {
    return { ok: false, message: "Assessment not found." };
  }

  const isAssignedTeacher =
    assessment.section.teacherId === actor.id && can(actor.role, "grade:write");
  const isOverride = can(actor.role, "grade:override");

  if (!isAssignedTeacher && !isOverride) {
    return { ok: false, message: "You are not permitted to grade this section." };
  }

  // Student must actually be on the roster.
  const enrolled = await prisma.enrollment.findFirst({
    where: { schoolId: actor.schoolId, studentId, sectionId },
  });
  if (!enrolled) return { ok: false, message: "That student is not enrolled." };

  const trimmed = rawScore.trim();
  if (trimmed.length > 32) return { ok: false, message: "Score is too long." };
  let score: number | null = null;

  if (trimmed !== "") {
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return { ok: false, message: "Score must be a number." };
    }
    if (parsed < 0 || parsed > assessment.maxScore) {
      return { ok: false, message: `Score must be between 0 and ${assessment.maxScore}.` };
    }
    score = parsed;
  }

  // A privileged override and its audit record must commit or roll back
  // together; otherwise a process failure could leave an unaudited grade.
  await prisma.$transaction(async (tx) => {
    await tx.grade.upsert({
      where: {
        schoolId_assessmentId_studentId: {
          schoolId: actor.schoolId,
          assessmentId,
          studentId,
        },
      },
      create: {
        schoolId: actor.schoolId,
        assessmentId,
        studentId,
        score,
        gradedById: actor.id,
        gradedAt: new Date(),
      },
      update: { score, gradedById: actor.id, gradedAt: new Date() },
    });

    if (!isAssignedTeacher) {
      await tx.auditEvent.create({
        data: {
          schoolId: actor.schoolId,
          actorId: actor.id,
          action: "grade.override",
          target: `${assessmentId}:${studentId}`,
          detail: `${actor.role} set score to ${score ?? "cleared"} on section ${sectionId}`,
        },
      });
    }
  });

  revalidatePath(`/grades/${sectionId}`);
  return { ok: true };
}
