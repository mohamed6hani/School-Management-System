import { requireActor } from "@/lib/session";
import { ROLES, PERMISSIONS, can, assignableRoles } from "@/lib/rbac";
import { CapabilityMatrix, RoleLadder } from "@/components/hierarchy";
import { Card, PageHeader, RoleBadge } from "@/components/ui";

export default async function HierarchyPage() {
  const actor = await requireActor();
  const mine = ROLES[actor.role];
  const canAssign = assignableRoles(actor.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & access"
        subtitle="Rank governs who may act on whom. Capabilities govern what each role may do."
      />

      <Card title="Your access">
        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <RoleBadge role={actor.role} />
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              rank {mine.level} · {mine.permissions.length} of {PERMISSIONS.length}{" "}
              capabilities
            </span>
          </div>

          <div>
            <div className="label">Granted</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PERMISSIONS.filter((p) => can(actor.role, p)).map((p) => (
                <code
                  key={p}
                  className="rounded bg-emerald-100 px-2 py-1 text-xs text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  {p}
                </code>
              ))}
            </div>
          </div>

          <div>
            <div className="label">Withheld</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PERMISSIONS.filter((p) => !can(actor.role, p)).map((p) => (
                <code
                  key={p}
                  className="rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                >
                  {p}
                </code>
              ))}
            </div>
          </div>

          <div>
            <div className="label">Roles you may assign</div>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {canAssign.length === 0
                ? "None — your role does not include role:assign."
                : canAssign.map((r) => ROLES[r].label).join(", ") +
                  " (never at or above your own rank)."}
            </p>
          </div>
        </div>
      </Card>

      <div>
        <h2 className="mb-4 text-lg font-semibold">The ladder</h2>
        <RoleLadder highlight={actor.role} />
      </div>

      <Card
        title="Capability matrix"
        description="Every capability in the system, and which roles hold it."
      >
        <div className="p-2 sm:p-4">
          <CapabilityMatrix />
        </div>
      </Card>
    </div>
  );
}
