import Link from "next/link";
import { findPendingInvitation } from "@/server/services/invitation-service";
import { AcceptInvitationForm } from "@/features/auth/accept-invitation-form";
import { Alert } from "@/components/ui/alert";

export const metadata = { title: "Accept invitation" };

export default async function InvitationPage({ params }: PageProps<"/invitation/[token]">) {
  const { token } = await params;
  const found = token.length >= 20 && token.length <= 200 ? await findPendingInvitation(token) : null;
  if (!found || found.state !== "pending") {
    const message =
      found?.state === "accepted"
        ? "This invitation was already used. Sign in with your password."
        : found?.state === "expired"
          ? "This invitation has expired. Ask your administrator to send a new one."
          : "This invitation link is not valid.";
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Invitation</h1>
        <Alert variant="warning">{message}</Alert>
        <Link href="/login" className="text-sm text-primary hover:underline">
          Go to sign in
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Welcome, {found.user.name}</h1>
        <p className="text-sm text-muted-foreground">
          {found.invitation.organization.name} invited you as <strong>{found.invitation.role.toLowerCase()}</strong>. Set a password for{" "}
          {found.user.email}.
        </p>
      </div>
      <AcceptInvitationForm token={token} email={found.user.email} />
    </div>
  );
}
