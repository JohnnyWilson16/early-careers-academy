import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { isAdmin, requirePermission } from "@/server/authorization/guards";
import type { RoleKey } from "@/server/authorization/permissions";
import { staffCohortScope } from "@/server/authorization/scope";
import { ConflictError, ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { invitationUrl, newInvitationToken, sendInvitationEmail } from "./invitation-service";

const userSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  title: true,
  phone: true,
  lastLoginAt: true,
  createdAt: true,
  roles: { select: { role: { select: { key: true } } } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toUserDto(u: UserRow) {
  const { roles, ...rest } = u;
  return { ...rest, roles: roles.map((r) => r.role.key as RoleKey) };
}

export async function getMe(actor: Actor) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: userSelect });
  return { ...toUserDto(user), permissions: [...actor.permissions] };
}

export async function updateMe(actor: Actor, input: { name: string; title?: string | null; phone?: string | null }) {
  const user = await prisma.user.update({
    where: { id: actor.userId },
    data: { name: input.name, title: input.title, phone: input.phone },
    select: userSelect,
  });
  return toUserDto(user);
}

/** Where clause for users the actor may list. Staff see members of their cohorts only. */
async function visibleUsersWhere(actor: Actor): Promise<Prisma.UserWhereInput> {
  requirePermission(actor, "users:read");
  if (isAdmin(actor)) return { organizationId: actor.organizationId };
  const cohorts = (await staffCohortScope(actor)) ?? [];
  return { organizationId: actor.organizationId, cohortMemberships: { some: { cohortId: { in: cohorts } } } };
}

export async function listUsers(
  actor: Actor,
  query: { role?: RoleKey; status?: "INVITED" | "ACTIVE" | "DEACTIVATED"; q?: string },
  p: Pagination,
) {
  const base = await visibleUsersWhere(actor);
  const where: Prisma.UserWhereInput = {
    ...base,
    ...(query.role ? { roles: { some: { role: { key: query.role } } } } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? { OR: [{ name: { contains: query.q, mode: "insensitive" } }, { email: { contains: query.q, mode: "insensitive" } }] }
      : {}),
  };
  const rows = await prisma.user.findMany({
    where,
    select: { ...userSelect, cohortMemberships: { select: { role: true, cohort: { select: { id: true, name: true } } } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    ...cursorArgs(p),
  });
  const page = toPage(rows, p);
  return {
    ...page,
    items: page.items.map(({ cohortMemberships, ...u }) => ({
      ...toUserDto(u),
      cohorts: cohortMemberships.map((m) => ({ id: m.cohort.id, name: m.cohort.name, role: m.role })),
    })),
  };
}

export async function getUser(actor: Actor, userId: string) {
  const where = await visibleUsersWhere(actor);
  const user = await prisma.user.findFirst({
    where: { AND: [where, { id: userId }] },
    select: {
      ...userSelect,
      cohortMemberships: { select: { role: true, cohort: { select: { id: true, name: true, status: true } } } },
    },
  });
  if (!user) throw new NotFoundError("User");
  const invitation = isAdmin(actor)
    ? await prisma.invitation.findUnique({ where: { userId }, select: { expiresAt: true, acceptedAt: true } })
    : null;
  const { cohortMemberships, ...rest } = user;
  return {
    ...toUserDto(rest),
    cohorts: cohortMemberships.map((m) => ({ ...m.cohort, role: m.role })),
    invitation,
  };
}

async function roleIds(keys: RoleKey[]) {
  const roles = await prisma.role.findMany({ where: { key: { in: keys } }, select: { id: true, key: true } });
  if (roles.length !== keys.length) throw new ValidationError("Unknown role.");
  return roles;
}

export async function inviteUser(
  actor: Actor,
  input: { name: string; email: string; role: RoleKey; cohortId?: string | null },
) {
  requirePermission(actor, "users:manage");
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new ConflictError("A user with this email already exists.");
  if (input.cohortId) {
    if (input.role === "ADMIN") throw new ValidationError("Administrators are not added to cohorts.");
    const cohort = await prisma.cohort.findFirst({ where: { id: input.cohortId, organizationId: actor.organizationId } });
    if (!cohort) throw new NotFoundError("Cohort");
  }
  const [role] = await roleIds([input.role]);
  const { token, tokenHash, expiresAt } = newInvitationToken();

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name,
        email: input.email,
        status: "INVITED",
        roles: { create: { roleId: role!.id } },
      },
      select: userSelect,
    });
    await tx.invitation.create({
      data: {
        organizationId: actor.organizationId,
        userId: created.id,
        email: input.email,
        tokenHash,
        role: input.role,
        cohortId: input.cohortId ?? null,
        invitedById: actor.userId,
        expiresAt,
      },
    });
    if (input.cohortId && input.role !== "ADMIN") {
      await tx.cohortMember.create({ data: { cohortId: input.cohortId, userId: created.id, role: input.role } });
    }
    await audit(tx, actor, "user.invited", "User", created.id, { email: input.email, role: input.role, cohortId: input.cohortId ?? null });
    return created;
  });

  const org = await prisma.organization.findUniqueOrThrow({ where: { id: actor.organizationId }, select: { name: true } });
  await sendInvitationEmail(input.email, input.name, token, org.name);
  // The link is returned to the administrator so onboarding works even without an email provider.
  return { user: toUserDto(user), invitationUrl: invitationUrl(token), expiresAt };
}

