"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { createCohortSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/forms/field";

type Values = z.input<typeof createCohortSchema>;

export interface CohortFormDefaults {
  id: string;
  name: string;
  description: string | null;
  startDate: string;
  endDate: string;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
}

export function CohortFormDialog({ cohort }: { cohort?: CohortFormDefaults }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(createCohortSchema),
    defaultValues: cohort
      ? { name: cohort.name, description: cohort.description ?? "", startDate: cohort.startDate, endDate: cohort.endDate, status: cohort.status }
      : { name: "", description: "", startDate: "", endDate: "", status: "PLANNED" },
  });
  async function onSubmit(values: Values) {
    try {
      if (cohort) {
        await api(`/api/v1/cohorts/${cohort.id}`, { method: "PATCH", body: values });
        toast.success("Cohort updated");
      } else {
        const created = await api<{ id: string }>("/api/v1/cohorts", { method: "POST", body: values });
        toast.success("Cohort created");
        router.push(`/admin/cohorts/${created.id}`);
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={cohort ? "outline" : "default"}>{cohort ? "Edit cohort" : "New cohort"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cohort ? "Edit cohort" : "New cohort"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Name" htmlFor="name" error={e.name?.message} hint="Example: AI/ML Interns - December 2026">
            <Input id="name" {...form.register("name")} />
          </Field>
          <Field label="Description" htmlFor="description" error={e.description?.message}>
            <Textarea id="description" rows={3} {...form.register("description")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" htmlFor="startDate" error={e.startDate?.message}>
              <Input id="startDate" type="date" {...form.register("startDate")} />
            </Field>
            <Field label="End date" htmlFor="endDate" error={e.endDate?.message}>
              <Input id="endDate" type="date" {...form.register("endDate")} />
            </Field>
          </div>
          <Field label="Status" htmlFor="status" error={e.status?.message}>
            <NativeSelect id="status" {...form.register("status")}>
              <option value="PLANNED">Planned</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </NativeSelect>
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {cohort ? "Save changes" : "Create cohort"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
