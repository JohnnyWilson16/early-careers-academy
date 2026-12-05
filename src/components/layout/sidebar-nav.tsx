"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  GraduationCap,
  History,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Presentation,
  Settings,
  User,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { NavItem } from "./nav-config";

const ICONS: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  "graduation-cap": GraduationCap,
  presentation: Presentation,
  "user-check": UserCheck,
  users: Users,
  "book-open": BookOpen,
  "clipboard-check": ClipboardCheck,
  inbox: Inbox,
  "bar-chart": BarChart3,
  megaphone: Megaphone,
  settings: Settings,
  "file-text": FileText,
  "list-checks": ListChecks,
  history: History,
  user: User,
};

function isActive(item: NavItem, pathname: string, search: URLSearchParams, roots: string[]) {
  const [path, query] = item.href.split("?");
  if (query) {
    const [k, v] = query.split("=");
    return pathname.startsWith(path!) && search.get(k!) === v;
  }
  if (roots.includes(path!)) return pathname === path;
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const roots = ["/admin", "/trainer", "/mentor", "/intern"];
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active = isActive(item, pathname, search, roots);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-muted font-medium text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
