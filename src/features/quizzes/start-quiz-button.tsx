"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

export function StartQuizButton({ quizId, label }: { quizId: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const attempt = await api<{ id: string }>(`/api/v1/quizzes/${quizId}/attempts`, { method: "POST" });
            router.push(`/intern/attempts/${attempt.id}`);
          } catch (err) {
            toast.error(errorMessage(err));
            router.refresh();
          }
        })
      }
    >
      {pending ? "Starting…" : label}
    </Button>
  );
}
