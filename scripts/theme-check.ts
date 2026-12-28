/**
 * Exercises the pre-paint theme script against a stub DOM.
 *
 * This is the one piece of theme logic that cannot be caught by types or by a
 * page loading successfully: it runs before React exists, and if it resolves
 * wrong the user simply sees the wrong colours. Run with:
 *   pnpm theme:check
 */
import { THEME_SCRIPT, resolveTheme, readChoice } from "../src/lib/theme";

type Case = {
  stored: string | null;
  osDark: boolean;
  expectTheme: "light" | "dark";
  expectChoice: string;
  note: string;
};

const CASES: Case[] = [
  { stored: null, osDark: false, expectTheme: "light", expectChoice: "system", note: "first visit, OS light" },
  { stored: null, osDark: true, expectTheme: "dark", expectChoice: "system", note: "first visit, OS dark" },
  { stored: "light", osDark: true, expectTheme: "light", expectChoice: "light", note: "LIGHT chosen, OS dark (the override)" },
  { stored: "dark", osDark: false, expectTheme: "dark", expectChoice: "dark", note: "dark chosen, OS light" },
  { stored: "system", osDark: true, expectTheme: "dark", expectChoice: "system", note: "system chosen, OS dark" },
  { stored: "system", osDark: false, expectTheme: "light", expectChoice: "system", note: "system chosen, OS light" },
  { stored: "nonsense", osDark: true, expectTheme: "dark", expectChoice: "system", note: "corrupt value falls back" },
];

function runScript(stored: string | null, osDark: boolean, blocked = false) {
  const dataset: Record<string, string> = {};
  const meta = { content: "", setAttribute(_k: string, v: string) { this.content = v; } };

  const g = globalThis as Record<string, unknown>;
  g.document = {
    documentElement: { dataset },
    querySelector: (sel: string) => (sel.includes("theme-color") ? meta : null),
  };
  g.localStorage = {
    getItem: (k: string) => {
      if (blocked) throw new Error("storage blocked");
      return k === "theme" ? stored : null;
    },
    setItem: () => {},
  };
  g.window = { matchMedia: () => ({ matches: osDark }) };

  eval(THEME_SCRIPT);
  return { theme: dataset.theme, choice: dataset.themeChoice, metaColor: meta.content };
}

let failed = 0;
console.log("pre-paint script");
console.log("stored     OS      -> data-theme  choice   meta       result");
for (const c of CASES) {
  const got = runScript(c.stored, c.osDark);
  const ok = got.theme === c.expectTheme && got.choice === c.expectChoice;
  if (!ok) failed++;
  console.log(
    `${String(c.stored).padEnd(10)} ${(c.osDark ? "dark" : "light").padEnd(7)} -> ` +
      `${String(got.theme).padEnd(11)} ${String(got.choice).padEnd(8)} ${got.metaColor.padEnd(10)} ` +
      `${ok ? "ok" : `FAIL (expected ${c.expectTheme}/${c.expectChoice})`}   ${c.note}`,
  );
}

// Blocked storage must follow the system setting, not force the light theme.
for (const osDark of [true, false]) {
  const got = runScript(null, osDark, true);
  const ok = got.theme === (osDark ? "dark" : "light") && got.choice === "system";
  if (!ok) failed++;
  console.log(`blocked    ${(osDark ? "dark" : "light").padEnd(7)} -> ${got.theme}/${got.choice} ${ok ? "ok" : "FAIL"}`);
}

// The module helpers must agree with the inline script, or the theme would
// shift the moment React takes over from the pre-paint pass.
console.log("\nmodule helpers agree with the script:");
for (const c of CASES) {
  const g = globalThis as Record<string, unknown>;
  g.window = {
    matchMedia: () => ({ matches: c.osDark }),
    localStorage: { getItem: () => c.stored },
  };
  g.localStorage = { getItem: () => c.stored };
  const choice = readChoice();
  const resolved = resolveTheme(choice);
  const ok = resolved === c.expectTheme && choice === c.expectChoice;
  if (!ok) failed++;
  console.log(`  ${String(c.stored).padEnd(10)} -> ${resolved}/${choice} ${ok ? "ok" : "FAIL"}`);
}

console.log(failed === 0 ? "\nAll theme cases passed." : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
