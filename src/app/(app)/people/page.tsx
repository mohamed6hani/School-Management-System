import { requirePermission } from "@/lib/session";
import { directory } from "@/lib/queries";
import { ROLES, ROLE_ORDER, outranks, can, assignableRoles } from "@/lib/rbac";
import { Card, PageHeader, RoleBadge } from "@/components/ui";

export default async function PeoplePage() {
  const actor = await requirePermission("user:read");
  const users = await directory();
  const canAssign = assignableRoles(actor.role);
  const canSeeFamily = can(actor.role, "guardian:read");

  const grouped = ROLE_ORDER.map((role) => ({
    role,
    people: users.filter((u) => u.role === role),
  })).filter((g) => g.people.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        subtitle={
          can(actor.role, "user:manage")
            ? "You can manage accounts ranked below your own."
            : "Directory. Editing accounts requires an administrative role."
        }
      />

      {canAssign.length > 0 && (
        <p className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Roles you may grant: {canAssign.map((r) => ROLES[r].label).join(", ")}.
        </p>
      )}

      {grouped.map((group) => (
        <Card
          key={group.role}
          title={`${ROLES[group.role].label}${group.people.length > 1 ? "s" : ""}`}
          description={ROLES[group.role].summary}
        >
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {group.people.map((u) => {
              const actionable =
                can(actor.role, "user:manage") && outranks(actor.role, u.role);
              // Both ends of the family link, for whichever end this row is.
              const family = canSeeFamily
                ? u.children.length > 0
                  ? `Parent of ${u.children.map((c) => c.student.name).join(", ")}`
                  : u.guardians.length > 0
                    ? `Guardians: ${u.guardians.map((g) => g.parent.name).join(", ")}`
                    : null
                : null;
              return (
                <li
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {u.name}
                      {u.id === actor.id && (
                        <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                          (you)
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {u.email}
                      {u.title ? ` · ${u.title}` : ""}
                      {u.department ? ` · ${u.department.name}` : ""}
                    </div>
                    {family && (
                      <div className="truncate text-xs text-teal-700 dark:text-teal-400">
                        {family}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <RoleBadge role={u.role} />
                    <span className="text-xs text-zinc-400 dark:text-zinc-600">
                      {actionable ? "manageable" : "read-only"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
