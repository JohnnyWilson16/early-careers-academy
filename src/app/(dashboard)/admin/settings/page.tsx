import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getOrganization } from "@/server/services/settings-service";
import { env } from "@/lib/config/env";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { OrgSettingsForm } from "@/features/settings/org-settings-form";

export const metadata = { title: "Settings" };

export default async function Page() {
  const actor = await requirePageActor("ADMIN");
  const org = await getOrganization(actor);
  const config = env();
  return (
    <>
      <PageHeader title="Settings" />
      <Section title="Organization">
        <OrgSettingsForm name={org.name} />
      </Section>
      <Section title="Platform limits" description="Your system administrator sets these limits when the portal is installed.">
        <dl className="grid max-w-md grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Max upload size</dt>
          <dd>{config.MAX_UPLOAD_MB} MB</dd>
          <dt className="text-muted-foreground">Signed URL lifetime</dt>
          <dd>{config.SIGNED_URL_TTL_SECONDS} seconds</dd>
          <dt className="text-muted-foreground">Session lifetime</dt>
          <dd>{config.SESSION_MAX_AGE_HOURS} hours</dd>
          <dt className="text-muted-foreground">Invitation lifetime</dt>
          <dd>{config.INVITATION_TTL_HOURS} hours</dd>
        </dl>
      </Section>
      <Section title="Audit log" description="Sensitive administrative and assessment actions.">
        <Button variant="outline" asChild>
          <Link href="/admin/audit-logs">Open audit log</Link>
        </Button>
      </Section>
    </>
  );
}
