import { requirePageActor } from "@/lib/auth/page-guard";
import { listAuditLogs } from "@/server/services/settings-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Pager } from "@/components/shared/pager";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Audit log" };

export default async function Page({ searchParams }: PageProps<"/admin/audit-logs">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const logs = await listAuditLogs(actor, pageParams(sp, 50), { action: sp.action?.slice(0, 60) || undefined, entityType: sp.entityType?.slice(0, 60) || undefined });
  return (
    <>
      <PageHeader title="Audit log" description="A permanent record of sign-ins, role changes, publishing and grading." back={{ href: "/admin/settings", label: "Settings" }} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Input name="action" placeholder="Action, e.g. submission.evaluated" defaultValue={sp.action ?? ""} className="max-w-xs" aria-label="Filter by action" />
        <Input name="entityType" placeholder="Entity, e.g. User" defaultValue={sp.entityType ?? ""} className="max-w-48" aria-label="Filter by entity type" />
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      {logs.items.length === 0 ? (
        <EmptyState title="No audit entries match" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.items.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatDateTime(l.createdAt)}</TableCell>
                <TableCell className="text-sm">{l.actor?.name ?? "System"}</TableCell>
                <TableCell className="font-mono text-xs">{l.action}</TableCell>
                <TableCell className="text-xs">
                  {l.entityType}
                  <div className="font-mono text-muted-foreground">{l.entityId?.slice(0, 8)}</div>
                </TableCell>
                <TableCell className="max-w-sm truncate font-mono text-xs text-muted-foreground" title={JSON.stringify(l.metadata)}>
                  {JSON.stringify(l.metadata)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={logs.nextCursor} searchParams={sp} basePath="/admin/audit-logs" />
    </>
  );
}
