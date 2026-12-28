"use client";

import { useId, useRef, useState, useTransition } from "react";
import { saveGrade } from "@/app/(app)/grades/[sectionId]/actions";

export function GradeCell({
  sectionId,
  assessmentId,
  studentId,
  initial,
  maxScore,
  editable,
}: {
  sectionId: string;
  assessmentId: string;
  studentId: string;
  initial: number | null;
  maxScore: number;
  editable: boolean;
}) {
  const [value, setValue] = useState(initial === null ? "" : String(initial));
  const [saved, setSaved] = useState(initial === null ? "" : String(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cancelled = useRef(false);
  const errorId = useId();

  if (!editable) {
    return (
      <span className="tabular-nums">
        {initial === null ? (
          <span className="text-zinc-400 dark:text-zinc-600">—</span>
        ) : (
          initial
        )}
      </span>
    );
  }

  function commit() {
    // Escape blurs the input before the restored value has rendered, so without
    // this the cancelled edit would be saved.
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (value === saved) return;
    startTransition(async () => {
      const result = await saveGrade(sectionId, assessmentId, studentId, value);
      if (result.ok) {
        setSaved(value);
        setError(null);
      } else {
        setError(result.message ?? "Could not save.");
        setValue(saved); // roll back to the last accepted value
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <input
        inputMode="decimal"
        aria-label={`Score out of ${maxScore}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            setValue(saved);
            setError(null);
            e.currentTarget.blur();
          }
        }}
        className={`w-16 rounded-md border px-2 py-1 text-right text-sm tabular-nums outline-none transition
          ${
            error
              ? "border-rose-400 bg-rose-50 dark:bg-rose-500/10"
              : "border-zinc-300 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950"
          } ${pending ? "opacity-60" : ""}`}
      />
      {error && (
        <span
          id={errorId}
          role="alert"
          className="max-w-[9rem] text-right text-[10px] leading-tight text-rose-600 dark:text-rose-400"
        >
          {error}
        </span>
      )}
    </span>
  );
}
