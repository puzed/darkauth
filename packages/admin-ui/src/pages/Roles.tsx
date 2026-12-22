import { Badge, Button, CellText, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { Plus, Tags } from "lucide-react";
import { Link, useNavigate } from "react-router";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import adminApiService, { type Role } from "@/services/api";
import styles from "./Lists.module.css";

async function loadRoles(query: ListQuery) {
  const response = await adminApiService.getRolesPaged(query);
  return { rows: response.roles, pagination: response.pagination };
}

const roleUrl = (role: Role) => `/roles/${encodeURIComponent(role.id)}`;

function roleUses(role: Role): string[] {
  return [
    role.assignable && "Organization managers can assign it",
    (role.defaultMember || role.default_member) && "Given to new members",
    (role.defaultCreator || role.default_creator) && "Given to organization creators",
  ].filter((use): use is string => !!use);
}

const columns: Array<Column<Role>> = [
  {
    key: "name",
    header: "Role",
    sortable: true,
    cell: (role) => (
      <CellText
        title={
          <span className={styles.inline}>
            <Link to={roleUrl(role)}>{role.name}</Link>
            {role.system ? <Badge>Built in</Badge> : null}
          </span>
        }
        detail={role.key}
      />
    ),
  },
  {
    key: "permissions",
    header: "Permissions",
    align: "end",
    cell: (role) => role.permissionCount || role.permissionKeys?.length || 0,
  },
  {
    key: "use",
    header: "Who gets it",
    secondary: true,
    cell: (role) => roleUses(role).join(", ") || "Only admins can assign it",
  },
];

export default function Roles() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadRoles, { sortBy: "name" });

  const deleteRole = async (role: Role) => {
    const confirmed = await confirm({
      title: `Delete ${role.name}?`,
      description: "Everyone with this role loses its permissions. This cannot be undone.",
      confirmLabel: "Delete role",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteRole(role.id), {
      success: "Role deleted",
      failure: `Unable to delete ${role.name}`,
    });
    if (deleted) list.reload();
  };

  const create = (
    <Button asChild>
      <Link to="/roles/new">
        <Plus aria-hidden="true" /> New role
      </Link>
    </Button>
  );

  return (
    <ListPage
      title="Roles"
      description="Named sets of permissions that members can hold."
      noun="roles"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(role) => role.id}
      rowLabel={(role) => role.name}
      rowActions={(role) => [
        { key: "edit", label: "Edit", onSelect: () => navigate(roleUrl(role)) },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          disabled: role.system,
          onSelect: () => void deleteRole(role),
        },
      ]}
      empty={<EmptyState icon={<Tags />} title="No roles yet" action={create} />}
    />
  );
}
