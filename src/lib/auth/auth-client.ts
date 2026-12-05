"use client";
import { createAuthClient } from "better-auth/react";

/** Browser client for Better Auth endpoints (sign in, sign out, password reset). Same-origin. */
export const authClient = createAuthClient();
