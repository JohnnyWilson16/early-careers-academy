import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getProgramForManage } from "@/server/services/program-service";
import { ProgramEditor } from "@/features/programs/program-editor";

export const metadata = { title: "Program editor" };

export default async function ProgramPage({ params }: PageProps<"/admin/programs/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  const program = await loadOr404(() => getProgramForManage(actor, id));
  return <ProgramEditor program={program} basePath="/admin" />;
}
