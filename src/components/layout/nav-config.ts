import type { RoleKey } from "@/server/authorization/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

/** Sidebar items per role. Navigation is convenience only; every page and API call is authorized on the server. */
export const NAV: Record<RoleKey, NavItem[]> = {
  ADMIN: [
    { href: "/admin", label: "Overview", icon: "layout-dashboard" },
    { href: "/admin/users?role=INTERN", label: "Interns", icon: "graduation-cap" },
    { href: "/admin/users?role=TRAINER", label: "Trainers", icon: "presentation" },
    { href: "/admin/users?role=MENTOR", label: "Mentors", icon: "user-check" },
    { href: "/admin/cohorts", label: "Cohorts", icon: "users" },
    { href: "/admin/programs", label: "Training Programs", icon: "book-open" },
    { href: "/admin/assessments", label: "Assessments", icon: "clipboard-check" },
    { href: "/admin/submissions", label: "Submissions", icon: "inbox" },
    { href: "/admin/analytics", label: "Analytics", icon: "bar-chart" },
    { href: "/admin/announcements", label: "Announcements", icon: "megaphone" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
  ],
  TRAINER: [
    { href: "/trainer", label: "Overview", icon: "layout-dashboard" },
    { href: "/trainer/cohorts", label: "My Cohorts", icon: "users" },
    { href: "/trainer/programs", label: "Training Programs", icon: "book-open" },
    { href: "/trainer/materials", label: "Learning Materials", icon: "file-text" },
    { href: "/trainer/quizzes", label: "Quizzes", icon: "list-checks" },
    { href: "/trainer/assignments", label: "Assignments", icon: "clipboard-check" },
    { href: "/trainer/submissions", label: "Submissions", icon: "inbox" },
    { href: "/trainer/announcements", label: "Announcements", icon: "megaphone" },
  ],
  MENTOR: [
    { href: "/mentor", label: "Overview", icon: "layout-dashboard" },
    { href: "/mentor/interns", label: "My Interns", icon: "graduation-cap" },
    { href: "/mentor/reviews", label: "Review Queue", icon: "inbox" },
    { href: "/mentor/history", label: "Evaluation History", icon: "history" },
    { href: "/mentor/performance", label: "Performance", icon: "bar-chart" },
  ],
  INTERN: [
    { href: "/intern", label: "Dashboard", icon: "layout-dashboard" },
    { href: "/intern/learning", label: "My Learning", icon: "book-open" },
    { href: "/intern/quizzes", label: "Quizzes", icon: "list-checks" },
    { href: "/intern/assignments", label: "Assignments", icon: "clipboard-check" },
    { href: "/intern/submissions", label: "My Submissions", icon: "inbox" },
    { href: "/intern/progress", label: "My Progress", icon: "bar-chart" },
    { href: "/intern/announcements", label: "Announcements", icon: "megaphone" },
    { href: "/profile", label: "Profile", icon: "user" },
  ],
};
