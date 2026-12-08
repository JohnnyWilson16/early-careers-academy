import type { RoleKey } from "@/server/authorization/permissions";

export interface NavItem {
  href: string;
  label: string;
}

export interface NavGroup {
  /** Omit for the ungrouped items at the top. */
  label?: string;
  items: NavItem[];
}

/** Sidebar per role. Navigation is convenience only; every page and API call is authorized on the server. */
export const NAV: Record<RoleKey, NavGroup[]> = {
  ADMIN: [
    {
      items: [
        { href: "/admin", label: "Overview" },
        { href: "/admin/users", label: "People" },
        { href: "/admin/cohorts", label: "Cohorts" },
      ],
    },
    {
      label: "Training",
      items: [
        { href: "/admin/programs", label: "Programs" },
        { href: "/admin/assessments", label: "Assessments" },
        { href: "/admin/submissions", label: "Submissions" },
      ],
    },
    {
      label: "Organisation",
      items: [
        { href: "/admin/analytics", label: "Reports" },
        { href: "/admin/announcements", label: "Announcements" },
        { href: "/admin/settings", label: "Settings" },
        { href: "/admin/audit-logs", label: "Audit log" },
      ],
    },
  ],
  TRAINER: [
    { items: [{ href: "/trainer", label: "Overview" }] },
    {
      label: "Content",
      items: [
        { href: "/trainer/programs", label: "Programs" },
        { href: "/trainer/materials", label: "Learning materials" },
        { href: "/trainer/quizzes", label: "Quizzes" },
        { href: "/trainer/assignments", label: "Assignments" },
      ],
    },
    {
      label: "Cohorts",
      items: [
        { href: "/trainer/cohorts", label: "My cohorts" },
        { href: "/trainer/submissions", label: "Submissions" },
        { href: "/trainer/announcements", label: "Announcements" },
      ],
    },
  ],
  MENTOR: [
    {
      items: [
        { href: "/mentor", label: "Overview" },
        { href: "/mentor/reviews", label: "Review queue" },
        { href: "/mentor/interns", label: "My interns" },
        { href: "/mentor/programs", label: "Programs" },
        { href: "/mentor/history", label: "Evaluation history" },
        { href: "/mentor/performance", label: "Performance" },
      ],
    },
  ],
  INTERN: [
    { items: [{ href: "/intern", label: "Home" }] },
    {
      label: "Training",
      items: [
        { href: "/intern/learning", label: "My learning" },
        { href: "/intern/quizzes", label: "Quizzes" },
        { href: "/intern/assignments", label: "Assignments" },
      ],
    },
    {
      label: "Results",
      items: [
        { href: "/intern/submissions", label: "My submissions" },
        { href: "/intern/progress", label: "My progress" },
      ],
    },
    {
      label: "More",
      items: [
        { href: "/intern/announcements", label: "Announcements" },
        { href: "/profile", label: "Profile" },
      ],
    },
  ],
};
