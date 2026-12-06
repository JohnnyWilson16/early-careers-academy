import Image from "next/image";
import { cn } from "@/lib/utils/cn";

/** Merro wordmark. The light variant shows on the dark theme. */
export function Logo({ className }: { className?: string }) {
  return (
    <>
      <Image src="/merro-logo.png" alt="Merro" width={695} height={91} priority className={cn("w-auto dark:hidden", className)} />
      <Image src="/merro-logo-light.png" alt="Merro" width={695} height={91} priority className={cn("hidden w-auto dark:block", className)} />
    </>
  );
}
