import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    // pg closes an idle connection after 10 s by default. A new connection to a remote database costs a
    // TCP + TLS + auth handshake, so a user who pauses between clicks paid it on almost every request.
    idleTimeoutMillis: 60_000,
    // Connections per app instance. One page runs several queries at once, so this caps how many
    // requests one instance serves in parallel. Keep (instances x this) under the database's connection limit.
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
    keepAlive: true,
  });
  return new PrismaClient({ adapter });
}

/**
 * One Prisma client and one connection pool per process. The production build loads this module in two
 * separate module runtimes (pages and route handlers), so the instance lives on globalThis in every
 * environment. In development this also survives hot reloads.
 */
export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient();

globalForPrisma.prisma = prisma;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export type Db = PrismaClient | Tx;
