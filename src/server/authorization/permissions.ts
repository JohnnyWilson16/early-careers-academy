/** Single source of truth for role and permission keys. The seed writes these to the database. */
export const ROLE_KEYS = ["ADMIN", "TRAINER", "MENTOR", "INTERN"] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const PERMISSIONS = {
  "users:manage": "Invite, update, deactivate users and assign roles",
  "users:read": "View users inside the permitted scope",
  "cohorts:manage": "Create and edit cohorts and their members",
  "cohorts:read": "View cohorts inside the permitted scope",
  "programs:manage": "Create and edit programs, modules and materials",
  "programs:assign": "Assign programs to cohorts",
  "learning:access": "Access assigned learning content",
  "quizzes:manage": "Create, edit and publish quizzes",
  "quizzes:attempt": "Attempt assigned quizzes",
  "assessments:read": "View quiz results and submissions inside the permitted scope",
  "assignments:manage": "Create, edit and publish assignments",
  "assignments:submit": "Submit work for assigned assignments",
  "submissions:evaluate": "Evaluate submissions when assigned as reviewer",
  "progress:read": "View intern progress inside the permitted scope",
  "analytics:read": "View dashboards and analytics inside the permitted scope",
  "reports:export": "Export assessment reports",
  "announcements:create": "Post announcements",
  "audit:read": "View audit logs",
  "settings:manage": "Manage organization settings",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  ADMIN: [
    "users:manage",
    "users:read",
    "cohorts:manage",
    "cohorts:read",
    "programs:manage",
    "programs:assign",
    "quizzes:manage",
    "assessments:read",
    "assignments:manage",
    "submissions:evaluate",
    "progress:read",
    "analytics:read",
    "reports:export",
    "announcements:create",
    "audit:read",
    "settings:manage",
  ],
  TRAINER: [
    "users:read",
    "cohorts:read",
    "programs:manage",
    "quizzes:manage",
    "assessments:read",
    "assignments:manage",
    "submissions:evaluate",
    "progress:read",
    "analytics:read",
    "announcements:create",
  ],
  MENTOR: ["users:read", "cohorts:read", "assessments:read", "submissions:evaluate", "progress:read", "analytics:read"],
  INTERN: ["learning:access", "quizzes:attempt", "assignments:submit"],
};

export const ROLE_LABELS: Record<RoleKey, string> = {
  ADMIN: "Administrator",
  TRAINER: "Trainer",
  MENTOR: "Mentor",
  INTERN: "Intern",
};

/** Dashboard home for a role. Used after login. Highest-privilege role wins. */
export function homePathFor(roles: readonly RoleKey[]): string {
  if (roles.includes("ADMIN")) return "/admin";
  if (roles.includes("TRAINER")) return "/trainer";
  if (roles.includes("MENTOR")) return "/mentor";
  if (roles.includes("INTERN")) return "/intern";
  return "/login";
}
