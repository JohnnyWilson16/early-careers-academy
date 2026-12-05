import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">The page does not exist, or you do not have access to it.</p>
      <Button className="mt-6" asChild>
        <Link href="/">Go to my dashboard</Link>
      </Button>
    </div>
  );
}
