import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth/auth";
import { env } from "@/lib/config/env";
import { clientIpFromHeaders } from "@/lib/http/client-ip";
import { prisma } from "@/lib/database/prisma";
import { UnauthenticatedError } from "@/server/errors/app-error";
import { ROLE_KEYS, type PermissionKey, type RoleKey } from "./permissions";

/** The verified identity behind a request. Built only from the database, never from client input. */
export interface Actor {
  userId: string;
  organizationId: string;
  name: string;
  email: string;
  roles: RoleKey[];
  permissions: ReadonlySet<PermissionKey>;
  ip?: string | null;
}

export async function loadActorByUserId(userId: string): Promise<Actor | null> {
  // Three flat queries in one round trip. One nested select ran five queries one after another,
  // and every page and every API call pays for this lookup.
  const [user, roleRows, permissionRows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, organizationId: true, name: true, email: true, status: true } }),
    prisma.role.findMany({ where: { users: { some: { userId } } }, select: { key: true } }),
    prisma.permission.findMany({ where: { roles: { some: { role: { users: { some: { userId } } } } } }, select: { key: true } }),
  ]);
  if (!user || user.status !== "ACTIVE") return null;
  const roles = roleRows.map((r) => r.key).filter((k): k is RoleKey => (ROLE_KEYS as readonly string[]).includes(k));
  const permissions = new Set<PermissionKey>(permissionRows.map((p) => p.key as PermissionKey));
  return { userId: user.id, organizationId: user.organizationId, name: user.name, email: user.email, roles, permissions };
}

function clientIp(h: Headers): string | null {
  return clientIpFromHeaders(h, env().CLIENT_IP_HEADER);
}

/** Resolves the actor from the session cookie in the given headers. Returns null when not signed in. */
export async function getActorFromHeaders(h: Headers): Promise<Actor | null> {
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return null;
  const actor = await loadActorByUserId(session.user.id);
  if (!actor) return null;
  return { ...actor, ip: clientIp(h) };
}

/** Per-request cached actor for Server Components. */
export const getCurrentActor = cache(async (): Promise<Actor | null> => {
  return getActorFromHeaders(await headers());
});

export async function requireCurrentActor(): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) throw new UnauthenticatedError();
  return actor;
}
