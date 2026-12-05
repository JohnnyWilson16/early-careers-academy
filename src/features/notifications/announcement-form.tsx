"use client";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { createAnnouncementSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/field";

type Values = z.input<typeof createAnnouncementSchema>;

export function AnnouncementForm({ cohorts, allowEveryone }: { cohorts: { id: string; name: string }[]; allowEveryone: boolean }) {
  const router = useRouter();
  const form = useForm<Values>({ resolver: zodResolver(createAnnouncementSchema), defaultValues: { title: "", body: "", cohortId: allowEveryone ? "" : cohorts[0]?.id ?? "" } });
  async function onSubmit(v: Values) {
    try {
      await api("/api/v1/announcements", { method: "POST", body: { ...v, cohortId: v.cohortId || null } });
      toast.success("Announcement posted. Interns were notified.");
      form.reset();
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  if (!allowEveryone && cohorts.length === 0) return <p className="text-sm text-muted-foreground">You can post once you train a cohort.</p>;
  return (
    <Card>
      <CardContent className="pt-5">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3" noValidate>
          <Field label="Audience" htmlFor="cohortId">
            <NativeSelect id="cohortId" {...form.register("cohortId")}>
              {allowEveryone && <option value="">Everyone in the organization</option>}
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Title" htmlFor="atitle" error={form.formState.errors.title?.message}>
            <Input id="atitle" {...form.register("title")} />
          </Field>
          <Field label="Message" htmlFor="abody" error={form.formState.errors.body?.message}>
            <Textarea id="abody" rows={4} {...form.register("body")} />
          </Field>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            Post announcement
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
