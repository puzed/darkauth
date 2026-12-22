import {
  ActionBar,
  Button,
  type Column,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { Plus, ShieldCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt, errorMessage } from "@/lib/attempt";
import adminApiService, { type Permission } from "@/services/api";
import styles from "./Lists.module.css";

async function loadPermissions(query: ListQuery) {
  const response = await adminApiService.getPermissionsPaged(query);
  return { rows: response.permissions, pagination: response.pagination };
}

const columns: Array<Column<Permission>> = [
  {
    key: "key",
    header: "Permission",
    sortable: true,
    cell: (permission) => <code>{permission.key}</code>,
  },
  {
    key: "description",
    header: "Description",
    sortable: true,
    cell: (permission) => (
      <span className={styles.wrap}>{permission.description || "No description"}</span>
    ),
  },
  {
    key: "roles",
    header: "Roles",
    align: "end",
    cell: (permission) => permission.roleCount || 0,
  },
  {
    key: "users",
    header: "Given directly to",
    align: "end",
    secondary: true,
    cell: (permission) => permission.directUserCount || 0,
  },
];

export default function Permissions() {
  const confirm = useConfirm();
  const list = usePagedList(loadPermissions, { sortBy: "key" });
  const [creating, setCreating] = useState(false);
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const changeCreating = (open: boolean) => {
    setCreating(open);
    setKey("");
    setDescription("");
    setError(null);
  };

  const createPermission = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!key.trim()) {
      setError("Enter a permission key.");
      return;
    }
    setSubmitting(true);
    try {
      await adminApiService.createPermission({ key: key.trim(), description: description.trim() });
      changeCreating(false);
      toast({ title: "Permission created", tone: "success" });
      list.reload();
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  const deletePermission = async (permission: Permission) => {
    const confirmed = await confirm({
      title: `Delete ${permission.key}?`,
      description: "It is removed from every role that includes it.",
      confirmLabel: "Delete permission",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deletePermission(permission.key), {
      success: "Permission deleted",
      failure: "Unable to delete permission",
    });
    if (deleted) list.reload();
  };

  const create = (
    <Button icon={<Plus aria-hidden="true" />} onClick={() => changeCreating(true)}>
      New permission
    </Button>
  );

  return (
    <ListPage
      title="Permissions"
      description="Things a role can allow. Your apps check these after someone signs in."
      noun="permissions"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(permission) => permission.key}
      rowLabel={(permission) => permission.key}
      rowActions={(permission) => [
        {
          key: "delete",
          label: "Delete",
          danger: true,
          onSelect: () => void deletePermission(permission),
        },
      ]}
      empty={
        <EmptyState icon={<ShieldCheck />} title="No permissions yet" action={create}>
          Create one, then add it to a role.
        </EmptyState>
      }
    >
      <Dialog open={creating} onOpenChange={changeCreating} title="New permission">
        <Form onSubmit={createPermission}>
          <Field
            label="Permission key"
            hint="Name the thing and the action, like users:read"
            error={error}
            required
          >
            <Input
              value={key}
              onChange={(event) => {
                setKey(event.target.value);
                setError(null);
              }}
              placeholder="users:read"
              disabled={submitting}
            />
          </Field>
          <Field label="Description" optional>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Can view user profiles"
              disabled={submitting}
            />
          </Field>
          <ActionBar>
            <Button variant="secondary" onClick={() => changeCreating(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create permission
            </Button>
          </ActionBar>
        </Form>
      </Dialog>
    </ListPage>
  );
}
