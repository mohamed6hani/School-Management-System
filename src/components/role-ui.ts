import type { RoleKey } from "@/lib/rbac";

/**
 * Tailwind class names must be written out in full — the compiler scans source
 * text, so `bg-${accent}-500` would never be generated. Hence this static map
 * rather than interpolating RoleDefinition.accent directly.
 */
export const ROLE_STYLES: Record<
  RoleKey,
  { chip: string; dot: string; bar: string; ring: string }
> = {
  DIRECTOR: {
    chip: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    dot: "bg-violet-500",
    bar: "bg-violet-500",
    ring: "ring-violet-500/30",
  },
  PRINCIPAL: {
    chip: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
    dot: "bg-indigo-500",
    bar: "bg-indigo-500",
    ring: "ring-indigo-500/30",
  },
  ADMIN: {
    chip: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    dot: "bg-sky-500",
    bar: "bg-sky-500",
    ring: "ring-sky-500/30",
  },
  PROFESSOR: {
    chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    ring: "ring-emerald-500/30",
  },
  TEACHER: {
    chip: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    ring: "ring-amber-500/30",
  },
  PARENT: {
    chip: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    dot: "bg-teal-500",
    bar: "bg-teal-500",
    ring: "ring-teal-500/30",
  },
  STUDENT: {
    chip: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    ring: "ring-rose-500/30",
  },
};

/** Guardian.relation is a free string in SQLite; these are the values we write. */
export const RELATION_LABEL: Record<string, string> = {
  FATHER: "Father",
  MOTHER: "Mother",
  PARENT: "Parent",
  GUARDIAN: "Legal guardian",
};

export const STATUS_STYLES: Record<string, string> = {
  APPROVED:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  SUBMITTED: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  REJECTED: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  DRAFT: "bg-zinc-200 text-zinc-600 dark:bg-zinc-700/50 dark:text-zinc-300",
  ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  MISSING: "bg-zinc-200 text-zinc-600 dark:bg-zinc-700/50 dark:text-zinc-300",
};

export const TONE_TEXT: Record<string, string> = {
  good: "text-emerald-600 dark:text-emerald-400",
  ok: "text-sky-600 dark:text-sky-400",
  warn: "text-amber-600 dark:text-amber-400",
  bad: "text-rose-600 dark:text-rose-400",
};
