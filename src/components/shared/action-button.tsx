"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";
import { Button, type ButtonProps } from "@/components/ui/button";

/**
 * Button that calls one API endpoint, shows the real outcome, and refreshes server data.
 * Optional `confirm` text shows a native confirmation for destructive actions.
 */
export function ActionButton({
  path,
  method = "POST",
  body,
  success,
  confirm,
  redirectTo,
  children,
  ...props
}: Omit<ButtonProps, "onClick"> & {
  path: string;
  method?: "POST" | "PATCH" | "DELETE";
  body?: unknown;
  success: string;
  confirm?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          try {
            await api(path, { method, body });
            toast.success(success);
            if (redirectTo) router.push(redirectTo);
            router.refresh();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        });
      }}
    >
      {children}
    </Button>
  );
}
