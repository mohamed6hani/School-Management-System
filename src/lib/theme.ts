/**
 * Theme selection: Light, Dark, or follow the system.
 *
 * Two attributes live on <html>:
 *   data-theme        — the *resolved* theme ("light" | "dark"). Tailwind's
 *                       `dark:` variant keys off this (see globals.css).
 *   data-theme-choice — what the user actually picked, including "system".
 *                       The toggle highlights its active option straight from
 *                       this in CSS, so the right button is lit on first paint
 *                       without waiting for React to hydrate.
 *
 * Both are set by a tiny blocking script before first paint — see THEME_SCRIPT.
 * Anything that changes the theme must go through applyTheme() so the two
 * attributes, localStorage and the address-bar colour never disagree.
 */

export const THEME_CHOICES = ["light", "system", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_STORAGE_KEY = "theme";

/** Matches bg-zinc-50 / bg-zinc-950 in globals.css — keep in sync. */
const THEME_COLORS: Record<"light" | "dark", string> = {
  light: "#fafafa",
  dark: "#09090b",
};

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return (
    typeof value === "string" && THEME_CHOICES.includes(value as ThemeChoice)
  );
}

function prefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function resolveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice === "system") return prefersDark() ? "dark" : "light";
  return choice;
}

/** The stored choice, or "system" when unset/corrupt. */
export function readChoice(): ThemeChoice {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(stored) ? stored : "system";
  } catch {
    // Private browsing / storage blocked — fall back to following the system.
    return "system";
  }
}

/**
 * Apply a choice to the document and remember it.
 * `persist: false` is used when re-resolving "system" after an OS change,
 * where the stored choice is already correct and must not be overwritten.
 */
export function applyTheme(choice: ThemeChoice, persist = true): void {
  if (typeof document === "undefined") return;

  const resolved = resolveTheme(choice);
  const root = document.documentElement;

  root.dataset.theme = resolved;
  root.dataset.themeChoice = choice;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLORS[resolved]);

  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, choice);
    } catch {
      // Non-fatal: the theme still applies for this page view.
    }
  }
}

/**
 * Runs blocking in <head>, before the browser paints anything, so the page is
 * never briefly the wrong colour on load. It deliberately duplicates the small
 * bit of logic above rather than importing it — module code cannot run this
 * early. Keep the two in sync; the storage key and attribute names are the
 * contract between them.
 */
export const THEME_SCRIPT = `
(function () {
  try {
    var stored = null;
    try {
      stored = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    } catch (e) {} // Storage blocked: follow the system.
    var choice = ${JSON.stringify(THEME_CHOICES)}.indexOf(stored) !== -1 ? stored : "system";
    var dark = choice === "dark" ||
      (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.themeChoice = choice;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? ${JSON.stringify(
      THEME_COLORS.dark,
    )} : ${JSON.stringify(THEME_COLORS.light)});
  } catch (e) {
    document.documentElement.dataset.theme = "light";
  }
})();
`.trim();
