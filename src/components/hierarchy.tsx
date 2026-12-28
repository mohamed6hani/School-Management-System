import { ROLES, ROLE_ORDER, PERMISSIONS, can, type RoleKey } from "@/lib/rbac";
import { ROLE_STYLES } from "./role-ui";

const TIER_LABEL: Record<string, string> = {
  governance: "Governance",
  administration: "Administration",
  faculty: "Faculty",
  family: "Family",
  learner: "Learner",
};

export function RoleLadder({ highlight }: { highlight?: RoleKey }) {
  return (
    <ol className="space-y-3">
      {ROLE_ORDER.map((key) => {
        const role = ROLES[key];
        const style = ROLE_STYLES[key];
        const isMe = highlight === key;
        return (
          <li
            key={key}
            className={`card relative overflow-hidden p-5 ${
              isMe ? `ring-2 ${style.ring}` : ""
            }`}
          >
            <span className={`absolute inset-y-0 left-0 w-1 ${style.bar}`} />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold">{role.label}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style.chip}`}>
                    {TIER_LABEL[role.tier]}
                  </span>
                  {isMe && (
                    <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-xs font-medium text-white dark:bg-white dark:text-zinc-900">
                      You
                    </span>
                  )}
                </div>
                <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
                  {role.summary}
                </p>
              </div>
              <div className="text-right">
                <div className="label">Rank</div>
                <div className="text-2xl font-semibold tabular-nums">{role.level}</div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="label">Perks</div>
                <ul className="mt-2 space-y-1.5">
                  {role.perks.map((p) => (
                    <li key={p} className="flex gap-2 text-sm">
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
                      <span className="text-zinc-700 dark:text-zinc-300">{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="label">Criteria</div>
                <ul className="mt-2 space-y-1.5">
                  {role.criteria.map((c) => (
                    <li key={c} className="flex gap-2 text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                      <span className="text-zinc-600 dark:text-zinc-400">{c}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                  {role.permissions.length} of {PERMISSIONS.length} capabilities granted
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Full capability × role matrix. Wide, so it scrolls inside its own box. */
export function CapabilityMatrix() {
  return (
    <div className="scroll-x">
      <table className="w-full min-w-[45rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            <th className="px-4 py-3 text-left font-medium text-zinc-500 dark:text-zinc-400">
              Capability
            </th>
            {ROLE_ORDER.map((r) => (
              <th
                key={r}
                className="px-3 py-3 text-center text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                {ROLES[r].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERMISSIONS.map((perm) => (
            <tr
              key={perm}
              className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
            >
              <td className="px-4 py-2.5 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                {perm}
              </td>
              {ROLE_ORDER.map((r) => (
                <td key={r} className="px-3 py-2.5 text-center">
                  {can(r, perm) ? (
                    <span
                      role="img"
                      aria-label="granted"
                      className={`inline-block h-2.5 w-2.5 rounded-full ${ROLE_STYLES[r].dot}`}
                    />
                  ) : (
                    <span
                      role="img"
                      aria-label="not granted"
                      className="inline-block h-2.5 w-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800"
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
