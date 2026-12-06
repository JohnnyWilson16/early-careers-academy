import { requirePageActor } from "@/lib/auth/page-guard";
import { listPrograms } from "@/server/services/program-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { ProgramFormDialog } from "@/features/programs/program-dialogs";
import { ProgramList } from "@/features/programs/program-list";

export const metadata = { title: "Training programs" };

export default async function ProgramsPage({ searchParams }: PageProps<"/admin/programs">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const programs = await listPrograms(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Training programs" description="Each program holds modules. Each module holds materials, quizzes and assignments." actions={<ProgramFormDialog basePath="/admin" />} />
      <ProgramList programs={programs.items} basePath="/admin" />
      <Pager nextCursor={programs.nextCursor} searchParams={sp} basePath="/admin/programs" />
    </>
  );
}
