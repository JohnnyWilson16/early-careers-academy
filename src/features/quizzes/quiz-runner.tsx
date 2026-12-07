"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
  quiz: { id: string; title: string };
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

/** Spoken once when the time left drops below each mark. */
function timeNotice(ms: number) {
  if (ms < 60_000) return "Less than 1 minute left.";
  if (ms < 300_000) return "Less than 5 minutes left.";
  return "";
}

/** The clock owns its own state, so a tick re-renders this small component and not the question screen. */
function Countdown({ deadline, offset, onExpire }: { deadline: number; offset: number; onExpire: () => void }) {
  const [remaining, setRemaining] = useState(() => deadline - (Date.now() + offset));
  useEffect(() => {
    const t = setInterval(() => {
      const left = deadline - (Date.now() + offset);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(t);
        onExpire();
      }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, offset, onExpire]);
  const lowTime = remaining < 60_000;
  return (
    <div className="shrink-0 text-right">
      <div role="timer" aria-label="Time remaining" className={cn("text-2xl font-semibold tabular-nums", lowTime && "text-clock")}>
        {formatRemaining(remaining)}
      </div>
      <p className={cn("text-xs", lowTime ? "font-medium text-clock" : "text-muted-foreground")}>{lowTime ? "Less than 1 minute" : "Time left"}</p>
      <p className="sr-only" aria-live="assertive">
        {timeNotice(remaining)}
      </p>
    </div>
  );
}

/**
 * Quiz-taking screen. The server is the authority for time and scoring: the timer uses the server
 * clock offset, answers are saved to the server on each change, and a refresh restores state.
 */
export function QuizRunner({ attempt }: { attempt: RunnerAttempt }) {
  const router = useRouter();
  const total = attempt.questions.length;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>(attempt.answers);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [offset] = useState(() => new Date(attempt.serverNow).getTime() - Date.now());
  const deadline = new Date(attempt.expiresAt).getTime();
  const [timeUp, setTimeUp] = useState(false);
  const submittedRef = useRef(false);
  const questionRef = useRef<HTMLFieldSetElement>(null);
  const moved = useRef(false);

  // Move focus to the question when it changes, so keyboard and screen-reader users land on the new one.
  useEffect(() => {
    if (moved.current) questionRef.current?.focus();
  }, [index]);
  function go(next: number) {
    moved.current = true;
    setIndex(next);
  }

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        await api(`/api/v1/quiz-attempts/${attempt.id}/submit`, { method: "POST" });
        toast.success(auto ? "Time is up. Your answers were submitted." : "Quiz submitted");
        router.replace(`/intern/attempts/${attempt.id}`);
        router.refresh();
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        toast.error(errorMessage(err));
      }
    },
    [attempt.id, router],
  );

  const onExpire = useCallback(() => {
    setTimeUp(true);
    void submit(true);
  }, [submit]);

  async function save(questionId: string, selected: string[]) {
    const previous = answers[questionId] ?? [];
    setAnswers((a) => ({ ...a, [questionId]: selected }));
    setSaving("saving");
    try {
      await api(`/api/v1/quiz-attempts/${attempt.id}/answers`, { method: "PATCH", body: { answers: [{ questionId, selectedOptionIds: selected }] } });
      setSaving("saved");
    } catch (err) {
      // Show what the server holds. An answer that looks selected but was not saved would score 0.
      setAnswers((a) => ({ ...a, [questionId]: previous }));
      setSaving("error");
      toast.error(errorMessage(err));
      router.refresh();
    }
  }

  const q = attempt.questions[index];
  if (!q) {
    return (
      <main id="main" className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-lg font-semibold">{attempt.quiz.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">This quiz has no questions. Tell your trainer.</p>
        <Link href={`/intern/quizzes/${attempt.quiz.id}`} className="link mt-4 inline-block text-sm">
          Back to the quiz
        </Link>
      </main>
    );
  }
  const selected = answers[q.id] ?? [];
  const isAnswered = (x: Question) => (answers[x.id] ?? []).length > 0;
  const unanswered = attempt.questions.map((x, i) => (isAnswered(x) ? 0 : i + 1)).filter(Boolean);
  const last = index === total - 1;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold">{attempt.quiz.title}</h1>
            <p className="text-sm text-muted-foreground">
              {total - unanswered.length} of {total} answered
              <span className="ml-2" aria-live="polite">
                {saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : saving === "error" ? "Not saved" : ""}
              </span>
            </p>
          </div>
          <Countdown deadline={deadline} offset={offset} onExpire={onExpire} />
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {timeUp && !submitting && (
          <Alert variant="warning" className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <span>Time is up, and your answers were not submitted. Check your connection, then submit.</span>
            <Button size="sm" onClick={() => void submit(true)}>
              Submit now
            </Button>
          </Alert>
        )}
        <nav aria-label="Questions" className="mb-6 flex flex-wrap gap-2">
          {attempt.questions.map((x, i) => {
            const done = isAnswered(x);
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => go(i)}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Question ${i + 1}, ${done ? "answered" : "not answered"}`}
                className={cn(
                  "size-11 rounded-md border text-sm font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  i === index ? "border-primary bg-primary text-primary-foreground" : done ? "border-primary/40 bg-primary/10 text-primary" : "border-input hover:bg-muted",
                )}
              >
                {i + 1}
              </button>
            );
          })}
        </nav>

        <fieldset ref={questionRef} tabIndex={-1} aria-describedby="question-prompt" className="focus-visible:outline-none">
          <legend className="text-sm text-muted-foreground">
            Question {index + 1} of {total}. {q.marks} {q.marks === 1 ? "mark" : "marks"}. {q.type === "SINGLE_CHOICE" ? "Choose one." : "Choose all that apply."}
          </legend>
          <p id="question-prompt" className="mb-5 mt-2 max-w-prose whitespace-pre-wrap text-lg font-medium">
            {q.prompt}
          </p>
          <div className="space-y-2">
            {q.options.map((o) => {
              const checked = selected.includes(o.id);
              return (
                <label
                  key={o.id}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-sheet border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    checked ? "border-primary bg-primary/5" : "border-input hover:bg-muted/50",
                  )}
                >
                  <input
                    type={q.type === "SINGLE_CHOICE" ? "radio" : "checkbox"}
                    name={`q-${q.id}`}
                    className="size-4 shrink-0 focus-visible:outline-none"
                    checked={checked}
                    disabled={submitting || timeUp}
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

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="lg" disabled={index === 0} onClick={() => go(index - 1)}>
            Previous
          </Button>
          <div className="flex flex-wrap gap-3">
            <Button variant={last ? "default" : "ghost"} size="lg" disabled={submitting} onClick={() => setConfirming(true)}>
              {submitting ? "Submitting…" : "Submit quiz"}
            </Button>
            {!last && (
              <Button size="lg" onClick={() => go(index + 1)}>
                Next
              </Button>
            )}
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-3xl px-4 pb-6 text-sm text-muted-foreground sm:px-6">
        <Link href={`/intern/quizzes/${attempt.quiz.id}`} className="link">
          Leave the quiz
        </Link>
        . Your answers stay saved and the timer keeps running.
      </footer>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit your answers?</DialogTitle>
            <DialogDescription>
              {unanswered.length === 0
                ? "You answered every question. You cannot change your answers after you submit."
                : `${unanswered.length === 1 ? "Question" : "Questions"} ${unanswered.join(", ")} ${unanswered.length === 1 ? "has" : "have"} no answer and will score 0. You cannot change your answers after you submit.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Keep working</Button>
            </DialogClose>
            <Button
              disabled={submitting}
              onClick={() => {
                setConfirming(false);
                void submit();
              }}
            >
              Submit answers
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
