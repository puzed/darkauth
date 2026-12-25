import {
  ActionBar,
  Alert,
  Badge,
  Button,
  CellText,
  Checkbox,
  Copyable,
  DataTable,
  DetailList,
  Dialog,
  EmptyState,
  Form,
  ItemList,
  LoadingState,
  Page,
  PageHeader,
  RowMenu,
  Section,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Toolbar,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { ScrollText, UserPlus, Users as UsersIcon } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import BackLink from "@/components/BackLink";
import OrganizationFields, { type OrganizationDraft } from "@/components/OrganizationFields";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt, errorMessage } from "@/lib/attempt";
import { plural } from "@/lib/format";
import adminApiService, { type OrganizationMember, type Role, type User } from "@/services/api";
import styles from "./Lists.module.css";

const back = <BackLink to="/organizations">Organizations</BackLink>;

const memberLabel = (member: OrganizationMember) => member.name || member.email || member.userSub;

const isDefaultMemberRole = (role: Role) => role.defaultMember || role.default_member;

function RolePicker({
  roles,
  selected,
  onChange,
  disabled,
}: {
  roles: Role[];
  selected: string[];
  onChange: (roleIds: string[]) => void;
  disabled?: boolean;
}) {
  if (roles.length === 0) return <p>There are no roles yet.</p>;
  return roles.map((role) => (
    <Checkbox
      key={role.id}
      label={role.name}
      hint={role.description}
      checked={selected.includes(role.id)}
      disabled={disabled}
      onCheckedChange={(checked) =>
        onChange(checked ? [...selected, role.id] : selected.filter((id) => id !== role.id))
      }
    />
  ));
}

function AddMemberDialog({
  open,
  onOpenChange,
  organizationId,
  roles,
  memberSubs,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  roles: Role[];
  memberSubs: string[];
  onAdded: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<User[] | null>(null);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [addingSub, setAddingSub] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setUsers(null);
    setError(null);
    setRoleIds(roles.filter(isDefaultMemberRole).map((role) => role.id));
  }, [open, roles]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      adminApiService
        .getUsersPaged({ page: 1, limit: 25, search: search.trim() })
        .then((response) => {
          if (!cancelled) setUsers(response.users);
        })
        .catch((searchError) => {
          if (cancelled) return;
          setUsers([]);
          setError(errorMessage(searchError));
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [open, search]);

  const add = async (user: User) => {
    setAddingSub(user.sub);
    setError(null);
    try {
      const member = await adminApiService.addOrganizationMember(organizationId, user.sub);
      await adminApiService.updateOrganizationMemberRoles(
        organizationId,
        member.membershipId,
        roleIds
      );
      toast({ title: `${user.name || user.email} added`, tone: "success" });
      onOpenChange(false);
    } catch (addError) {
      setError(errorMessage(addError));
    } finally {
      setAddingSub(null);
      await onAdded();
    }
  };

  const addable = users?.filter((user) => !memberSubs.includes(user.sub));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!addingSub) onOpenChange(next);
      }}
      title="Add member"
      description="Pick their roles, then find the person."
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <RolePicker
        roles={roles}
        selected={roleIds}
        onChange={setRoleIds}
        disabled={addingSub !== null}
      />
      <Toolbar search={search} onSearchChange={setSearch} searchLabel="Search users" />
      {!addable ? (
        <LoadingState label="Finding users" />
      ) : addable.length === 0 ? (
        <p>Nobody else matches.</p>
      ) : (
        <ItemList
          label="Users"
          items={addable.map((user) => ({
            key: user.sub,
            title: user.name || user.email,
            description: user.name ? user.email : undefined,
            action: (
              <Button
                size="compact"
                variant="secondary"
                aria-label={`Add ${user.email}`}
                onClick={() => void add(user)}
                loading={addingSub === user.sub}
                disabled={addingSub !== null}
              >
                Add
              </Button>
            ),
          }))}
        />
      )}
    </Dialog>
  );
}

