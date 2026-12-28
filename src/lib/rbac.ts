/**
 * School Management System — role hierarchy and capability model.
 *
 * Two independent axes, deliberately kept separate:
 *
 *   1. RANK  (`level`) — "who outranks whom". Used for *relational* checks:
 *      can A edit B's account, can A review B's syllabus. A user may only act
 *      on someone strictly below their own level.
 *
 *   2. GRANTS (`permissions`) — "what a role may do at all". A flat capability
 *      set per role. Rank never implies a grant on its own; a DIRECTOR does not
 *      silently inherit TEACHER's `grade:write`, because grading is a teaching
 *      duty, not a privilege of seniority. Every grant is written out.
 *
 * Keeping these apart is what stops the classic school-system bug where the
 * principal can quietly rewrite a teacher's marks because they "outrank" them.
 */

export const PERMISSIONS = [
  // Academic records.
  // `:children` is the parent scope — narrower than `:any`, wider than `:own`.
  // It never resolves from the role alone: the Guardian rows decide *which*
  // students it covers, and a parent with no links reads nothing.
  "grade:read:own",
  "grade:read:children",
  "grade:read:section",
  "grade:read:any",
  "grade:write",
  "grade:override",

  // Courses, sections, timetable
  "course:read",
  "course:manage",
  "section:read:own",
  "section:read:children",
  "section:read:any",
  "section:manage",
  "section:assign-teacher",

  // Syllabus lifecycle
  "syllabus:read",
  "syllabus:upload",
  "syllabus:review",

  // Enrolment
  "enrollment:read:own",
  "enrollment:read:children",
  "enrollment:read:any",
  "enrollment:manage",

  // Family links
  "child:read", // a parent listing the students they are linked to
  "guardian:read", // staff seeing who answers for a student
  "guardian:manage", // the registrar linking and unlinking those accounts
  // A parent's substitute for `user:read`: the staff attached to their own
  // child — teachers, department head, the office — and nobody else. Deliberately
  // not `user:read`, which would open the whole directory to an outsider.
  "staff:contact",

  // People & platform
  "user:read",
  "user:manage",
  "role:assign",
  "department:manage",
  "announcement:publish",
  "audit:read",
  "settings:manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type RoleKey =
  | "DIRECTOR"
  | "PRINCIPAL"
  | "ADMIN"
  | "PROFESSOR"
  | "TEACHER"
  | "PARENT"
  | "STUDENT";

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  /** Rank. Higher outranks lower. Gaps left for future tiers (e.g. VICE_PRINCIPAL at 70). */
  level: number;
  tier: "governance" | "administration" | "faculty" | "family" | "learner";
  summary: string;
  /** Human-readable perks, rendered in the UI hierarchy view. */
  perks: string[];
  /** What it takes to hold this role — shown as "criteria" in the UI. */
  criteria: string[];
  permissions: Permission[];
  accent: string;
}

const STUDENT_GRANTS: Permission[] = [
  "grade:read:own",
  "course:read",
  "section:read:own",
  "syllabus:read",
  "enrollment:read:own",
];

/**
 * A parent is a mirror of their child, never a superset: the same reads, over
 * someone else's record, and no write anywhere in the system. Note what is
 * absent — `user:read` (the directory), `guardian:read` (other families) and
 * every `:any` scope. A parent who is linked to nobody is a valid account that
 * simply sees an empty page.
 */
const PARENT_GRANTS: Permission[] = [
  "grade:read:children",
  "course:read",
  "section:read:children",
  "syllabus:read",
  "enrollment:read:children",
  "child:read",
  "staff:contact",
];

const TEACHER_GRANTS: Permission[] = [
  "grade:read:section",
  "grade:write",
  "course:read",
  "section:read:own",
  "syllabus:read",
  "syllabus:upload",
  "enrollment:read:any",
  "user:read",
  "guardian:read",
];

const PROFESSOR_GRANTS: Permission[] = [
  ...TEACHER_GRANTS,
  "grade:read:any",
  "course:manage",
  "section:read:any",
  "syllabus:review",
  "announcement:publish",
];

const ADMIN_GRANTS: Permission[] = [
  "grade:read:any",
  "course:read",
  "course:manage",
  "section:read:any",
  "section:manage",
  "section:assign-teacher",
  "syllabus:read",
  "enrollment:read:any",
  "enrollment:manage",
  "user:read",
  "user:manage",
  "guardian:read",
  "guardian:manage",
  "department:manage",
  "announcement:publish",
  "audit:read",
];

const PRINCIPAL_GRANTS: Permission[] = [
  ...ADMIN_GRANTS,
  "grade:override",
  "syllabus:review",
  "role:assign",
];

const DIRECTOR_GRANTS: Permission[] = [...PRINCIPAL_GRANTS, "settings:manage"];

