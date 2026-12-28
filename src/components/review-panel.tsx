"use client";

import { useState, useTransition } from "react";
import { reviewSyllabus } from "@/app/(app)/syllabus/actions";

export function ReviewPanel({
  syllabusId,
  courseTitle,
  sectionCode,
  authorName,
  content,
  version,
}: {
  syllabusId: string;
  courseTitle: string;
  sectionCode: string;
  authorName: string;
  content: string | null;
  version: number;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function decide(decision: "APPROVED" | "REJECTED") {
    setError(null);
    startTransition(async () => {
      const result = await reviewSyllabus(syllabusId, decision, note, version);
      if (!result.ok) setError(result.message ?? "Could not record the decision.");
    });
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-4">
        <div>
          <h3 className="font-medium">{courseTitle}</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {sectionCode} · version {version} · submitted by {authorName}
          </p>
        </div>
      </div>

      {content && (
        <pre className="mx-5 max-h-56 overflow-auto rounded-lg bg-zinc-50 p-4 font-mono text-xs whitespace-pre-wrap text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
          {content}
        </pre>
      )}

      <div className="space-y-3 px-5 py-4">
        <textarea
          rows={2}
          className="input"
          placeholder="Note to the teacher (required when returning)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => decide("APPROVED")}
            className="btn bg-emerald-600 text-white hover:bg-emerald-500"
          >
            Approve
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => decide("REJECTED")}
            className="btn-ghost"
          >
            Return for changes
          </button>
        </div>
      </div>
    </div>
  );
}
