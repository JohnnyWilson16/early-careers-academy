import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/authorization/actor";
import { homePathFor } from "@/server/authorization/permissions";
import { LoginForm } from "@/features/auth/login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const actor = await getCurrentActor();
  if (actor) redirect(homePathFor(actor.roles));
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
