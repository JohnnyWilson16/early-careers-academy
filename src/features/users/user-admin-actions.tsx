"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

const ROLES = [
  { key: "ADMIN", label: "Administrator" },
  { key: "TRAINER", label: "Trainer" },
  { key: "MENTOR", label: "Mentor" },
  { key: "INTERN", label: "Intern" },
] as const;

export function RoleEditor({ userId, roles, disabled }: { userId: string; roles: string[]; disabled?: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(roles);
  const [pending, start] = useTransition();
  const changed = selected.slice().sort().join() !== roles.slice().sort().join();
  return (
    <div className="space-y-3">
      <fieldset className="grid grid-cols-2 gap-2" disabled={disabled || pending}>
        <legend className="sr-only">Roles</legend>
        {ROLES.map((r) => (
          <div key={r.key} className="flex items-center gap-2">
            <Checkbox
              id={`role-${r.key}`}
              checked={selected.includes(r.key)}
              onCheckedChange={(v) => setSelected((s) => (v ? [...s, r.key] : s.filter((x) => x !== r.key)))}
            />
            <Label htmlFor={`role-${r.key}`}>{r.label}</Label>
          </div>
        ))}
      </fieldset>
      <Button
        size="sm"
        disabled={!changed || selected.length === 0 || pending || disabled}
        onClick={() =>
          start(async () => {
            try {
              await api(`/api/v1/users/${userId}`, { method: "PATCH", body: { roles: selected } });
              toast.success("Roles updated");
              router.refresh();
            } catch (err) {
              toast.error(errorMessage(err));
            }
          })
        }
      >
        Save roles
      </Button>
    </div>
  );
}

export function ResendInvitationButton({ userId }: { userId: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              const res = await api<{ invitationUrl: string }>(`/api/v1/users/${userId}/invitation`, { method: "POST" });
              setLink(res.invitationUrl);
              toast.success("A new invitation link was created. The old link no longer works.");
            } catch (err) {
              toast.error(errorMessage(err));
            }
          })
        }
      >
        Send new invitation link
      </Button>
      {link && <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="New invitation link" />}
    </div>
  );
}
