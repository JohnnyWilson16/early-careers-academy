import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { AnnouncementsPage } from "@/features/notifications/announcements-page";

export const metadata = { title: "Announcements" };

export default async function Page({ searchParams }: PageProps<"/trainer/announcements">) {
  const actor = await requirePageActor("TRAINER");
  return <AnnouncementsPage actor={actor} basePath="/trainer/announcements" searchParams={flat(await searchParams)} />;
}
