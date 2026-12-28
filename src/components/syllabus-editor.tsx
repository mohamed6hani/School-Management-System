"use client";

import { useState, useTransition } from "react";
import { upsertSyllabus } from "@/app/(app)/syllabus/actions";
import { STATUS_STYLES } from "./role-ui";

export function SyllabusEditor({
  sectionId,
  sectionLabel,
  courseTitle,
  initial,
}: {
  sectionId: string;
  sectionLabel: string;
  courseTitle: string;
  initial: {
    title: string;
    content: string;
    fileName: string | null;
    status: string;
    version: number;
    updatedAt: string;
    reviewNote: string | null;
    reviewerName: string | null;
  } | null;
}) {
  const [open, setOpen] = useState(false);
  const latest = {
    title: initial?.title ?? `${sectionLabel} — Course Outline`,
    content: initial?.content ?? "",
    fileName: initial?.fileName ?? "",
    updatedAt: initial?.updatedAt ?? null,
  };
  // The saved copy these edits started from. The server compares its timestamp
  // so an old copy cannot overwrite newer work.
  const [base, setBase] = useState(latest);
  const [title, setTitle] = useState(latest.title);
  const [content, setContent] = useState(latest.content);
  const [fileName, setFileName] = useState(latest.fileName);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const status = initial?.status ?? "MISSING";
  const locked = status === "SUBMITTED";

  function toggle() {
    const edited =
      title !== base.title || content !== base.content || fileName !== base.fileName;
    // ISO timestamps sort as text. Right after a save the page can still hold
    // the older copy, so only ever move forward.
    const newer = (latest.updatedAt ?? "") > (base.updatedAt ?? "");
    // Start from the newest saved copy unless there are unsaved edits to keep.
    if (!open && !edited && newer) {
      setBase(latest);
      setTitle(latest.title);
      setContent(latest.content);
      setFileName(latest.fileName);
    }
    setOpen(!open);
  }

  function save(submit: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const result = await upsertSyllabus(sectionId, {
        title,
        content,
        fileName,
        submit,
        expectedUpdatedAt: base.updatedAt,
      });
      setFeedback(
        result.ok
          ? submit
            ? "Submitted for review."
            : "Draft saved."
          : (result.message ?? "Something went wrong."),
      );
      if (result.ok) {
        setBase({ title, content, fileName, updatedAt: result.updatedAt ?? null });
        setOpen(false);
      }
    });
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h3 className="font-medium">{courseTitle}</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {sectionLabel}
            {initial ? ` · version ${initial.version}` : " · no syllabus yet"}
            {initial?.fileName ? ` · ${initial.fileName}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT
            }`}
          >
            {status.charAt(0) + status.slice(1).toLowerCase()}
          </span>
          <button
            type="button"
            onClick={toggle}
            className="btn-ghost"
            disabled={locked}
            title={locked ? "Locked while under review" : undefined}
          >
            {open ? "Close" : initial ? "Edit" : "Upload"}
          </button>
        </div>
      </div>

      {initial?.reviewNote && (
        <div
          className={`border-t px-5 py-3 text-sm ${
            initial.status === "REJECTED"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200"
              : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-300"
          }`}
        >
          <span className="font-medium">
            {initial.status === "REJECTED" ? "Returned" : "Approved"}
            {initial.reviewerName ? ` by ${initial.reviewerName}` : ""}:
          </span>{" "}
          {initial.reviewNote}
        </div>
      )}

      {open && (
        <div className="space-y-4 border-t border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="space-y-1.5">
            <label className="label" htmlFor={`title-${sectionId}`}>
              Title
            </label>
            <input
              id={`title-${sectionId}`}
              className="input"
              value={title}
              disabled={pending}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="label" htmlFor={`content-${sectionId}`}>
              Outline
            </label>
            <textarea
              id={`content-${sectionId}`}
              rows={8}
              className="input font-mono text-xs"
              placeholder={"Week 1–3 …\nWeek 4–8 …\nAssessment: quizzes 20%, midterm 25%, final 35%"}
              value={content}
              disabled={pending}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="label" htmlFor={`file-${sectionId}`}>
              Attached document
            </label>
            <input
              id={`file-${sectionId}`}
              className="input"
              placeholder="algebra-ii-outline-v1.pdf"
              value={fileName}
              disabled={pending}
              onChange={(e) => setFileName(e.target.value)}
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Prototype records the filename only — real file storage is not wired up yet.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => save(false)}
              disabled={pending}
              className="btn-ghost"
            >
              Save draft
            </button>
            <button
              type="button"
              onClick={() => save(true)}
              disabled={pending}
              className="btn-primary"
            >
              {pending ? "Saving…" : "Submit for review"}
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <p className="border-t border-zinc-200 px-5 py-3 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {feedback}
        </p>
      )}
    </div>
  );
}
