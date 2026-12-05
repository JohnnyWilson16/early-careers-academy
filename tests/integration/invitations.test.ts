import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { inviteUser } from "@/server/services/user-service";
import { acceptInvitation, findPendingInvitation, hashToken } from "@/server/services/invitation-service";
import { createWorld, type World } from "./helpers/world";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});

function tokenOf(url: string) {
  return url.split("/").pop()!;
}

describe("invitations", () => {
  it("stores only a token hash and activates the account once", async () => {
    const email = `new-${Date.now()}@test.local`;
    const { user, invitationUrl } = await inviteUser(w.actors.admin, { name: "New Intern", email, role: "INTERN", cohortId: w.cohortA.id });
    const token = tokenOf(invitationUrl);
    const row = await prisma.invitation.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.tokenHash).toBe(hashToken(token));
    expect(row.tokenHash).not.toBe(token);
    expect((await findPendingInvitation(token))?.state).toBe("pending");

    await acceptInvitation(token, "a-strong-password-123", null);
    const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id, providerId: "credential" } });
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain("a-strong-password-123");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe("ACTIVE");
    expect(await prisma.cohortMember.count({ where: { userId: user.id, cohortId: w.cohortA.id, role: "INTERN" } })).toBe(1);

    await expect(acceptInvitation(token, "another-password-123", null)).rejects.toMatchObject({ status: 409 });
  });

  it("refuses an expired invitation", async () => {
    const { user, invitationUrl } = await inviteUser(w.actors.admin, { name: "Late", email: `late-${Date.now()}@test.local`, role: "MENTOR" });
    await prisma.invitation.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(acceptInvitation(tokenOf(invitationUrl), "a-strong-password-123", null)).rejects.toMatchObject({ status: 409 });
  });

  it("refuses an unknown token and a short password", async () => {
    await expect(acceptInvitation("not-a-real-token", "a-strong-password-123", null)).rejects.toMatchObject({ status: 404 });
    const { invitationUrl } = await inviteUser(w.actors.admin, { name: "Short", email: `short-${Date.now()}@test.local`, role: "INTERN" });
    await expect(acceptInvitation(tokenOf(invitationUrl), "short", null)).rejects.toMatchObject({ status: 422 });
  });

  it("refuses a duplicate email", async () => {
    await expect(inviteUser(w.actors.admin, { name: "Dup", email: w.actors.internA.email, role: "INTERN" })).rejects.toMatchObject({ status: 409 });
  });
});
