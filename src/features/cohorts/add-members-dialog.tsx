"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function AddMembersDialog({
  cohortId,
  role,
  candidates,
}: {
  cohortId: string;
  role: "INTERN" | "TRAINER" | "MENTOR";
  candidates: { id: string; name: string; email: string; status: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const label = { INTERN: "interns", TRAINER: "trainers", MENTOR: "mentors" }[role];
  const filtered = useMemo(
    () => candidates.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(query.toLowerCase())),
    [candidates, query],
  );
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o || setSelected([]))}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Add {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {label}</DialogTitle>
          <DialogDescription>Only users with the {role.toLowerCase()} role who are not in this cohort are listed.</DialogDescription>
        </DialogHeader>
        <Input placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${label}`} />
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-2">
          {filtered.length === 0 && <p className="p-2 text-sm text-muted-foreground">No matching {label}. Invite them first.</p>}
          {filtered.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded px-1 py-1.5 hover:bg-muted">
              <Checkbox
                id={`m-${c.id}`}
                checked={selected.includes(c.id)}
                onCheckedChange={(v) => setSelected((s) => (v ? [...s, c.id] : s.filter((x) => x !== c.id)))}
              />
              <Label htmlFor={`m-${c.id}`} className="flex-1 cursor-pointer font-normal">
                {c.name} <span className="text-xs text-muted-foreground">{c.email}{c.status === "INVITED" ? " · invited" : ""}</span>
              </Label>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button
            disabled={selected.length === 0 || pending}
            onClick={() =>
              start(async () => {
                try {
                  const res = await api<{ added: number }>(`/api/v1/cohorts/${cohortId}/members`, { method: "POST", body: { userIds: selected, role } });
                  toast.success(`${res.added} ${label} added`);
                  setOpen(false);
                  setSelected([]);
                  router.refresh();
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              })
            }
          >
            Add {selected.length || ""} selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
