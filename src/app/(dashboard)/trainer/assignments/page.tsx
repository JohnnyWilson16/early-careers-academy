import { requirePageActor } from "@/lib/auth/page-guard";
import { listAssignments } from "@/server/services/assignment-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { StaffAssignmentTable } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "Assignments" };

export default async function Page({ searchParams }: PageProps<"/trainer/assignments">) {
  const actor = await requirePageActor("TRAINER");
  const sp = flat(await searchParams);
  const assignments = await listAssignments(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Assignments" description="Assignments for the cohorts you train." />
      <StaffAssignmentTable assignments={assignments.items} basePath="/trainer" />
      <Pager nextCursor={assignments.nextCursor} searchParams={sp} basePath="/trainer/assignments" />
    </>
  );
}