export const ROLES: Record<RoleKey, RoleDefinition> = {
  DIRECTOR: {
    key: "DIRECTOR",
    label: "Director",
    level: 100,
    tier: "governance",
    summary:
      "Owns the institution across all campuses. Sets policy; does not run day-to-day academics.",
    perks: [
      "Full read access to every campus, term and record",
      "Appoints and removes principals",
      "Institution-wide settings, branding and academic calendar",
      "Reads the full audit log",
    ],
    criteria: [
      "Board-appointed",
      "Single holder per institution (by convention, not enforced)",
    ],
    permissions: DIRECTOR_GRANTS,
    accent: "violet",
  },
  PRINCIPAL: {
    key: "PRINCIPAL",
    label: "Principal",
    level: 80,
    tier: "governance",
    summary:
      "Head of a single school. The highest authority that touches academic records directly.",
    perks: [
      "Final sign-off on syllabi",
      "Can override a posted grade — always written to the audit log",
      "Assigns roles up to and including Admin",
      "Publishes school-wide announcements",
    ],
    criteria: [
      "Appointed by the Director",
      "Typically promoted from Professor or Admin",
    ],
    permissions: PRINCIPAL_GRANTS,
    accent: "indigo",
  },
  ADMIN: {
    key: "ADMIN",
    label: "Administrator",
    level: 60,
    tier: "administration",
    summary:
      "Registrar and operations. Builds the timetable and moves students through it.",
    perks: [
      "Creates courses, sections and terms",
      "Assigns teachers to sections",
      "Enrols, transfers and withdraws students",
      "Manages accounts below their own rank",
    ],
    criteria: ["Hired into an operations post", "No grading authority by design"],
    permissions: ADMIN_GRANTS,
    accent: "sky",
  },
  PROFESSOR: {
    key: "PROFESSOR",
    label: "Professor",
    level: 45,
    tier: "faculty",
    summary:
      "Senior faculty. Teaches, and owns the curriculum standard for their department.",
    perks: [
      "Everything a Teacher can do",
      "Reviews and approves teacher syllabi",
      "Authors and revises course definitions",
      "Reads grades across the department for moderation",
    ],
    criteria: [
      "Department-head nomination",
      "Holds at least one active section",
    ],
    permissions: PROFESSOR_GRANTS,
    accent: "emerald",
  },
  TEACHER: {
    key: "TEACHER",
    label: "Teacher",
    level: 30,
    tier: "faculty",
    summary: "Runs assigned sections. The only role that enters grades first-hand.",
    perks: [
      "Gradebook for their own sections",
      "Uploads and versions the section syllabus",
      "Sees the roster and contact details for their students",
    ],
    criteria: [
      "Assigned to at least one section by an Admin",
      "Scope is strictly limited to owned sections",
    ],
    permissions: TEACHER_GRANTS,
    accent: "amber",
  },
  PARENT: {
    key: "PARENT",
    label: "Parent",
    level: 15,
    tier: "family",
    summary:
      "Sees one student's record — their own child's — and the staff who teach them. Reads everything, changes nothing.",
    perks: [
      "Their child's grades, feedback, weighted average and GPA",
      "The child's enrolled courses, timetable and rooms",
      "One contact list: the child's teachers, department heads and the office",
      "Linked to several children at once, and shared with a second parent",
    ],
    criteria: [
      "Linked to at least one student by the registrar",
      "Scope is the linked children only — never a cohort, never the directory",
    ],
    permissions: PARENT_GRANTS,
    accent: "teal",
  },
  STUDENT: {
    key: "STUDENT",
    label: "Student",
    level: 10,
    tier: "learner",
    summary: "Sees their own record and nothing else.",
    perks: [
      "Grades, weighted average and per-assessment feedback",
      "Enrolled courses, class timetable and room",
      "Read access to the approved syllabus of each class",
    ],
    criteria: ["Enrolled in at least one active section"],
    permissions: STUDENT_GRANTS,
    accent: "rose",
  },
};

export const ROLE_ORDER: RoleKey[] = (Object.keys(ROLES) as RoleKey[]).sort(
  (a, b) => ROLES[b].level - ROLES[a].level,
);

export function isRoleKey(value: unknown): value is RoleKey {
  // Own-property check, not `in`: `"__proto__" in ROLES` is true via the
  // prototype chain, and ROLES["__proto__"].permissions then crashes.
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ROLES, value);
}

/** Unknown/corrupt role strings degrade to the least-privileged role, never the most. */
export function toRole(value: unknown): RoleKey {
  return isRoleKey(value) ? value : "STUDENT";
}

export function can(role: unknown, permission: Permission): boolean {
  return ROLES[toRole(role)].permissions.includes(permission);
}

export function canAll(role: unknown, permissions: Permission[]): boolean {
  return permissions.every((p) => can(role, p));
}

export function canAny(role: unknown, permissions: Permission[]): boolean {
  return permissions.some((p) => can(role, p));
}

export function levelOf(role: unknown): number {
  return ROLES[toRole(role)].level;
}

/** Rank check: strictly-greater, so peers can never act on each other. */
export function outranks(actor: unknown, subject: unknown): boolean {
  return levelOf(actor) > levelOf(subject);
}

/** Roles an actor is allowed to hand out — never at or above their own rank. */
export function assignableRoles(actor: unknown): RoleKey[] {
  if (!can(actor, "role:assign")) return [];
  return ROLE_ORDER.filter((r) => ROLES[r].level < levelOf(actor));
}

/**
 * Staff means "employed by the school" — the test is the tier, not "everyone
 * who isn't a student". Written as `!== "STUDENT"` this would have quietly
 * promoted every parent to staff the moment the role was added, handing them
 * staff announcements and staff-shaped views.
 */
export function isStaff(role: unknown): boolean {
  const tier = ROLES[toRole(role)].tier;
  return tier !== "learner" && tier !== "family";
}

export const STAFF_ROLES: RoleKey[] = ROLE_ORDER.filter(isStaff);

export function isFaculty(role: unknown): boolean {
  const r = toRole(role);
  return r === "TEACHER" || r === "PROFESSOR";
}

/**
 * Holds the family scope. Rank is irrelevant here: PARENT sits at 15, above
 * STUDENT, yet holds no `user:manage`, so it can never act on a student's
 * account — the level only decides where the role appears in the ladder and
 * that a Principal may hand it out.
 */
export function isGuardian(role: unknown): boolean {
  return toRole(role) === "PARENT";
}
