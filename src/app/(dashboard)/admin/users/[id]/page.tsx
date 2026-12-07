import Link from "next/link";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getUser } from "@/server/services/user-service";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ActionButton } from "@/components/shared/action-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ResendInvitationButton, RoleEditor } from "@/features/users/user-admin-actions";

export const metadata = { title: "User details" };

export default async function UserDetailPage({ params }: PageProps<"/admin/users/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  const user = await loadOr404(() => getUser(actor, id));
  const self = user.id === actor.userId;
  return (
    <>
      <PageHeader
        title={user.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {user.email} <StatusBadge status={user.status} />
          </span>
        }
        back={{ href: "/admin/users", label: "Users" }}
        actions={
          user.roles.includes("INTERN") ? (
            <Button variant="outline" asChild>
              <Link href={`/admin/interns/${user.id}`}>View progress</Link>
            </Button>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle as="h2">Roles</CardTitle>
          </CardHeader>
          <CardContent>
            <RoleEditor userId={user.id} roles={user.roles} />
            {self && <p className="mt-2 text-xs text-muted-foreground">You cannot remove your own administrator role.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle as="h2">Account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="grid grid-cols-2 gap-y-1">
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDate(user.createdAt)}</dd>
              <dt className="text-muted-foreground">Last sign-in</dt>
              <dd>{formatDateTime(user.lastLoginAt)}</dd>
              {user.invitation && !user.invitation.acceptedAt && (
                <>
                  <dt className="text-muted-foreground">Invitation expires</dt>
                  <dd>{formatDateTime(user.invitation.expiresAt)}</dd>
                </>
              )}
            </dl>
            {user.status === "INVITED" && <ResendInvitationButton userId={user.id} />}
            {!self && user.status === "ACTIVE" && (
              <ActionButton
                variant="destructive"
                size="sm"
                path={`/api/v1/users/${user.id}/status`}
                method="PATCH"
                body={{ status: "DEACTIVATED" }}
                confirm={`Deactivate ${user.name}? All of their sessions end now.`}
                success="User deactivated"
              >
                Deactivate account
              </ActionButton>
            )}
            {!self && user.status === "DEACTIVATED" && (
              <ActionButton size="sm" path={`/api/v1/users/${user.id}/status`} method="PATCH" body={{ status: "ACTIVE" }} success="User reactivated">
                Reactivate account
              </ActionButton>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle as="h2">Cohorts</CardTitle>
          </CardHeader>
          <CardContent>
            {user.cohorts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not in any cohort.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {user.cohorts.map((c) => (
                  <li key={`${c.id}-${c.role}`} className="flex items-center justify-between gap-2">
                    <Link href={`/admin/cohorts/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                    <span className="text-xs text-muted-foreground">{c.role.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
