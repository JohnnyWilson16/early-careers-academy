import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { env } from "@/lib/config/env";
import { prisma } from "@/lib/database/prisma";
import { sendEmailSafely } from "@/server/email/email-adapter";

function createAuth() {
  const config = env();
  return betterAuth({
    appName: "Intern Training Portal",
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.APP_URL],
    // The app uses sign-in, sign-out and password reset only. Profile changes go through /api/v1/me, which validates them.
    disabledPaths: ["/update-user", "/sign-up/email", "/change-email", "/delete-user", "/sign-in/social", "/link-social", "/unlink-account"],
    // Reset tokens are stored as hashes, like invitation tokens, so a database read cannot take over an account.
    verification: { storeIdentifier: "hashed" },
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: config.NODE_ENV === "production",
      ipAddress: { ipAddressHeaders: [config.CLIENT_IP_HEADER] },
    },
    emailAndPassword: {
      enabled: true,
      // Accounts are created only through invitations (see invitation-service.ts).
      disableSignUp: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        // Invited and deactivated users have no password to reset. A reset would also block the pending invitation.
        const row = await prisma.user.findUnique({ where: { id: user.id }, select: { status: true } });
        if (row?.status !== "ACTIVE") return;
        const url = `${config.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
        await sendEmailSafely({
          to: user.email,
          subject: "Reset your Intern Training Portal password",
          text: `Open this link to choose a new password. It expires in 1 hour.\n\n${url}`,
        });
      },
    },
    session: {
      expiresIn: config.SESSION_MAX_AGE_HOURS * 60 * 60,
      updateAge: 60 * 60,
    },
    rateLimit: {
      enabled: config.NODE_ENV !== "test",
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 300, max: 3 },
        "/reset-password": { window: 300, max: 5 },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Only active users may hold a session. Invited and deactivated users are refused.
          before: async (session) => {
            const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { status: true } });
            if (!user || user.status !== "ACTIVE") return false;
          },
          after: async (session) => {
            await prisma.user.update({ where: { id: session.userId }, data: { lastLoginAt: new Date() } });
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
// On globalThis for the same reason as the Prisma client: one instance for pages and route handlers.
const globalForAuth = globalThis as unknown as { betterAuthInstance?: Auth };

/** Lazily created so that `next build` does not need runtime secrets. */
export function getAuth(): Auth {
  return (globalForAuth.betterAuthInstance ??= createAuth());
}
