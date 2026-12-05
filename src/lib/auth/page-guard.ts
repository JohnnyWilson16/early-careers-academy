import "server-only";
import { redirect, notFound } from "next/navigation";
import { getCurrentActor, type Actor } from "@/server/authorization/actor";
import { homePathFor, type RoleKey } from "@/server/authorization/permissions";
import { AppError } from "@/server/errors/app-error";

/** Server-side page guard. Unauthenticated → /login. Wrong role → the user's own dashboard. */
export async function requirePageActor(role?: RoleKey): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");
  if (role && !actor.roles.includes(role)) redirect(homePathFor(actor.roles));
  return actor;
}

/** Runs a service call for a page. Not-found and forbidden map to the 404 page; other errors bubble to error.tsx. */
export async function loadOr404<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError && (err.status === 404 || err.status === 403)) notFound();
    throw err;
  }
}
