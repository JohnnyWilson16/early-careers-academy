import Link from "next/link";
import { ResetPasswordForm } from "@/features/auth/password-forms";
import { Alert } from "@/components/ui/alert";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : null;
  if (!token) {
    return (
      <div className="space-y-4">
        <Alert variant="warning">This reset link is not valid.</Alert>
        <Link href="/forgot-password" className="text-sm text-primary hover:underline">
          Request a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
