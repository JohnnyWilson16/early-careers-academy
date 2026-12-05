import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getAuth } from "@/lib/auth/auth";
import { env } from "@/lib/config/env";
import { prisma } from "@/lib/database/prisma";
import { sendEmailSafely } from "@/server/email/email-adapter";
import { InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { audit } from "./audit-service";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newInvitationToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env().INVITATION_TTL_HOURS * 60 * 60 * 1000);
  return { token, tokenHash: hashToken(token), expiresAt };
}

export function invitationUrl(token: string): string {
  return `${env().APP_URL}/invitation/${encodeURIComponent(token)}`;
}

export async function sendInvitationEmail(to: string, name: string, token: string, orgName: string) {
  await sendEmailSafely({
    to,
    subject: `You are invited to ${orgName} Intern Training Portal`,
    text: `Hello ${name},\n\nOpen this link to set your password and activate your account. The link expires in ${env().INVITATION_TTL_HOURS} hours.\n\n${invitationUrl(token)}`,
  });
}

/** Looks up a pending invitation by its raw token. Only the hash is stored. */
export async function findPendingInvitation(token: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { organization: { select: { name: true } } },
  });
  if (!invitation) return null;
  const user = await prisma.user.findUnique({ where: { id: invitation.userId }, select: { name: true, email: true, status: true } });
  if (!user) return null;
  const state = invitation.acceptedAt
    ? "accepted"
    : invitation.expiresAt < new Date()
      ? "expired"
      : user.status !== "INVITED"
        ? "invalid"
        : "pending";
  return { invitation, user, state } as const;
}

/**
 * Activates an invited account. The password is hashed by Better Auth's own hasher and stored
 * through its internal adapter — the app never implements hashing itself.
 */
export async function acceptInvitation(token: string, password: string, ip: string | null) {
  const found = await findPendingInvitation(token);
  if (!found) throw new NotFoundError("Invitation");
  if (found.state !== "pending") throw new InvalidStateError(`This invitation is ${found.state}. Ask your administrator for a new one.`);
  const { invitation } = found;

  const ctx = await getAuth().$context;
  if (password.length < ctx.password.config.minPasswordLength) {
    throw new ValidationError(`Use at least ${ctx.password.config.minPasswordLength} characters.`);
  }
  const hash = await ctx.password.hash(password);

  await prisma.$transaction(async (tx) => {
    // Guard against a double submit: only one request can flip acceptedAt.
    const claimed = await tx.invitation.updateMany({
      where: { id: invitation.id, acceptedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw new InvalidStateError("This invitation was already used.");
    await tx.account.create({
      data: { userId: invitation.userId, providerId: "credential", accountId: invitation.userId, password: hash },
    });
    await tx.user.update({ where: { id: invitation.userId }, data: { status: "ACTIVE", emailVerified: true } });
    await audit(tx, { userId: invitation.userId, organizationId: invitation.organizationId, ip }, "user.activated", "User", invitation.userId);
  });

  return { email: found.user.email };
}
