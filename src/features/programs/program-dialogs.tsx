"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { createModuleSchema, createProgramSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { fromLocalInput } from "@/lib/utils/datetime-local";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/forms/field";

type ProgramValues = z.input<typeof createProgramSchema>;

export function ProgramFormDialog({ basePath, program }: { basePath: string; program?: { id: string; title: string; description: string | null } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<ProgramValues>({
    resolver: zodResolver(createProgramSchema),
    defaultValues: { title: program?.title ?? "", description: program?.description ?? "" },
  });
  async function onSubmit(values: ProgramValues) {
    try {
      if (program) {
        await api(`/api/v1/programs/${program.id}`, { method: "PATCH", body: values });
        toast.success("Program updated");
      } else {
        const created = await api<{ id: string }>("/api/v1/programs", { method: "POST", body: values });
        toast.success("Program created as a draft");
        router.push(`${basePath}/programs/${created.id}`);
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={program ? "outline" : "default"}>{program ? "Edit details" : "New program"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{program ? "Edit program" : "New training program"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Title" htmlFor="title" error={form.formState.errors.title?.message}>
            <Input id="title" {...form.register("title")} />
          </Field>
          <Field label="Description" htmlFor="description" error={form.formState.errors.description?.message}>
            <Textarea id="description" rows={4} {...form.register("description")} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {program ? "Save" : "Create program"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ModuleValues = z.input<typeof createModuleSchema>;

export function AddModuleForm({ programId }: { programId: string }) {
  const router = useRouter();
  const form = useForm<ModuleValues>({ resolver: zodResolver(createModuleSchema), defaultValues: { title: "", description: "", availableFrom: "" } });
  async function onSubmit(values: ModuleValues) {
    try {
      await api(`/api/v1/programs/${programId}/modules`, {
        method: "POST",
        body: { ...values, availableFrom: fromLocalInput(values.availableFrom ? String(values.availableFrom) : null) },
      });
      toast.success("Module added");
      form.reset();
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-3 rounded-lg border border-dashed border-border p-4 md:grid-cols-[2fr_1fr_auto] md:items-end" noValidate>
      <Field label="New module title" htmlFor="module-title" error={form.formState.errors.title?.message}>
        <Input id="module-title" placeholder="Example: Module 3 – Testing" {...form.register("title")} />
      </Field>
      <Field label="Available from (optional)" htmlFor="module-from" error={form.formState.errors.availableFrom?.message} hint="In your local time. The portal shows times in India time (IST).">
        <Input id="module-from" type="datetime-local" {...form.register("availableFrom")} />
      </Field>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        Add module
      </Button>
    </form>
  );
}