export async function resendInvitation(actor: Actor, userId: string) {
  requirePermission(actor, "users:manage");
  const user = await prisma.user.findFirst({ where: { id: userId, organizationId: actor.organizationId } });
  if (!user) throw new NotFoundError("User");
  if (user.status !== "INVITED") throw new InvalidStateError("Only invited users who have not activated can get a new invitation.");
  const { token, tokenHash, expiresAt } = newInvitationToken();
  await prisma.$transaction(async (tx) => {
    await tx.invitation.update({ where: { userId }, data: { tokenHash, expiresAt, invitedById: actor.userId } });
    await audit(tx, actor, "user.invitation_resent", "User", userId);
  });
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: actor.organizationId }, select: { name: true } });
  await sendInvitationEmail(user.email, user.name, token, org.name);
  return { invitationUrl: invitationUrl(token), expiresAt };
}

export async function updateUser(actor: Actor, userId: string, input: { name?: string; title?: string | null; roles?: RoleKey[] }) {
  requirePermission(actor, "users:manage");
  const user = await prisma.user.findFirst({ where: { id: userId, organizationId: actor.organizationId }, select: userSelect });
  if (!user) throw new NotFoundError("User");
  const before = toUserDto(user);
  if (input.roles && userId === actor.userId && !input.roles.includes("ADMIN")) {
    throw new ForbiddenError("You cannot remove your own administrator role.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    if (input.roles) {
      const roles = await roleIds([...new Set(input.roles)]);
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.createMany({ data: roles.map((r) => ({ userId, roleId: r.id })) });
      await audit(tx, actor, "user.roles_changed", "User", userId, { from: before.roles, to: input.roles });
    }
    const u = await tx.user.update({ where: { id: userId }, data: { name: input.name, title: input.title }, select: userSelect });
    if (input.name !== undefined || input.title !== undefined) await audit(tx, actor, "user.updated", "User", userId);
    return u;
  });
  return toUserDto(updated);
}

export async function setUserStatus(actor: Actor, userId: string, status: "ACTIVE" | "DEACTIVATED") {
  requirePermission(actor, "users:manage");
  if (userId === actor.userId) throw new ForbiddenError("You cannot change your own account status.");
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId: actor.organizationId },
    select: { id: true, status: true, accounts: { select: { id: true } } },
  });
  if (!user) throw new NotFoundError("User");
  if (status === "ACTIVE" && user.accounts.length === 0) {
    throw new InvalidStateError("This user has not accepted the invitation yet.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id: userId }, data: { status }, select: userSelect });
    // Deactivation ends every open session immediately.
    if (status === "DEACTIVATED") await tx.session.deleteMany({ where: { userId } });
    await audit(tx, actor, "user.status_changed", "User", userId, { from: user.status, to: status });
    return u;
  });
  return toUserDto(updated);
}
