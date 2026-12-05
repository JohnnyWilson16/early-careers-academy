import Link from "next/link";
import { prisma } from "@/lib/database/prisma";
import { requirePageActor } from "@/lib/auth/page-guard";
import { manageableProgramWhere } from "@/server/authorization/scope";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatBytes, formatDate, humanize } from "@/lib/utils/format";
import { cursorArgs, toPage } from "@/server/http/pagination";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Pager } from "@/components/shared/pager";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Learning materials" };

export default async function Page({ searchParams }: PageProps<"/trainer/materials">) {
  const actor = await requirePageActor("TRAINER");
  const sp = flat(await searchParams);
  const p = pageParams(sp, 50);
  const where = await manageableProgramWhere(actor);
  const rows = await prisma.learningMaterial.findMany({
    where: { module: { program: where } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    include: { module: { select: { title: true, program: { select: { id: true, title: true } } } } },
    ...cursorArgs(p),
  });
  const page = toPage(rows, p);
  return (
    <>
      <PageHeader title="Learning materials" description="All materials in programs you manage. Add materials from the program editor." />
      {page.items.length === 0 ? (
        <EmptyState title="No materials yet" description="Open a training program and use “Add material” on a module." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Material</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Program / module</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <Link href={`/trainer/programs/${m.module.program.id}`} className="font-medium hover:underline">
                    {m.title}
                  </Link>
                  {m.fileName && <div className="text-xs text-muted-foreground">{m.fileName} · {formatBytes(m.sizeBytes)}</div>}
                </TableCell>
                <TableCell>
                  <Badge variant="neutral">{humanize(m.type)}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {m.module.program.title} / {m.module.title}
                </TableCell>
                <TableCell>{m.uploadStatus === "PENDING" ? <StatusBadge status="PENDING" /> : <StatusBadge status={m.isPublished ? "PUBLISHED" : "DRAFT"} />}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(m.updatedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={page.nextCursor} searchParams={sp} basePath="/trainer/materials" />
    </>
  );
}
