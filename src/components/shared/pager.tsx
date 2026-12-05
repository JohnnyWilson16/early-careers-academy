import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Cursor pagination control. Keeps existing query parameters. */
export function Pager({ nextCursor, searchParams, basePath }: { nextCursor: string | null; searchParams: Record<string, string | undefined>; basePath: string }) {
  const hasCursor = Boolean(searchParams.cursor);
  if (!nextCursor && !hasCursor) return null;
  const params = (cursor?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (v && k !== "cursor") p.set(k, v);
    if (cursor) p.set("cursor", cursor);
    const s = p.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  return (
    <div className="mt-4 flex justify-end gap-2">
      {hasCursor && (
        <Button variant="outline" size="sm" asChild>
          <Link href={params()}>First page</Link>
        </Button>
      )}
      {nextCursor && (
        <Button variant="outline" size="sm" asChild>
          <Link href={params(nextCursor)}>Next page</Link>
        </Button>
      )}
    </div>
  );
}
