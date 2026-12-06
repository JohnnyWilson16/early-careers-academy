import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { AnnouncementsPage } from "@/features/notifications/announcements-page";

export const metadata = { title: "Announcements" };

export default async function Page({ searchParams }: PageProps<"/intern/announcements">) {
  const actor = await requirePageActor("INTERN");
  return <AnnouncementsPage actor={actor} basePath="/intern/announcements" searchParams={flat(await searchParams)} />;
}
