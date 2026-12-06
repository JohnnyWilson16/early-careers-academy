"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Starting spends an attempt and starts a server timer, so the intern confirms the terms first. */
export function StartQuizButton({ quizId, label, timeLimitMinutes, attemptsRemaining }: { quizId: string; label: string; timeLimitMinutes: number; attemptsRemaining: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg">{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ready to start?</DialogTitle>
          <DialogDescription>
            You get {timeLimitMinutes} minutes. The timer starts now and does not pause. {attemptsRemaining === 1 ? "This is your last attempt." : `This uses 1 of your ${attemptsRemaining} attempts left.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Not now</Button>
          </DialogClose>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  const attempt = await api<{ id: string }>(`/api/v1/quizzes/${quizId}/attempts`, { method: "POST" });
                  router.push(`/intern/attempts/${attempt.id}/take`);
                } catch (err) {
                  toast.error(errorMessage(err));
                  router.refresh();
                }
              })
            }
          >
            {pending ? "Starting…" : "Start the timer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
