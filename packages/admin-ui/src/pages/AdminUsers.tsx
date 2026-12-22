import { Badge, Button, CellText, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { UserCog, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import ListPage from "@/components/ListPage";
import TemporaryPasswordDialog, {
  type TemporaryPasswordTarget,
} from "@/components/TemporaryPasswordDialog";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import { formatDate } from "@/lib/format";
import adminApiService, { type AdminUser } from "@/services/api";
import { setAdminPassword } from "@/services/passwords";

async function loadAdminUsers(query: ListQuery) {
  const response = await adminApiService.getAdminUsers(query);
  return { rows: response.adminUsers, pagination: response.pagination };
}

const adminUrl = (admin: AdminUser) => `/settings/admin-users/${encodeURIComponent(admin.id)}/edit`;

const columns: Array<Column<AdminUser>> = [
  {
    key: "name",
    header: "Admin",
    sortable: true,
    cell: (admin) => (
      <CellText title={<Link to={adminUrl(admin)}>{admin.name}</Link>} detail={admin.email} />
    ),
  },
  {
    key: "role",
    header: "Access",
    sortable: true,
    cell: (admin) => (
      <Badge tone={admin.role === "write" ? "info" : "neutral"}>
        {admin.role === "write" ? "Can edit" : "Read only"}
      </Badge>
    ),
  },
  {
    key: "createdAt",
    header: "Created",
    sortable: true,
    secondary: true,
    cell: (admin) => formatDate(admin.createdAt),
  },
];

export default function AdminUsers() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadAdminUsers, { sortBy: "createdAt", sortOrder: "desc" });
  const [passwordTarget, setPasswordTarget] = useState<TemporaryPasswordTarget | null>(null);

  const deleteAdmin = async (admin: AdminUser) => {
    const confirmed = await confirm({
      title: `Delete ${admin.email}?`,
      description: "They can no longer sign in to this admin panel.",
      confirmLabel: "Delete admin",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteAdminUser(admin.id), {
      success: "Admin deleted",
      failure: "Unable to delete admin",
    });
    if (deleted) list.reload();
  };

  const create = (
    <Button asChild>
      <Link to="/settings/admin-users/new">
        <UserPlus aria-hidden="true" /> Add admin
      </Link>
    </Button>
  );

  return (
    <ListPage
      title="Admin users"
      description="People who can open this admin panel. They are separate from your app users."
      noun="admin users"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(admin) => admin.id}
      rowLabel={(admin) => admin.email}
      rowActions={(admin) => [
        { key: "edit", label: "Edit", onSelect: () => navigate(adminUrl(admin)) },
        {
          key: "set-password",
          label: "Set temporary password",
          onSelect: () =>
            setPasswordTarget({
              name: admin.email,
              setPassword: (password) => setAdminPassword(admin.id, password),
            }),
        },
        {
          key: "require-reset",
          label: "Require a new password",
          onSelect: () =>
            void attempt(() => adminApiService.requireAdminPasswordReset(admin.id), {
              success: "They must choose a new password when they next sign in",
              failure: "Unable to require a new password",
            }),
        },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          onSelect: () => void deleteAdmin(admin),
        },
      ]}
      empty={<EmptyState icon={<UserCog />} title="No admin users yet" action={create} />}
    >
      <TemporaryPasswordDialog target={passwordTarget} onClose={() => setPasswordTarget(null)} />
    </ListPage>
  );
}