export default function OrganizationEdit() {
  const { organizationId = "" } = useParams<{ organizationId: string }>();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<OrganizationDraft>({
    name: "",
    slug: "",
    authenticationPolicy: "default",
  });
  const [submitting, setSubmitting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingMember, setEditingMember] = useState<OrganizationMember | null>(null);
  const [roleDraft, setRoleDraft] = useState<string[]>([]);

  const load = useCallback(async () => {
    const [organization, { members }, roles, federation, scim] = await Promise.all([
      adminApiService.getOrganization(organizationId),
      adminApiService.getOrganizationMembers(organizationId),
      adminApiService.getRoles(),
      adminApiService
        .getFederationConnections({ organizationId, limit: 100 })
        .catch(() => ({ connections: [] })),
      adminApiService.getScimTokens().catch(() => ({ tokens: [] })),
    ]);
    return {
      organization,
      members,
      roles,
      connections: federation.connections.filter(
        (connection) => connection.organizationId === organizationId
      ),
      tokens: scim.tokens.filter((token) => token.organizationId === organizationId),
    };
  }, [organizationId]);
  const { data, error, reload } = useResource(load);
  const saved = data?.organization;

  useEffect(() => {
    if (saved)
      setDraft({
        name: saved.name,
        slug: saved.slug,
        authenticationPolicy: saved.authenticationPolicy,
      });
  }, [saved]);

  if (!data) return <PageStatus title="Organization" back={back} error={error} onRetry={reload} />;
  const { organization, members, roles, connections, tokens } = data;

  const run = async (action: () => Promise<unknown>, success: string, failure: string) => {
    setSubmitting(true);
    const succeeded = await attempt(action, { success, failure });
    if (succeeded) await reload();
    setSubmitting(false);
    return succeeded;
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const authenticationPolicy =
      draft.authenticationPolicy === organization.authenticationPolicy
        ? undefined
        : draft.authenticationPolicy;
    if (authenticationPolicy === "phishing_resistant") {
      const confirmed = await confirm({
        title: "Require phishing-resistant sign-in?",
        description:
          "Members need a passkey with user verification to sign in. Confirm they can use one before applying this policy.",
        confirmLabel: "Apply policy",
      });
      if (!confirmed) return;
    }
    await run(
      () =>
        adminApiService.updateOrganization(organizationId, {
          name: draft.name.trim(),
          slug: draft.slug.trim() || undefined,
          authenticationPolicy,
        }),
      "Organization saved",
      "Unable to save organization"
    );
  };

  const deleteOrganization = async () => {
    const confirmed = await confirm({
      title: `Delete ${organization.name}?`,
      description: "Every member loses access through it. This cannot be undone.",
      confirmLabel: "Delete organization",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteOrganization(organizationId), {
      success: "Organization deleted",
      failure: "Unable to delete organization",
    });
    if (deleted) navigate("/organizations");
  };

  const removeMember = async (member: OrganizationMember) => {
    const confirmed = await confirm({
      title: `Remove ${memberLabel(member)}?`,
      description: `They lose access to ${organization.name} and its apps.`,
      confirmLabel: "Remove member",
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () => adminApiService.removeOrganizationMember(organizationId, member.membershipId),
      "Member removed",
      "Unable to remove member"
    );
  };

  const saveRoles = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingMember) return;
    const updated = await run(
      () =>
        adminApiService.updateOrganizationMemberRoles(
          organizationId,
          editingMember.membershipId,
          roleDraft
        ),
      "Roles updated",
      "Unable to update roles"
    );
    if (updated) setEditingMember(null);
  };

  const addMember = (
    <Button icon={<UserPlus aria-hidden="true" />} onClick={() => setAdding(true)}>
      Add member
    </Button>
  );

  return (
    <Page>
      <PageHeader
        back={back}
        title={organization.name}
        description={`${plural(members.length, "member")}`}
        actions={
          <Button variant="secondary" asChild>
            <Link to={`/audit?organizationId=${encodeURIComponent(organizationId)}`}>
              <ScrollText aria-hidden="true" /> Audit log
            </Link>
          </Button>
        }
      />
      <Tabs defaultValue="members">
        <TabsList aria-label="Organization">
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="enterprise">Enterprise connections</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="members">
          <Section title="Members" actions={members.length > 0 && addMember} flush>
            <DataTable
              label="Members"
              rows={members}
              rowKey={(member) => member.membershipId}
              columns={[
                {
                  key: "member",
                  header: "Member",
                  cell: (member) => (
                    <CellText
                      title={
                        <Link to={`/users/${encodeURIComponent(member.userSub)}`}>
                          {memberLabel(member)}
                        </Link>
                      }
                      detail={member.name ? member.email : undefined}
                    />
                  ),
                },
                {
                  key: "roles",
                  header: "Roles",
                  cell: (member) =>
                    member.roles.length === 0 ? (
                      "No roles"
                    ) : (
                      <div className={styles.inline}>
                        {member.roles.map((role) => (
                          <Badge key={role.id}>{role.name}</Badge>
                        ))}
                      </div>
                    ),
                },
                {
                  key: "status",
                  header: "Status",
                  cell: (member) => (
                    <Badge tone={member.status === "active" ? "success" : "warning"}>
                      {member.status === "active" ? "Active" : member.status}
                    </Badge>
                  ),
                },
              ]}
              actions={(member) => (
                <RowMenu
                  label={`Actions for ${memberLabel(member)}`}
                  items={[
                    {
                      key: "roles",
                      label: "Change roles",
                      disabled: submitting,
                      onSelect: () => {
                        setRoleDraft(member.roles.map((role) => role.id));
                        setEditingMember(member);
                      },
                    },
                    {
                      key: "remove",
                      label: "Remove from organization",
                      danger: true,
                      separated: true,
                      disabled: submitting,
                      onSelect: () => void removeMember(member),
                    },
                  ]}
                />
              )}
              empty={<EmptyState icon={<UsersIcon />} title="No members yet" action={addMember} />}
            />
          </Section>
        </TabsContent>

        <TabsContent value="enterprise">
          <Section
            title="Single sign-on"
            description="Lets members sign in with their company account."
            actions={
              <Button variant="secondary" asChild>
                <Link to="/federation">Open Federation</Link>
              </Button>
            }
          >
            {connections.length > 0 ? (
              <ItemList
                label="Single sign-on connections"
                items={connections.map((connection) => ({
                  key: connection.id,
                  title: connection.name,
                  description: connection.enabled ? "Enabled" : "Disabled",
                  action: (
                    <Button variant="secondary" size="compact" asChild>
                      <Link
                        to={`/organizations/${encodeURIComponent(organizationId)}/federation/${encodeURIComponent(connection.id)}`}
                        aria-label={`Set up ${connection.name}`}
                      >
                        Set up
                      </Link>
                    </Button>
                  ),
                }))}
              />
            ) : (
              <p>No connections yet.</p>
            )}
          </Section>
          <Section
            title="User provisioning"
            description="Lets a company directory add and remove members with SCIM."
            actions={
              <Button variant="secondary" asChild>
                <Link to="/scim">Open SCIM Tokens</Link>
              </Button>
            }
          >
            {tokens.length > 0 ? (
              <ItemList
                label="SCIM tokens"
                items={tokens.map((token) => ({
                  key: token.id,
                  title: token.name,
                  action: (
                    <Badge tone={token.revokedAt ? "neutral" : "success"}>
                      {token.revokedAt ? "Revoked" : "Active"}
                    </Badge>
                  ),
                }))}
              />
            ) : (
              <p>No SCIM tokens yet.</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="settings">
          <Section title="Details">
            <Form onSubmit={save}>
              <OrganizationFields draft={draft} onChange={setDraft} editing disabled={submitting} />
              <DetailList
                items={[
                  {
                    label: "Organization ID",
                    value: <Copyable value={organizationId} label="organization ID" />,
                  },
                ]}
              />
              <ActionBar>
                <Button type="submit" loading={submitting} disabled={!draft.name.trim()}>
                  Save changes
                </Button>
              </ActionBar>
            </Form>
          </Section>
          <Section
            title="Delete organization"
            description="Every member loses access through it. This cannot be undone."
            actions={
              <Button variant="danger" onClick={deleteOrganization} disabled={submitting}>
                Delete organization
              </Button>
            }
          />
        </TabsContent>
      </Tabs>

      <AddMemberDialog
        open={adding}
        onOpenChange={setAdding}
        organizationId={organizationId}
        roles={roles}
        memberSubs={members.map((member) => member.userSub)}
        onAdded={reload}
      />
      <Dialog
        open={!!editingMember}
        onOpenChange={(open) => {
          if (!open && !submitting) setEditingMember(null);
        }}
        title="Change roles"
        description={editingMember ? memberLabel(editingMember) : undefined}
      >
        <Form onSubmit={saveRoles}>
          <RolePicker
            roles={roles}
            selected={roleDraft}
            onChange={setRoleDraft}
            disabled={submitting}
          />
          <ActionBar>
            <Button
              variant="secondary"
              onClick={() => setEditingMember(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save roles
            </Button>
          </ActionBar>
        </Form>
      </Dialog>
    </Page>
  );
}
