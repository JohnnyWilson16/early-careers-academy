"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { updateSettingsSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";

export function OrgSettingsForm({ name }: { name: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof updateSettingsSchema>>({ resolver: zodResolver(updateSettingsSchema), defaultValues: { name } });
  return (
    <form
      noValidate
      className="max-w-md space-y-4"
      onSubmit={form.handleSubmit(async (v) => {
        try {
          await api("/api/v1/settings", { method: "PATCH", body: v });
          toast.success("Settings saved");
          router.refresh();
        } catch (err) {
          toast.error(errorMessage(err));
        }
      })}
    >
      <Field label="Organization name" htmlFor="orgname" error={form.formState.errors.name?.message}>
        <Input id="orgname" {...form.register("name")} />
      </Field>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        Save
      </Button>
    </form>
  );
}
