import { Slot } from "radix-ui";
import { Label } from "@/components/ui/label";

export function FieldError({ message, id }: { message?: string; id?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

/**
 * Label + control + hint + error, with consistent spacing.
 * `children` must be the one control with `id={htmlFor}`: it receives `aria-invalid` and
 * `aria-describedby`, so assistive technology reads the hint or the error with the field.
 */
export function Field({ label, htmlFor, error, hint, children }: { label: string; htmlFor: string; error?: string; hint?: string; children: React.ReactNode }) {
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      <Slot.Root aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : hint ? hintId : undefined}>
        {children}
      </Slot.Root>
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
}
