import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { isAdmin } from "@/server/authorization/guards";
import { cohortIdsForUser } from "@/server/authorization/scope";
import { listAnnouncements } from "@/server/services/announcement-service";
import { pageParams } from "@/lib/utils/search-params";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { AnnouncementForm } from "./announcement-form";
import { AnnouncementList } from "./announcement-views";

export async function AnnouncementsPage({ actor, basePath, searchParams }: { actor: Actor; basePath: string; searchParams: Record<string, string | undefined> }) {
  const list = await listAnnouncements(actor, pageParams(searchParams));
  const canPost = actor.permissions.has("announcements:create");
  const cohorts = canPost
    ? await prisma.cohort.findMany({
        where: { organizationId: actor.organizationId, ...(isAdmin(actor) ? {} : { id: { in: await cohortIdsForUser(actor.userId, ["TRAINER"]) } }) },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];
  return (
    <>
      <PageHeader title="Announcements" />
      {canPost && (
        <Section title="New announcement">
          <AnnouncementForm cohorts={cohorts} allowEveryone={isAdmin(actor)} />
        </Section>
      )}
      <Section title="Recent">
        <AnnouncementList items={list.items} />
        <Pager nextCursor={list.nextCursor} searchParams={searchParams} basePath={basePath} />
      </Section>
    </>
  );
}
