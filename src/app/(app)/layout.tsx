import Link from "next/link";
import { requireActor } from "@/lib/session";
import { can, ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { SidebarNav, SignOutButton, type NavItem } from "@/components/nav";
import { RoleBadge } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireActor();

  // Navigation is derived from capabilities, not from role names — a new role
  // gets the right menu automatically as soon as its grants are defined.
  const items: NavItem[] = [{ href: "/dashboard", label: "Overview" }];

  if (can(actor.role, "child:read")) {
    const children = await prisma.guardian.count({
      where: { schoolId: actor.schoolId, parentId: actor.id },
    });
    items.push({
      href: "/children",
      label: children === 1 ? "My child" : "My children",
      badge: children > 1 ? children : undefined,
    });
  }

  items.push({ href: "/classes", label: "Classes" });
  if (can(actor.role, "course:read")) items.push({ href: "/courses", label: "Courses" });
  // A parent's grades are their child's, so they live under /children — no
  // separate Grades entry, and /grades redirects there.
  if (can(actor.role, "grade:read:own") || can(actor.role, "grade:read:section"))
    items.push({ href: "/grades", label: "Grades" });

  if (can(actor.role, "syllabus:upload") || can(actor.role, "syllabus:review")) {
    const pending = can(actor.role, "syllabus:review")
      ? await prisma.syllabus.count({
          where: { schoolId: actor.schoolId, status: "SUBMITTED" },
        })
      : 0;
    items.push({ href: "/syllabus", label: "Syllabus", badge: pending || undefined });
  }

  if (can(actor.role, "user:read")) items.push({ href: "/people", label: "People" });
  items.push({ href: "/hierarchy", label: "Roles & access" });

  return (
    // max-width is in rem, not px, so it grows with the fluid root size in
    // globals.css. In practice that means the shell fills the viewport
    // completely on anything up to ~2400px and only starts leaving margins on
    // ultrawide panels, where full-bleed tables would otherwise be unreadable.
    <div className="mx-auto flex min-h-screen w-full max-w-[120rem] flex-col lg:flex-row">
      <aside className="shrink-0 border-b border-zinc-200 bg-white lg:min-h-screen lg:w-64 lg:border-r lg:border-b-0 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-6 p-4 lg:sticky lg:top-0 lg:h-screen">
          <Link href="/dashboard" className="flex items-center gap-2.5 px-1">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              SM
            </span>
            <span className="font-semibold tracking-tight">School Management System</span>
          </Link>

          <SidebarNav items={items} />

          <div className="mt-auto space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="px-1">
              <div className="truncate text-sm font-medium">{actor.name}</div>
              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {actor.title ?? ROLES[actor.role].label}
              </div>
              <div className="mt-2">
                <RoleBadge role={actor.role} />
              </div>
            </div>
            <ThemeToggle className="w-full" />
            <SignOutButton />
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
