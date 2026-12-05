import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { AnnouncementsPage } from "@/features/notifications/announcements-page";

export const metadata = { title: "Announcements" };

export default async function Page({ searchParams }: PageProps<"/admin/announcements">) {
  const actor = await requirePageActor("ADMIN");
  return <AnnouncementsPage actor={actor} basePath="/admin/announcements" searchParams={flat(await searchParams)} />;
}
