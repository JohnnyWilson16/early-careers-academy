import "server-only";
import { ForbiddenError } from "@/server/errors/app-error";
import type { Actor } from "./actor";
import type { PermissionKey, RoleKey } from "./permissions";

export function hasPermission(actor: Actor, permission: PermissionKey): boolean {
  return actor.permissions.has(permission);
}

/** Throws 403 unless the actor's database roles grant the permission. */
export function requirePermission(actor: Actor, permission: PermissionKey): void {
  if (!actor.permissions.has(permission)) throw new ForbiddenError();
}

export function requireAnyPermission(actor: Actor, permissions: PermissionKey[]): void {
  if (!permissions.some((p) => actor.permissions.has(p))) throw new ForbiddenError();
}

export function hasRole(actor: Actor, role: RoleKey): boolean {
  return actor.roles.includes(role);
}

export function isAdmin(actor: Actor): boolean {
  return actor.roles.includes("ADMIN");
}
