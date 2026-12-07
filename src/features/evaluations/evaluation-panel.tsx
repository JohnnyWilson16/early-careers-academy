"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/forms/field";

interface Values {
  decision: "ACCEPTED" | "REVISION_REQUESTED" | "";
  score: string;
  feedback: string;
}

/** Evaluation form. The server re-checks reviewer scope, state and score range. */
export function EvaluationPanel({ submissionId, maxMarks, status, nextHref }: { submissionId: string; maxMarks: number; status: string; nextHref?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const form = useForm<Values>({ defaultValues: { decision: "", score: "", feedback: "" } });
  const decision = useWatch({ control: form.control, name: "decision" });

  async function onSubmit(v: Values) {
    setError(null);
    if (!v.decision) return setError("Select a decision: accept, or request a revision.");
    const score = v.score === "" ? null : Number(v.score);
    if (v.decision === "ACCEPTED" && score === null) return setError("Enter a score to accept the submission.");
    if (score !== null && (!Number.isInteger(score) || score < 0 || score > maxMarks)) return setError(`Score must be a whole number from 0 to ${maxMarks}.`);
    if (v.feedback.trim().length < 3) return setError("Write feedback for the intern.");
    try {
      await api(`/api/v1/submissions/${submissionId}/evaluation`, { method: "PATCH", body: { decision: v.decision, score, feedback: v.feedback } });
      toast.success(v.decision === "ACCEPTED" ? "Submission accepted. The intern was notified." : "Revision requested. The intern was notified.");
      if (nextHref) router.push(nextHref);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function startReview() {
    setStarting(true);
    try {
      await api(`/api/v1/submissions/${submissionId}/review`, { method: "POST" });
      toast.success("Marked as under review");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setStarting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Evaluate</CardTitle>
      </CardHeader>
      <CardContent>
        {status === "SUBMITTED" && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm">
            <span>Let the intern know you started reviewing.</span>
            <Button size="sm" variant="outline" disabled={starting} onClick={startReview}>
              Start review
            </Button>
          </div>
        )}
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Decision</legend>
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input type="radio" value="ACCEPTED" {...form.register("decision")} /> Accept
            </label>
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input type="radio" value="REVISION_REQUESTED" {...form.register("decision")} /> Request revision
            </label>
          </fieldset>
          <Field label={`Score (0–${maxMarks})${decision === "REVISION_REQUESTED" ? " – optional" : ""}`} htmlFor="score">
            <Input id="score" type="number" min={0} max={maxMarks} step={1} {...form.register("score")} />
          </Field>
          <Field label="Feedback" htmlFor="feedback" hint="The intern reads this on the assignment page.">
            <Textarea id="feedback" rows={8} {...form.register("feedback")} />
          </Field>
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
            {form.formState.isSubmitting ? "Saving…" : "Save evaluation"}
          </Button>
          {nextHref && <p className="text-center text-xs text-muted-foreground">Then the next waiting submission opens.</p>}
        </form>
      </CardContent>
    </Card>
  );
}
