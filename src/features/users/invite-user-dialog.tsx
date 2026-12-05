"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { inviteUserSchema } from "@/lib/validation/schemas";
import { api, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/forms/field";

type Values = z.input<typeof inviteUserSchema>;

export function InviteUserDialog({ cohorts, defaultRole = "INTERN" }: { cohorts: { id: string; name: string }[]; defaultRole?: Values["role"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(inviteUserSchema), defaultValues: { name: "", email: "", role: defaultRole, cohortId: "" } });
  const role = useWatch({ control: form.control, name: "role" });

  async function onSubmit(values: Values) {
    try {
      const res = await api<{ invitationUrl: string }>("/api/v1/users/invitations", {
        method: "POST",
        body: { ...values, cohortId: values.cohortId || null },
      });
      setLink(res.invitationUrl);
      toast.success(`Invitation created for ${values.email}`);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setLink(null);
          form.reset({ name: "", email: "", role: defaultRole, cohortId: "" });
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Invite user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a user</DialogTitle>
          <DialogDescription>The person gets a link to set a password. Accounts exist only through invitations.</DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="space-y-3">
            <Alert>
              Invitation created. The email adapter sent the link. You can also copy it and share it in person:
            </Alert>
            <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" />
            <DialogFooter>
              <Button variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"))}>
                Copy link
              </Button>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Field label="Full name" htmlFor="name" error={form.formState.errors.name?.message}>
              <Input id="name" {...form.register("name")} />
            </Field>
            <Field label="Work email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" {...form.register("email")} />
            </Field>
            <Field label="Role" htmlFor="role" error={form.formState.errors.role?.message}>
              <NativeSelect id="role" {...form.register("role")}>
                <option value="INTERN">Intern</option>
                <option value="TRAINER">Trainer</option>
                <option value="MENTOR">Mentor</option>
                <option value="ADMIN">Administrator</option>
              </NativeSelect>
            </Field>
            {role !== "ADMIN" && (
              <Field label="Cohort (optional)" htmlFor="cohortId" error={form.formState.errors.cohortId?.message}>
                <NativeSelect id="cohortId" {...form.register("cohortId")}>
                  <option value="">No cohort yet</option>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Sending…" : "Send invitation"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
