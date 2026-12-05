"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { acceptInvitationSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/forms/field";

type Values = z.input<typeof acceptInvitationSchema>;

export function AcceptInvitationForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(acceptInvitationSchema), defaultValues: { token, password: "", confirmPassword: "" } });

  async function onSubmit(values: Values) {
    setError(null);
    try {
      await api("/api/v1/invitations/accept", { method: "POST", body: values });
      const { error } = await authClient.signIn.email({ email, password: values.password });
      if (error) {
        router.replace("/login");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {error && <Alert variant="destructive">{error}</Alert>}
      <input type="hidden" {...form.register("token")} />
      <Field label="New password" htmlFor="password" error={form.formState.errors.password?.message} hint="At least 10 characters.">
        <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirmPassword" error={form.formState.errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Activating…" : "Activate account"}
      </Button>
    </form>
  );
}
