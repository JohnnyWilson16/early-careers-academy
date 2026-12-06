import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getMe } from "@/server/services/user-service";
import { PageHeader, Section } from "@/components/shared/page-header";
import { ProfileForm } from "@/features/settings/profile-form";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const actor = await requirePageActor();
  const me = await getMe(actor);
  return (
    <>
      <PageHeader title="Profile" description={`${me.email}. Role: ${me.roles.map((r) => r.charAt(0) + r.slice(1).toLowerCase()).join(", ")}.`} />
      <Section title="Details">
        <ProfileForm defaults={me} />
      </Section>
      <Section title="Password">
        <p className="text-sm text-muted-foreground">
          To change your password, sign out and use{" "}
          <Link href="/forgot-password" className="link">
            Forgot password
          </Link>
          . A reset link goes to your work email.
        </p>
      </Section>
    </>
  );
}
