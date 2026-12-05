import { withApi, parseBody, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { createAnnouncementSchema } from "@/lib/validation/schemas";
import { createAnnouncement, listAnnouncements } from "@/server/services/announcement-service";

export const GET = withApi(async ({ req, actor }) => listAnnouncements(actor, parseQuery(req, paginationSchema)));

export const POST = withApi(async ({ req, actor }) => createAnnouncement(actor, await parseBody(req, createAnnouncementSchema)), { permission: "announcements:create" });
