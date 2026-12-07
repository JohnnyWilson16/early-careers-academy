"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { updateProfileSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";

type Values = z.input<typeof updateProfileSchema>;

export function ProfileForm({ defaults }: { defaults: { name: string; title: string | null; phone: string | null } }) {
  const router = useRouter();
  const form = useForm<Values>({ resolver: zodResolver(updateProfileSchema), defaultValues: { name: defaults.name, title: defaults.title ?? "", phone: defaults.phone ?? "" } });
  async function onSubmit(v: Values) {
    try {
      await api("/api/v1/me", { method: "PATCH", body: v });
      toast.success("Profile saved");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-md space-y-4" noValidate>
      <Field label="Full name" htmlFor="name" error={form.formState.errors.name?.message}>
        <Input id="name" autoComplete="name" {...form.register("name")} />
      </Field>
      <Field label="Job title" htmlFor="title" error={form.formState.errors.title?.message}>
        <Input id="title" autoComplete="organization-title" {...form.register("title")} />
      </Field>
      <Field label="Phone" htmlFor="phone" error={form.formState.errors.phone?.message}>
        <Input id="phone" type="tel" autoComplete="tel" {...form.register("phone")} />
      </Field>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        Save profile
      </Button>
    </form>
  );
}
