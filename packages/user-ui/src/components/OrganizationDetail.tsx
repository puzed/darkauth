import {
  ActionBar,
  Alert,
  Badge,
  Button,
  CellText,
  Checkbox,
  DataTable,
  DetailList,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  ItemList,
  LoadingState,
  Page,
  PageHeader,
  RowMenu,
  Section,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { ArrowLeft, UserPlus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import apiService, {
  type OrganizationMember,
  type OrganizationRole,
  type UserOrganization,
} from "../services/api";
import EnterpriseConnections from "./EnterpriseConnections";
import styles from "./OrganizationDetail.module.css";
import UserLayout from "./UserLayout";

interface OrganizationDetailProps {
  sessionData: {
    sub: string;
    name?: string;
    email?: string;
    organizationId?: string;
  };
  onLogout: () => void;
  onOrganizationChanged?: (organization: {
    organizationId: string;
    organizationSlug?: string;
  }) => void;
}

type Tab = "members" | "roles" | "enterprise" | "settings";

export default function OrganizationDetail({
  sessionData,
  onLogout,
  onOrganizationChanged,
}: OrganizationDetailProps) {
  const { organizationId = "" } = useParams<{ organizationId: string }>();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>("members");
  const [organization, setOrganization] = useState<UserOrganization | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [assignableRoles, setAssignableRoles] = useState<OrganizationRole[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleIds, setInviteRoleIds] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);
  const [editingMember, setEditingMember] = useState<OrganizationMember | null>(null);
  const [roleDraft, setRoleDraft] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setError("Organization is required.");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const [orgResponse, memberResponse, roles] = await Promise.all([
        apiService.getOrganization(organizationId),
        apiService.getOrganizationMembers(organizationId).catch(() => ({ members: [] })),
        apiService.getAssignableOrganizationRoles(organizationId).catch(() => []),
      ]);
      setOrganization(orgResponse.organization);
      setMembers(memberResponse.members || []);
      setAssignableRoles(roles);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load organization.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isActive = organization?.organizationId === sessionData.organizationId;
  const ownMembership = members.find((member) => member.userSub === sessionData.sub);
  const canManage = !!ownMembership?.roles.some((role) => role.grantsOrgManage);
  const adminMemberCount = useMemo(
    () => members.filter((member) => member.roles.some((role) => role.grantsOrgManage)).length,
    [members]
  );

  const isLastAdminRole = (member: OrganizationMember, role: OrganizationRole) => {
    if (!role.grantsOrgManage) return false;
    if (adminMemberCount > 1) return false;
    const adminRolesForMember = member.roles.filter((item) => item.grantsOrgManage).length;
    return adminRolesForMember <= 1;
  };

  const isLastAdminMember = (member: OrganizationMember) =>
    adminMemberCount <= 1 && member.roles.some((role) => role.grantsOrgManage);

  const switchToOrganization = async () => {
    if (!organization) return;
    try {
      setSubmitting(true);
      setError(null);
      const response = await apiService.setSessionOrganization(organization.organizationId);
      onOrganizationChanged?.(response);
    } catch (switchError) {
      setError(
        switchError instanceof Error ? switchError.message : "Unable to switch organization."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const createInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization || !inviteEmail.trim()) return;
    try {
      setSubmitting(true);
      setError(null);
      await apiService.createOrganizationInvite(organization.organizationId, {
        email: inviteEmail.trim(),
        roleIds: inviteRoleIds,
      });
      setInviteEmail("");
      setInviteRoleIds([]);
      setInviting(false);
      toast({ title: "Invite created" });
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Unable to create invite.");
    } finally {
      setSubmitting(false);
    }
  };

  const saveRoles = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization || !editingMember) return;
    const assignedIds = editingMember.roles.map((role) => role.id);
    const added = roleDraft.filter((id) => !assignedIds.includes(id));
    const removed = assignableRoles
      .map((role) => role.id)
      .filter((id) => assignedIds.includes(id) && !roleDraft.includes(id));
    try {
      setSubmitting(true);
      setError(null);
      if (added.length > 0) {
        await apiService.assignOrganizationMemberRoles(
          organization.organizationId,
          editingMember.membershipId,
          added
        );
      }
      for (const roleId of removed) {
        await apiService.removeOrganizationMemberRole(
          organization.organizationId,
          editingMember.membershipId,
          roleId
        );
      }
      setEditingMember(null);
      toast({ title: "Roles updated" });
      await loadData();
    } catch (saveError) {
      setEditingMember(null);
      await loadData();
      setError(saveError instanceof Error ? saveError.message : "Unable to update roles.");
    } finally {
      setSubmitting(false);
    }
  };

  const removeMember = async (member: OrganizationMember) => {
    if (!organization) return;
    const confirmed = await confirm({
      title: `Remove ${memberName(member)}?`,
      description: `They lose access to ${organization.name} and its apps.`,
      confirmLabel: "Remove member",
      danger: true,
    });
    if (!confirmed) return;
    try {
      setSubmitting(true);
      setError(null);
      await apiService.removeOrganizationMember(organization.organizationId, member.membershipId);
      await loadData();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove member.");
    } finally {
      setSubmitting(false);
    }
  };

  const leaveOrganization = async () => {
    if (!organization) return;
    const confirmed = await confirm({
      title: `Leave ${organization.name}?`,
      description: "You lose access to its apps until someone invites you again.",
      confirmLabel: "Leave organization",
      danger: true,
    });
    if (!confirmed) return;
    try {
      setSubmitting(true);
      setError(null);
      await apiService.leaveOrganization(organization.organizationId);
      navigate("/profile", { replace: true });
    } catch (leaveError) {
      setError(leaveError instanceof Error ? leaveError.message : "Unable to leave organization.");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteOrganization = async () => {
    if (!organization) return;
    const confirmed = await confirm({
      title: `Delete ${organization.name}?`,
      description: "Every member loses access. This cannot be undone.",
      confirmLabel: "Delete organization",
      danger: true,
    });
    if (!confirmed) return;
    try {
      setSubmitting(true);
      setError(null);
      await apiService.deleteOrganization(organization.organizationId);
      navigate("/profile", { replace: true });
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Unable to delete organization."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const memberName = (member: OrganizationMember) =>
    member.name ||
    member.email ||
    (member.userSub === sessionData.sub && (sessionData.name || sessionData.email)) ||
    member.userSub;

  const renderMembers = () => {
    if (!canManage) {
      return (
        <Section title="Members">
          <p className={styles.text}>
            This organization has {members.length} member{members.length === 1 ? "" : "s"}. Only
            people who manage it can see who they are.
          </p>
          {ownMembership ? (
            <DetailList
              items={[
                {
                  label: "Your roles",
                  value: ownMembership.roles.map((role) => role.name).join(", ") || "No roles",
                },
              ]}
            />
          ) : null}
        </Section>
      );
    }
    return (
      <Section
        title="Members"
        description={`${members.length} member${members.length === 1 ? "" : "s"}`}
        actions={
          <Button icon={<UserPlus aria-hidden="true" />} onClick={() => setInviting(true)}>
            Invite member
          </Button>
        }
        flush
      >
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
                  title={`${memberName(member)}${member.userSub === sessionData.sub ? " (you)" : ""}`}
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
                  <div className={styles.badges}>
                    {member.roles.map((role) => (
                      <Badge key={role.id} tone={role.grantsOrgManage ? "info" : "neutral"}>
                        {role.name}
                      </Badge>
                    ))}
                  </div>
                ),
            },
            {
              key: "status",
              header: "Status",
              cell: (member) => (
                <Badge tone={member.status === "active" ? "success" : "neutral"}>
                  {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                </Badge>
              ),
            },
          ]}
          actions={(member) => (
            <RowMenu
              label={`Actions for ${memberName(member)}`}
              items={[
                {
                  key: "roles",
                  label: "Change roles",
                  disabled: submitting || assignableRoles.length === 0,
                  onSelect: () => {
                    setError(null);
                    setRoleDraft(member.roles.map((role) => role.id));
                    setEditingMember(member);
                  },
                },
                ...(member.userSub === sessionData.sub
                  ? []
                  : [
                      {
                        key: "remove",
                        label: isLastAdminMember(member)
                          ? "Remove (promote another administrator first)"
                          : "Remove from organization",
                        danger: true,
                        separated: true,
                        disabled: submitting || isLastAdminMember(member),
                        onSelect: () => void removeMember(member),
                      },
                    ]),
              ]}
            />
          )}
        />
      </Section>
    );
  };

  const describeAuthenticationPolicy = (current: UserOrganization) => {
    switch (current.authenticationPolicy) {
      case "phishing_resistant":
        return "Passkey with user verification required";
      case "mfa":
        return "Multi-factor authentication required";
      case "otp":
        return "Authenticator code required";
      default:
        return current.forceOtp ? "Authenticator code required" : "Default";
    }
  };

  const renderSettings = (current: UserOrganization) => (
    <>
      <Section title="Details">
        <DetailList
          items={[
            { label: "Slug", value: current.slug },
            {
              label: "Authentication policy",
              value: describeAuthenticationPolicy(current),
            },
          ]}
        />
      </Section>
      <Section title="Leave or delete">
        <ItemList
          items={[
            {
              key: "leave",
              title: "Leave this organization",
              description: "You lose access to its apps until someone invites you again.",
              action: (
                <Button variant="secondary" disabled={submitting} onClick={leaveOrganization}>
                  Leave
                </Button>
              ),
            },
            ...(canManage
              ? [
                  {
                    key: "delete",
                    title: "Delete this organization",
                    description: "Every member loses access. This cannot be undone.",
                    action: (
                      <Button variant="danger" disabled={submitting} onClick={deleteOrganization}>
                        Delete
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Section>
    </>
  );

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page>
        <PageHeader
          back={
            <Button variant="link" asChild>
              <Link to="/profile">
                <ArrowLeft size={16} aria-hidden="true" /> Profile
              </Link>
            </Button>
          }
          title={organization?.name || "Organization"}
          actions={
            organization ? (
              isActive ? (
                <Badge tone="success">Active organization</Badge>
              ) : (
                <Button onClick={switchToOrganization} loading={submitting}>
                  Use organization
                </Button>
              )
            ) : null
          }
        />

        {error && !inviting && !editingMember ? <Alert tone="danger">{error}</Alert> : null}

        {loading && !organization ? (
          <LoadingState label="Loading organization" />
        ) : !organization ? (
          <EmptyState title="Organization unavailable">
            This organization could not be opened.
          </EmptyState>
        ) : (
          <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
            <TabsList aria-label="Organization sections">
              <TabsTrigger value="members">Members</TabsTrigger>
              {canManage ? <TabsTrigger value="roles">Roles</TabsTrigger> : null}
              {canManage ? (
                <TabsTrigger value="enterprise">Enterprise Connections</TabsTrigger>
              ) : null}
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>
            <TabsContent value="members">{renderMembers()}</TabsContent>
            {canManage ? (
              <TabsContent value="roles">
                <Section title="Roles" description="Roles you can give to members.">
                  {assignableRoles.length === 0 ? (
                    <EmptyState title="No roles to assign">
                      A server administrator decides which roles appear here.
                    </EmptyState>
                  ) : (
                    <ItemList
                      items={assignableRoles.map((role) => ({
                        key: role.id,
                        title: role.name,
                        description: role.description,
                      }))}
                    />
                  )}
                </Section>
              </TabsContent>
            ) : null}
            {canManage ? (
              <TabsContent value="enterprise">
                <EnterpriseConnections organizationId={organization.organizationId} />
              </TabsContent>
            ) : null}
            <TabsContent value="settings" className={styles.stack}>
              {renderSettings(organization)}
            </TabsContent>
          </Tabs>
        )}
      </Page>

      <Dialog
        open={inviting}
        onOpenChange={(open) => {
          setInviting(open);
          setError(null);
        }}
        title="Invite member"
      >
        <Form onSubmit={createInvite}>
          <Field label="Email" error={error} required>
            <Input
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="teammate@example.com"
              disabled={submitting}
            />
          </Field>
          {assignableRoles.length > 0 ? (
            <Field label="Role">
              <Select
                value={inviteRoleIds[0] || "none"}
                onValueChange={(value) => setInviteRoleIds(value === "none" ? [] : [value])}
                options={[
                  { value: "none", label: "No role" },
                  ...assignableRoles.map((role) => ({ value: role.id, label: role.name })),
                ]}
                disabled={submitting}
              />
            </Field>
          ) : null}
          <ActionBar>
            <Button variant="secondary" onClick={() => setInviting(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting} disabled={!inviteEmail.trim()}>
              Invite
            </Button>
          </ActionBar>
        </Form>
      </Dialog>

      <Dialog
        open={!!editingMember}
        onOpenChange={(open) => {
          if (!open) setEditingMember(null);
        }}
        title={editingMember ? `Roles for ${memberName(editingMember)}` : "Roles"}
      >
        {editingMember ? (
          <Form onSubmit={saveRoles}>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            {assignableRoles.map((role) => {
              const assigned = editingMember.roles.find((item) => item.id === role.id);
              const locked = !!assigned && isLastAdminRole(editingMember, assigned);
              return (
                <Checkbox
                  key={role.id}
                  label={role.name}
                  hint={
                    locked
                      ? "The organization must keep at least one administrator."
                      : role.description || undefined
                  }
                  checked={roleDraft.includes(role.id)}
                  disabled={submitting || locked}
                  onCheckedChange={(checked) =>
                    setRoleDraft((current) =>
                      checked ? [...current, role.id] : current.filter((id) => id !== role.id)
                    )
                  }
                />
              );
            })}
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
        ) : null}
      </Dialog>
    </UserLayout>
  );
}
