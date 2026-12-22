import { Badge, Button, CellText, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { UserPlus, Users as UsersIcon } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import ListPage from "@/components/ListPage";
import TemporaryPasswordDialog, {
  type TemporaryPasswordTarget,
} from "@/components/TemporaryPasswordDialog";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import { formatDate } from "@/lib/format";
import adminApiService, { type User } from "@/services/api";
import { setUserPassword } from "@/services/passwords";

type UserRow = User & { twoFactor: "on" | "pending" | "off" | "unknown" };

const twoFactorBadges = {
  on: <Badge tone="success">On</Badge>,
  pending: <Badge tone="warning">Setup started</Badge>,
  off: <Badge>Off</Badge>,
  unknown: "Unknown",
};

async function loadUsers(query: ListQuery) {
  const response = await adminApiService.getUsersPaged(query);
  const rows = await Promise.all(
    response.users.map(async (user): Promise<UserRow> => {
      try {
        const status = await adminApiService.getUserOtpStatus(user.sub);
        return { ...user, twoFactor: status.enabled ? "on" : status.pending ? "pending" : "off" };
      } catch {
        return { ...user, twoFactor: "unknown" };
      }
    })
  );
  return { rows, pagination: response.pagination };
}

const userUrl = (user: User) => `/users/${encodeURIComponent(user.sub)}`;

const columns: Array<Column<UserRow>> = [
  {
    key: "name",
    header: "User",
    sortable: true,
    cell: (user) => (
      <CellText
        title={<Link to={userUrl(user)}>{user.name || user.email}</Link>}
        detail={user.name ? user.email : undefined}
      />
    ),
  },
  { key: "twoFactor", header: "Two-factor", cell: (user) => twoFactorBadges[user.twoFactor] },
  {
    key: "lastActivityAt",
    header: "Last active",
    secondary: true,
    sortable: true,
    cell: (user) => formatDate(user.lastActivityAt),
  },
  {
    key: "createdAt",
    header: "Created",
    sortable: true,
    secondary: true,
    cell: (user) => formatDate(user.createdAt),
  },
];

export default function Users() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadUsers, { sortBy: "createdAt", sortOrder: "desc" });
  const [passwordTarget, setPasswordTarget] = useState<TemporaryPasswordTarget | null>(null);

  const run = async (action: () => Promise<unknown>, success: string, failure: string) => {
    if (await attempt(action, { success, failure })) list.reload();
  };

  const deleteUser = async (user: User) => {
    const confirmed = await confirm({
      title: `Delete ${user.email}?`,
      description: "Their account and encrypted access are removed. This cannot be undone.",
      confirmLabel: "Delete user",
      danger: true,
    });
    if (!confirmed) return;
    await run(() => adminApiService.deleteUser(user.sub), "User deleted", "Unable to delete user");
  };

  const turnOffTwoFactor = async (user: User) => {
    const confirmed = await confirm({
      title: `Turn off two-factor for ${user.email}?`,
      description: "They can sign in without a code until they set it up again.",
      confirmLabel: "Turn off two-factor",
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () => adminApiService.deleteUserOtp(user.sub),
      "Two-factor turned off",
      "Unable to turn off two-factor"
    );
  };

  const addUser = (
    <Button asChild>
      <Link to="/users/new">
        <UserPlus aria-hidden="true" /> Add user
      </Link>
    </Button>
  );

  return (
    <ListPage
      title="Users"
      description="People who can sign in to your apps."
      noun="users"
      actions={addUser}
      list={list}
      columns={columns}
      rowKey={(user) => user.sub}
      rowLabel={(user) => user.email}
      rowActions={(user) => [
        { key: "edit", label: "Edit", onSelect: () => navigate(userUrl(user)) },
        {
          key: "set-password",
          label: "Set temporary password",
          onSelect: () =>
            setPasswordTarget({
              name: user.email,
              setPassword: (password) => setUserPassword(user.sub, password),
            }),
        },
        {
          key: "require-reset",
          label: "Require a new password",
          onSelect: () =>
            void run(
              () => adminApiService.requireUserPasswordReset(user.sub),
              "They must choose a new password when they next sign in",
              "Unable to require a new password"
            ),
        },
        {
          key: "unlock-two-factor",
          label: "Unlock two-factor",
          separated: true,
          disabled: user.twoFactor !== "on",
          onSelect: () =>
            void run(
              () => adminApiService.unlockUserOtp(user.sub),
              "Two-factor unlocked",
              "Unable to unlock two-factor"
            ),
        },
        {
          key: "remove-two-factor",
          label: "Turn off two-factor",
          disabled: user.twoFactor === "off",
          onSelect: () => void turnOffTwoFactor(user),
        },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          onSelect: () => void deleteUser(user),
        },
      ]}
      empty={
        <EmptyState icon={<UsersIcon />} title="No users yet" action={addUser}>
          Add someone, or turn on self-registration in Settings.
        </EmptyState>
      }
    >
      <TemporaryPasswordDialog target={passwordTarget} onClose={() => setPasswordTarget(null)} />
    </ListPage>
  );
}
