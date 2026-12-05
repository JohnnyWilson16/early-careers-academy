"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/forms/field";

const emailSchema = z.object({ email: z.string().trim().email("Enter a valid email.") });

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  async function onSubmit(values: z.infer<typeof emailSchema>) {
    setError(null);
    const { error } = await authClient.requestPasswordReset({ email: values.email, redirectTo: "/reset-password" });
    if (error && error.status === 429) {
      setError("Too many requests. Wait a few minutes and try again.");
      return;
    }
    // Same message whether or not the account exists (no account enumeration).
    setSent(true);
  }
  if (sent) {
    return (
      <div className="space-y-4">
        <Alert>If an active account uses this email, a reset link is on its way. The link expires in 1 hour.</Alert>
        <Link href="/login" className="text-sm text-primary hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold">Reset password</h1>
        <p className="text-sm text-muted-foreground">Enter your work email. We send a reset link.</p>
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Send reset link
      </Button>
      <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-foreground">
        Back to sign in
      </Link>
    </form>
  );
}

const resetSchema = z
  .object({ password: z.string().min(10, "Use at least 10 characters.").max(128), confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirmPassword: "" } });
  async function onSubmit(values: z.infer<typeof resetSchema>) {
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: values.password, token });
    if (error) {
      setError("The reset link is invalid or expired. Request a new one.");
      return;
    }
    router.replace("/login");
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Field label="New password" htmlFor="password" error={form.formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirmPassword" error={form.formState.errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Save password
      </Button>
    </form>
  );
}
