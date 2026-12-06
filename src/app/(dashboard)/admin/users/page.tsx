import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listUsers } from "@/server/services/user-service";
import { listCohorts } from "@/server/services/cohort-service";
import { userListQuerySchema } from "@/lib/validation/schemas";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDate } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Pager } from "@/components/shared/pager";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { InviteUserDialog } from "@/features/users/invite-user-dialog";

export const metadata = { title: "Users" };

const TITLES: Record<string, string> = { INTERN: "Interns", TRAINER: "Trainers", MENTOR: "Mentors", ADMIN: "Administrators" };
const TABS = [["", "Everyone"], ...Object.entries(TITLES)] as const;

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const parsed = userListQuerySchema.safeParse(sp);
  const query = parsed.success ? parsed.data : userListQuerySchema.parse({});
  const [users, cohorts] = await Promise.all([
    listUsers(actor, query, pageParams(sp)),
    listCohorts(actor, { limit: 100 }),
  ]);
    return (
    <>
      <PageHeader title="People" description="Accounts exist only through invitations." actions={<InviteUserDialog cohorts={cohorts.items} defaultRole={query.role ?? "INTERN"} />} />
      <nav aria-label="Role" className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map(([role, label]) => {
          const active = (query.role ?? "") === role;
          return (
            <Link
              key={role}
              href={role ? `/admin/users?role=${role}` : "/admin/users"}
              aria-current={active ? "page" : undefined}
              className={`-mb-px flex min-h-10 items-center whitespace-nowrap border-b-2 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        {query.role && <input type="hidden" name="role" value={query.role} />}
        <Input name="q" placeholder="Search name or email" defaultValue={query.q ?? ""} className="max-w-xs" aria-label="Search users" />
        <NativeSelect name="status" defaultValue={query.status ?? ""} className="w-40" aria-label="Filter by status">
          <option value="">Any status</option>
          <option value="ACTIVE">Active</option>
          <option value="INVITED">Invited</option>
          <option value="DEACTIVATED">Deactivated</option>
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      {users.items.length === 0 ? (
        <EmptyState title="No users match" description="Change the filters or invite a new user." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead>Cohorts</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.items.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                    {u.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                </TableCell>
                <TableCell className="text-sm">{u.roles.map((r) => r.charAt(0) + r.slice(1).toLowerCase()).join(", ")}</TableCell>
                <TableCell className="text-sm">{u.cohorts.length ? [...new Set(u.cohorts.map((c) => c.name))].join(", ") : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell>
                  <StatusBadge status={u.status} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(u.lastLoginAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={users.nextCursor} searchParams={sp} basePath="/admin/users" />
    </>
  );
}
