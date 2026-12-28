import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme";

export const metadata: Metadata = {
  title: "School Management System",
  description:
    "Grades, classes, courses and syllabus workflow for students, faculty and school leadership.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-csp-nonce") ?? undefined;
  return (
    // suppressHydrationWarning: the script below sets data-theme on <html>
    // before React hydrates, so the client tree legitimately differs from the
    // server HTML here. It is scoped to this element only.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#fafafa" />
        {/*
          Blocking and inline on purpose. It must run before the first paint,
          otherwise a dark-theme user sees a white flash on every page load.
          Deferring it to a component would be too late.
          Browsers hide the nonce from the page after load, so React would
          report a mismatch here without suppressHydrationWarning.
        */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
