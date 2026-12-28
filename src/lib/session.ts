import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { DEPLOYMENT_SCHOOL_ID } from "./deployment";
import { can, toRole, type Permission, type RoleKey } from "./rbac";

export interface Actor {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  title?: string | null;
  departmentId?: string | null;
  schoolId: string;
  role: RoleKey;
}

/** Deduped per request — several components can call this without extra queries. */
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);

export const getActor = cache(async (): Promise<Actor | null> => {
  const session = await getSession();
  if (!session?.user) return null;
  const u = session.user as typeof session.user & {
    role?: string;
    title?: string | null;
    departmentId?: string | null;
    schoolId?: string;
  };
  if (u.schoolId !== DEPLOYMENT_SCHOOL_ID) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    image: u.image,
    title: u.title ?? null,
    departmentId: u.departmentId ?? null,
    schoolId: u.schoolId,
    role: toRole(u.role),
  };
});

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return actor;
}

/**
 * Gate a page on a capability. Redirects rather than throwing so the user lands
 * somewhere sensible instead of on an error boundary.
 */
export async function requirePermission(permission: Permission): Promise<Actor> {
  const actor = await requireActor();
  if (!can(actor.role, permission)) redirect("/dashboard?denied=" + permission);
  return actor;
}
