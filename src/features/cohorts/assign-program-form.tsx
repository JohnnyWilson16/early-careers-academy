"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

export function AssignProgramForm({ cohortId, programs }: { cohortId: string; programs: { id: string; title: string; status: string }[] }) {
  const router = useRouter();
  const [programId, setProgramId] = useState("");
  const [pending, start] = useTransition();
  if (programs.length === 0) return <p className="text-sm text-muted-foreground">Every program is already assigned, or no program exists yet.</p>;
  return (
    <div className="flex gap-2">
      <NativeSelect value={programId} onChange={(e) => setProgramId(e.target.value)} aria-label="Program to assign" className="max-w-sm">
        <option value="">Select a program</option>
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title} ({p.status.toLowerCase()})
          </option>
        ))}
      </NativeSelect>
      <Button
        variant="outline"
        disabled={!programId || pending}
        onClick={() =>
          start(async () => {
            try {
              await api(`/api/v1/cohorts/${cohortId}/programs`, { method: "POST", body: { programId } });
              toast.success("Program assigned");
              setProgramId("");
              router.refresh();
            } catch (err) {
              toast.error(errorMessage(err));
            }
          })
        }
      >
        Assign
      </Button>
    </div>
  );
}
