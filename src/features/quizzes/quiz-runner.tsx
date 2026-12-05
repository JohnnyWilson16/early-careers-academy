"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Clock } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

interface Question {
  id: string;
  prompt: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE";
  marks: number;
  options: { id: string; label: string }[];
}

export interface RunnerAttempt {
  id: string;
  quiz: { title: string };
  expiresAt: string;
  serverNow: string;
  questions: Question[];
  answers: Record<string, string[]>;
}

function formatRemaining(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Quiz-taking UI. The server is the authority for time and scoring: the timer uses the server
 * clock offset, answers are saved to the server on each change, and a refresh restores state.
 */
export function QuizRunner({ attempt }: { attempt: RunnerAttempt }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>(attempt.answers);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [offset] = useState(() => new Date(attempt.serverNow).getTime() - Date.now());
  const deadline = new Date(attempt.expiresAt).getTime();
  const [remaining, setRemaining] = useState(() => deadline - (Date.now() + offset));
  const submittedRef = useRef(false);

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        await api(`/api/v1/quiz-attempts/${attempt.id}/submit`, { method: "POST" });
        toast.success(auto ? "Time is up. Your answers were submitted." : "Quiz submitted");
        router.refresh();
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        toast.error(errorMessage(err));
      }
    },
    [attempt.id, router],
  );

  useEffect(() => {
    const t = setInterval(() => {
      const left = deadline - (Date.now() + offset);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(t);
        void submit(true);
      }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, offset, submit]);

  async function save(questionId: string, selected: string[]) {
    setAnswers((a) => ({ ...a, [questionId]: selected }));
    setSaving("saving");
    try {
      await api(`/api/v1/quiz-attempts/${attempt.id}/answers`, { method: "PATCH", body: { answers: [{ questionId, selectedOptionIds: selected }] } });
      setSaving("saved");
    } catch (err) {
      setSaving("error");
      toast.error(errorMessage(err));
      router.refresh();
    }
  }

  const q = attempt.questions[index]!;
  const selected = answers[q.id] ?? [];
  const answeredCount = attempt.questions.filter((x) => (answers[x.id] ?? []).length > 0).length;
  const lowTime = remaining < 60_000;

  return (
    <div className="space-y-4">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="text-sm">
          <span className="font-medium">{attempt.quiz.title}</span>
          <span className="ml-2 text-muted-foreground">
            {answeredCount}/{attempt.questions.length} answered
          </span>
          <span className="ml-2 text-xs text-muted-foreground" aria-live="polite">
            {saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : saving === "error" ? "Not saved" : ""}
          </span>
        </div>
        <div className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-sm tabular-nums", lowTime ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-muted")} role="timer" aria-label="Time remaining">
          <Clock className="size-4" aria-hidden /> {formatRemaining(remaining)}
        </div>
      </div>

      <nav aria-label="Questions" className="flex flex-wrap gap-1.5">
        {attempt.questions.map((x, i) => {
          const done = (answers[x.id] ?? []).length > 0;
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-current={i === index ? "step" : undefined}
              aria-label={`Question ${i + 1}${done ? ", answered" : ""}`}
              className={cn(
                "size-8 rounded-md border text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                i === index ? "border-primary bg-primary text-primary-foreground" : done ? "border-primary/40 bg-primary/10 text-primary" : "border-border",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </nav>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <fieldset>
            <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Question {index + 1} of {attempt.questions.length} · {q.marks} {q.marks === 1 ? "mark" : "marks"} · {q.type === "SINGLE_CHOICE" ? "choose one" : "choose all that apply"}
            </legend>
            <p className="mb-4 whitespace-pre-wrap text-base">{q.prompt}</p>
            <div className="space-y-2">
              {q.options.map((o) => {
                const checked = selected.includes(o.id);
                const inputType = q.type === "SINGLE_CHOICE" ? "radio" : "checkbox";
                return (
                  <label key={o.id} className={cn("flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 text-sm transition-colors", checked ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40")}>
                    <input
                      type={inputType}
                      name={`q-${q.id}`}
                      className="mt-0.5 size-4 accent-[var(--primary)]"
                      checked={checked}
                      disabled={submitting}
                      onChange={(e) => {
                        const next = q.type === "SINGLE_CHOICE" ? [o.id] : e.target.checked ? [...selected, o.id] : selected.filter((id) => id !== o.id);
                        void save(q.id, next);
                      }}
                    />
                    <span>{o.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button variant="outline" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
            Previous
          </Button>
          <Button variant="outline" disabled={index === attempt.questions.length - 1} onClick={() => setIndex((i) => i + 1)}>
            Next
          </Button>
        </div>
        <Button
          disabled={submitting}
          onClick={() => {
            const unanswered = attempt.questions.length - answeredCount;
            if (window.confirm(unanswered ? `${unanswered} question(s) have no answer. Submit anyway?` : "Submit your answers? You cannot change them afterwards.")) void submit();
          }}
        >
          {submitting ? "Submitting…" : "Submit quiz"}
        </Button>
      </div>
    </div>
  );
}
