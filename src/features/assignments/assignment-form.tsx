"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { fromLocalInput, toLocalInput } from "@/lib/utils/datetime-local";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/field";

interface Values {
  title: string;
  description: string;
  instructions: string;
  dueAt: string;
  maxMarks: number;
  allowText: boolean;
  allowUrl: boolean;
  allowFile: boolean;
  allowLateSubmissions: boolean;
  cohortId: string;
  evaluatorId: string;
}

export interface CohortOption {
  id: string;
  name: string;
  evaluators: { id: string; name: string; role: string }[];
}

export interface AssignmentInitial {
  id: string;
  title: string;
  description: string | null;
  instructions: string;
  dueAt: Date | string;
  maxMarks: number;
  allowText: boolean;
  allowUrl: boolean;
  allowFile: boolean;
  allowLateSubmissions: boolean;
  cohortId: string;
  evaluatorId: string | null;
}

export function AssignmentForm({ basePath, moduleId, cohorts, assignment, marksLocked }: { basePath: string; moduleId?: string; cohorts: CohortOption[]; assignment?: AssignmentInitial; marksLocked?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const form = useForm<Values>({
    defaultValues: assignment
      ? { ...assignment, description: assignment.description ?? "", dueAt: toLocalInput(assignment.dueAt), evaluatorId: assignment.evaluatorId ?? "" }
      : { title: "", description: "", instructions: "", dueAt: "", maxMarks: 10, allowText: true, allowUrl: true, allowFile: false, allowLateSubmissions: false, cohortId: cohorts[0]?.id ?? "", evaluatorId: "" },
  });
  const cohortId = useWatch({ control: form.control, name: "cohortId" });
  const evaluators = cohorts.find((c) => c.id === cohortId)?.evaluators ?? [];

  async function onSubmit(v: Values) {
    setError(null);
    const dueAt = fromLocalInput(v.dueAt);
    if (!dueAt) return setError("Set a submission deadline.");
    const body = {
      title: v.title,
      description: v.description,
      instructions: v.instructions,
      dueAt,
      maxMarks: Number(v.maxMarks),
      allowText: v.allowText,
      allowUrl: v.allowUrl,
      allowFile: v.allowFile,
      allowLateSubmissions: v.allowLateSubmissions,
      evaluatorId: v.evaluatorId || null,
    };
    try {
      if (assignment) {
        await api(`/api/v1/assignments/${assignment.id}`, { method: "PATCH", body: marksLocked ? { ...body, maxMarks: undefined } : body });
        toast.success("Assignment saved");
        router.refresh();
      } else {
        const row = await api<{ id: string }>("/api/v1/assignments", { method: "POST", body: { ...body, moduleId, cohortId: v.cohortId } });
        toast.success("Assignment created as a draft");
        setCreated(true); // stays disabled while the next page loads, so a second click cannot create a copy
        router.push(`${basePath}/assignments/${row.id}`);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  if (!assignment && cohorts.length === 0) {
    return <Alert variant="warning">This program is not assigned to a cohort you train. An administrator must assign it first.</Alert>;
  }
  const r = form.register;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Card>
        <CardContent className="grid gap-4 pt-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Title" htmlFor="title">
              <Input id="title" {...r("title")} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Short description" htmlFor="description">
              <Input id="description" {...r("description")} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Instructions" htmlFor="instructions">
              <Textarea id="instructions" rows={8} {...r("instructions")} />
            </Field>
          </div>
          <Field label="Cohort" htmlFor="cohortId" hint={assignment ? "The cohort cannot change after creation." : undefined}>
            <NativeSelect id="cohortId" disabled={!!assignment} {...r("cohortId")}>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Evaluator" htmlFor="evaluatorId" hint="Select one mentor, or let any mentor of the cohort review.">
            <NativeSelect id="evaluatorId" {...r("evaluatorId")}>
              <option value="">Any cohort mentor</option>
              {evaluators.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.role.toLowerCase()})
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Deadline" htmlFor="dueAt" hint="In your local time. The portal shows times in India time (IST).">
            <Input id="dueAt" type="datetime-local" {...r("dueAt")} />
          </Field>
          <Field label="Maximum marks" htmlFor="maxMarks" hint={marksLocked ? "Locked: evaluations exist." : undefined}>
            <Input id="maxMarks" type="number" min={1} max={1000} disabled={marksLocked} {...r("maxMarks")} />
          </Field>
          <fieldset className="space-y-2 md:col-span-2">
            <legend className="mb-1 text-sm font-medium">Submission formats</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("allowText")} /> Text response
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("allowUrl")} /> External URL
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("allowFile")} /> File upload
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("allowLateSubmissions")} /> Accept late submissions (they are marked late)
            </label>
          </fieldset>
          {error && (
            <Alert variant="destructive" className="md:col-span-2">
              {error}
            </Alert>
          )}
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" disabled={form.formState.isSubmitting || created}>
              {form.formState.isSubmitting || created ? "Saving…" : assignment ? "Save assignment" : "Create assignment"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
