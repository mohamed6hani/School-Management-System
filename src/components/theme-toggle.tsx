"use client";

import { useEffect } from "react";
import { applyTheme, readChoice, THEME_CHOICES, type ThemeChoice } from "@/lib/theme";

const ICONS: Record<ThemeChoice, React.ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  system: (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  dark: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
};

const LABELS: Record<ThemeChoice, string> = {
  light: "Light",
  system: "System",
  dark: "Dark",
};

export function ThemeToggle({ className = "" }: { className?: string }) {
  // While "system" is selected, track OS changes live so the page flips with
  // the sunset/sunrise switch instead of waiting for a reload. Re-resolving
  // without persisting keeps the stored choice as "system".
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readChoice() === "system") applyTheme("system", false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className={`inline-flex gap-0.5 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800 ${className}`}
    >
      {THEME_CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          // Both hooks for the CSS in globals.css that lights the active one.
          className="theme-opt flex flex-1 items-center justify-center rounded-md px-2 py-1.5 text-zinc-500 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          data-theme-value={choice}
          onClick={() => applyTheme(choice)}
          title={`${LABELS[choice]} theme`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-4 w-4"
          >
            {ICONS[choice]}
          </svg>
          <span className="sr-only">{LABELS[choice]}</span>
        </button>
      ))}
    </div>
  );
}
