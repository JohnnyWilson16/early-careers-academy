import { requirePageActor } from "@/lib/auth/page-guard";
import { listPrograms } from "@/server/services/program-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { ProgramList } from "@/features/programs/program-list";

export const metadata = { title: "Programs" };

export default async function ProgramsPage({ searchParams }: PageProps<"/mentor/programs">) {
  const actor = await requirePageActor("MENTOR");
  const sp = flat(await searchParams);
  const programs = await listPrograms(actor, pageParams(sp), "PUBLISHED");
  return (
    <>
      <PageHeader title="Programs" description="The published programs of the cohorts you mentor. You can read them, and only trainers can change them." />
      <ProgramList programs={programs.items} basePath="/mentor" emptyHint="A program appears here when it is published and assigned to a cohort that you mentor." />
      <Pager nextCursor={programs.nextCursor} searchParams={sp} basePath="/mentor/programs" />
    </>
  );
}
