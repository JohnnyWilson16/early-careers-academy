import Link from "next/link";

/** A queue of things to do. Each row is one link with a detail line and a right-hand note. */
export function WorkList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-border border-y border-border">
      {children}
    </ul>
  );
}

export function WorkItem({ href, title, detail, note }: { href: string; title: React.ReactNode; detail?: React.ReactNode; note?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="group flex min-h-14 items-center justify-between gap-4 px-1 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0">
          <span className="block font-medium group-hover:underline">{title}</span>
          {detail && <span className="block text-sm text-muted-foreground">{detail}</span>}
        </span>
        {note && <span className="shrink-0 text-right text-sm text-muted-foreground">{note}</span>}
      </Link>
    </li>
  );
}
