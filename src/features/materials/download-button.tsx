"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Asks the server for a short-lived signed URL (after its permission check), then opens it. */
export function DownloadButton({ path, label = "Download", ...props }: { path: string; label?: string } & Omit<ButtonProps, "onClick">) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      {...props}
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const { url } = await api<{ url: string }>(path);
            window.location.assign(url);
          } catch (err) {
            toast.error(errorMessage(err));
          }
        })
      }
    >
      <Download /> {label}
    </Button>
  );
}
