/**
 * Bootstraps the first administrator in a new environment without a default password.
 * Creates the organization if it does not exist, then an INVITED admin, and prints a one-time
 * invitation link. The admin sets their own password through that link. The bootstrap invitation
 * records the admin as its own inviter because no other user exists yet.
 *
 *   npm run admin:create -- --org "Acme Corp" --slug acme --name "Jane Admin" --email jane@acme.com
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { prisma } from "@/lib/database/prisma";
import { invitationUrl, newInvitationToken } from "@/server/services/invitation-service";
import { seedRbac } from "../prisma/rbac";

async function main() {
  const { values } = parseArgs({
    options: { org: { type: "string" }, slug: { type: "string" }, name: { type: "string" }, email: { type: "string" } },
  });
  const { org, slug, name, email } = values;
  if (!org || !slug || !name || !email) {
    throw new Error('Usage: npm run admin:create -- --org "Acme" --slug acme --name "Jane Admin" --email jane@acme.com');
  }
  await seedRbac(prisma);
  const organization = await prisma.organization.upsert({ where: { slug }, create: { name: org, slug }, update: {} });
  if (await prisma.user.findUnique({ where: { email: email.toLowerCase() } })) throw new Error("A user with this email already exists.");
  const role = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const { token, tokenHash, expiresAt } = newInvitationToken();
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { organizationId: organization.id, name, email: email.toLowerCase(), status: "INVITED", roles: { create: { roleId: role.id } } },
    });
    await tx.invitation.create({
      data: { organizationId: organization.id, userId: user.id, email: user.email, tokenHash, role: "ADMIN", invitedById: user.id, expiresAt },
    });
    await tx.auditLog.create({
      data: { organizationId: organization.id, actorId: null, action: "user.invited", entityType: "User", entityId: user.id, metadata: { source: "create-admin script" } },
    });
  });
  console.log(`Administrator invited. Open this link within ${Math.round((expiresAt.getTime() - Date.now()) / 3600000)} hours to set the password:`);
  console.log(invitationUrl(token));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err instanceof Error ? err.message : err);
    await prisma.$disconnect();
    process.exit(1);
  });
