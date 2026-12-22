import {
  ActionBar,
  Alert,
  Badge,
  Button,
  Copyable,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  ItemList,
  LoadingState,
  Page,
  PageHeader,
  Section,
} from "@DarkAuth/ui";
import { Building2, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import apiService, { type UserProfile } from "../services/api";
import styles from "./Profile.module.css";
import UserLayout from "./UserLayout";
import { useUserPortal } from "./UserPortalContext";

interface ProfileProps {
  sessionData: {
    sub: string;
    name?: string;
    email?: string;
    signInEmail?: string | null;
    organizationId?: string;
    organizationSlug?: string;
  };
  onLogout: () => void;
  onProfileChanged?: (profile: {
    name?: string | null;
    email?: string | null;
    signInEmail?: string | null;
  }) => void;
  previewProfile?: UserProfile;
}

type EditingField = "name" | "email" | null;

function profileFromSession(sessionData: ProfileProps["sessionData"]): UserProfile {
  return {
    sub: sessionData.sub,
    email: sessionData.email || null,
    name: sessionData.name || null,
    emailVerified: undefined,
    pendingEmail: null,
    pendingEmailSetAt: null,
    signInEmail: sessionData.signInEmail || sessionData.email || null,
  };
}

function displayDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function isEmailLike(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default function Profile({
  sessionData,
  onLogout,
  onProfileChanged,
  previewProfile,
}: ProfileProps) {
  const navigate = useNavigate();
  const portal = useUserPortal();
  const organizations = portal?.organizations || [];
  const organizationsLoading = portal?.organizationsLoading || false;
  const [profile, setProfile] = useState<UserProfile>(
    () => previewProfile || profileFromSession(sessionData)
  );
  const [editingField, setEditingField] = useState<EditingField>(null);
  const [nameDraft, setNameDraft] = useState(sessionData.name || "");
  const [emailDraft, setEmailDraft] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [cancelingEmail, setCancelingEmail] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [showCreateOrg, setShowCreateOrg] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgSlug, setNewOrgSlug] = useState("");
  const [organizationError, setOrganizationError] = useState<string | null>(null);
  const [creatingOrganization, setCreatingOrganization] = useState(false);

  const loadProfile = useCallback(async () => {
    const latestProfile = await apiService.getProfile();
    setProfile(latestProfile);
    onProfileChanged?.({
      name: latestProfile.name,
      email: latestProfile.email,
      signInEmail: latestProfile.signInEmail,
    });
    return latestProfile;
  }, [onProfileChanged]);

  useEffect(() => {
    if (previewProfile) {
      setProfile(previewProfile);
      setNameDraft(previewProfile.name || "");
      return;
    }
    setProfile((current) => ({ ...profileFromSession(sessionData), ...current }));
  }, [previewProfile, sessionData]);

  useEffect(() => {
    if (previewProfile) {
      return;
    }
    let cancelled = false;
    apiService
      .getProfile()
      .then((latestProfile) => {
        if (cancelled) return;
        setProfile(latestProfile);
        setNameDraft(latestProfile.name || "");
        onProfileChanged?.({
          name: latestProfile.name,
          email: latestProfile.email,
          signInEmail: latestProfile.signInEmail,
        });
      })
      .catch(() => {
        if (!cancelled) setProfileError("Unable to load the latest profile details.");
      });
    return () => {
      cancelled = true;
    };
  }, [onProfileChanged, previewProfile]);

  const activeOrganizations = useMemo(
    () =>
      organizations.filter((organization) =>
        organization.status ? organization.status === "active" : true
      ),
    [organizations]
  );
  const currentOrganization =
    activeOrganizations.find(
      (organization) => organization.organizationId === sessionData.organizationId
    ) ||
    (!sessionData.organizationId && activeOrganizations.length === 1
      ? activeOrganizations[0]
      : null);
  const canSwitchOrganizations = activeOrganizations.length > 1;
  const activeEmail = profile.email || sessionData.email || "";
  const signInEmail = profile.signInEmail || activeEmail;
  const signInEmailDiffers =
    activeEmail && signInEmail && activeEmail.toLowerCase() !== signInEmail.toLowerCase();
  const pendingRequestedAt = displayDate(profile.pendingEmailSetAt);

  const resetProfileStatus = () => {
    setProfileError(null);
    setProfileMessage(null);
  };

  const verifyCurrentEmail = async () => {
    try {
      setVerifyingEmail(true);
      resetProfileStatus();
      const response = await apiService.resendEmailVerification(activeEmail);
      setProfileMessage(response.message);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Unable to send verification.");
    } finally {
      setVerifyingEmail(false);
    }
  };

  const startEditingName = () => {
    resetProfileStatus();
    setEditingField("name");
    setNameDraft(profile.name || "");
  };

  const startChangingEmail = () => {
    resetProfileStatus();
    setEditingField("email");
    setEmailDraft("");
  };

  const cancelProfileEdit = () => {
    setEditingField(null);
    setNameDraft(profile.name || "");
    setEmailDraft("");
    resetProfileStatus();
  };

  const saveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = nameDraft.trim();
    if (!name) {
      setProfileError("Enter a name.");
      return;
    }
    try {
      setSavingName(true);
      resetProfileStatus();
      const updatedProfile = await apiService.updateProfile({ name });
      setProfile(updatedProfile);
      setNameDraft(updatedProfile.name || "");
      setEditingField(null);
      setProfileMessage("Name updated.");
      onProfileChanged?.({
        name: updatedProfile.name,
        email: updatedProfile.email,
        signInEmail: updatedProfile.signInEmail,
      });
      loadProfile().catch(() => {});
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Unable to update your name.");
    } finally {
      setSavingName(false);
    }
  };

  const sendEmailChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = emailDraft.trim();
    if (!isEmailLike(email)) {
      setProfileError("Enter a valid email address.");
      return;
    }
    if (activeEmail && email.toLowerCase() === activeEmail.toLowerCase()) {
      setProfileError("Enter a different email address.");
      return;
    }
    try {
      setSendingEmail(true);
      resetProfileStatus();
      const response = await apiService.requestEmailChange(email);
      setProfile((current) => ({
        ...current,
        pendingEmail: response.pendingEmail || email,
        pendingEmailSetAt: response.pendingEmailSetAt || current.pendingEmailSetAt || null,
      }));
      setEditingField(null);
      setEmailDraft("");
      setProfileMessage(response.message || `Verification sent to ${email}.`);
      loadProfile().catch(() => {});
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Unable to request email change.");
    } finally {
      setSendingEmail(false);
    }
  };

  const resendPendingEmail = async () => {
    try {
      setResendingEmail(true);
      resetProfileStatus();
      const response = await apiService.resendPendingEmailChange();
      setProfile((current) => ({
        ...current,
        pendingEmail: response.pendingEmail || current.pendingEmail,
        pendingEmailSetAt: response.pendingEmailSetAt || current.pendingEmailSetAt,
      }));
      setProfileMessage(response.message || "Verification sent again.");
      loadProfile().catch(() => {});
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Unable to resend verification.");
    } finally {
      setResendingEmail(false);
    }
  };

  const cancelPendingEmail = async () => {
    try {
      setCancelingEmail(true);
      resetProfileStatus();
      const updatedProfile = await apiService.cancelPendingEmailChange();
      setProfile((current) => ({
        ...current,
        ...updatedProfile,
        pendingEmail: null,
        pendingEmailSetAt: null,
      }));
      setProfileMessage("Pending email change cancelled.");
      loadProfile().catch(() => {});
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Unable to cancel email change.");
    } finally {
      setCancelingEmail(false);
    }
  };

  const openSwitchOrg = () => {
    if (canSwitchOrganizations) navigate("/switch-org");
  };

  const createOrganization = async () => {
    const name = newOrgName.trim();
    const slug = newOrgSlug.trim();
    if (!name) {
      setOrganizationError("Enter an organization name.");
      return;
    }
    try {
      setCreatingOrganization(true);
      setOrganizationError(null);
      const response = await apiService.createOrganization({
        name,
        ...(slug ? { slug } : {}),
      });
      const nextOrganization = response.organization;
      portal?.addCreatedOrganization(nextOrganization);
      setShowCreateOrg(false);
      setNewOrgName("");
      setNewOrgSlug("");
      await portal?.switchOrganization(nextOrganization.organizationId);
    } catch (error) {
      setOrganizationError(
        error instanceof Error ? error.message : "Unable to create organization."
      );
    } finally {
      setCreatingOrganization(false);
    }
  };

  const profileItems = [
    {
      key: "name",
      title: profile.name || "Not provided",
      description: "Name",
      action: (
        <Button
          variant="secondary"
          size="compact"
          aria-label="Edit name"
          onClick={startEditingName}
        >
          Edit
        </Button>
      ),
    },
    {
      key: "email",
      title: activeEmail || "Not provided",
      description: signInEmailDiffers ? `Email. You still sign in with ${signInEmail}.` : "Email",
      action: (
        <div className={styles.actions}>
          {profile.emailVerified === true ? <Badge tone="success">Verified</Badge> : null}
          {profile.emailVerified === false ? (
            <>
              <Badge tone="warning">Unverified</Badge>
              <Button
                variant="secondary"
                size="compact"
                loading={verifyingEmail}
                onClick={verifyCurrentEmail}
              >
                Verify email
              </Button>
            </>
          ) : null}
          <Button
            variant="secondary"
            size="compact"
            aria-label="Change email"
            onClick={startChangingEmail}
          >
            Change
          </Button>
        </div>
      ),
    },
    ...(profile.pendingEmail
      ? [
          {
            key: "pending-email",
            title: profile.pendingEmail,
            description: `Pending email${
              pendingRequestedAt ? `, requested ${pendingRequestedAt}` : ""
            }. Your current email stays active until you verify this one.`,
            action: (
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={resendPendingEmail}
                  loading={resendingEmail}
                  disabled={cancelingEmail}
                >
                  Resend
                </Button>
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={cancelPendingEmail}
                  loading={cancelingEmail}
                  disabled={resendingEmail}
                >
                  Cancel pending
                </Button>
              </div>
            ),
          },
        ]
      : []),
    {
      key: "user-id",
      title: <Copyable value={sessionData.sub} label="user ID" />,
      description: "User ID",
    },
  ];

  return (
    <UserLayout
      userName={profile.name || sessionData.name}
      userEmail={activeEmail}
      onLogout={onLogout}
    >
      <Page narrow>
        <PageHeader
          title={profile.name || activeEmail || "Your account"}
          description="Manage your account details and organizations."
        />
        {profileError && editingField === null ? <Alert tone="danger">{profileError}</Alert> : null}
        {profileMessage ? <Alert tone="success">{profileMessage}</Alert> : null}

        <Section title="Account details">
          <ItemList items={profileItems} />
        </Section>

        <Section
          title="Organizations"
          actions={
            <>
              {canSwitchOrganizations ? (
                <Button variant="secondary" size="compact" onClick={openSwitchOrg}>
                  Switch
                </Button>
              ) : null}
              <Button
                variant="secondary"
                size="compact"
                icon={<Plus aria-hidden="true" />}
                onClick={() => setShowCreateOrg(true)}
              >
                New organization
              </Button>
            </>
          }
        >
          {organizationsLoading && activeOrganizations.length === 0 ? (
            <LoadingState label="Loading organizations" />
          ) : activeOrganizations.length === 0 ? (
            <EmptyState title="No active organizations">
              Create one, or ask a colleague to invite you.
            </EmptyState>
          ) : (
            <ItemList
              items={activeOrganizations.map((organization) => ({
                key: organization.organizationId,
                icon: <Building2 />,
                title: organization.name,
                description: organization.slug,
                action: (
                  <div className={styles.actions}>
                    {organization.organizationId === currentOrganization?.organizationId ? (
                      <Badge tone="success">Active organization</Badge>
                    ) : null}
                    <Button variant="secondary" size="compact" asChild>
                      <Link
                        to={`/organizations/${encodeURIComponent(organization.organizationId)}`}
                        aria-label={`Open ${organization.name}`}
                      >
                        Open
                      </Link>
                    </Button>
                  </div>
                ),
              }))}
            />
          )}
        </Section>
      </Page>

      <Dialog
        open={editingField === "name"}
        onOpenChange={(open) => {
          if (!open) cancelProfileEdit();
        }}
        title="Edit name"
      >
        <Form onSubmit={saveName}>
          <Field label="Name" error={profileError} required>
            <Input
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              autoComplete="name"
              disabled={savingName}
            />
          </Field>
          <ActionBar>
            <Button variant="secondary" onClick={cancelProfileEdit} disabled={savingName}>
              Cancel
            </Button>
            <Button type="submit" loading={savingName}>
              Save
            </Button>
          </ActionBar>
        </Form>
      </Dialog>

      <Dialog
        open={editingField === "email"}
        onOpenChange={(open) => {
          if (!open) cancelProfileEdit();
        }}
        title="Change email"
        description="Your current email stays active until you verify the new one. You keep using your current sign-in email with your password until you change that password."
      >
        <Form onSubmit={sendEmailChange}>
          <Field label="New email" error={profileError} required>
            <Input
              type="email"
              value={emailDraft}
              onChange={(event) => setEmailDraft(event.target.value)}
              placeholder="new@example.com"
              autoComplete="email"
              disabled={sendingEmail}
            />
          </Field>
          <ActionBar>
            <Button variant="secondary" onClick={cancelProfileEdit} disabled={sendingEmail}>
              Cancel
            </Button>
            <Button type="submit" loading={sendingEmail}>
              Send verification
            </Button>
          </ActionBar>
        </Form>
      </Dialog>

      <Dialog
        open={showCreateOrg}
        onOpenChange={(open) => {
          setShowCreateOrg(open);
          setOrganizationError(null);
        }}
        title="New organization"
        description="You will become its administrator and switch to it straight away."
      >
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void createOrganization();
          }}
        >
          <Field label="Organization name" error={organizationError} required>
            <Input
              value={newOrgName}
              onChange={(event) => setNewOrgName(event.target.value)}
              placeholder="Acme"
              disabled={creatingOrganization}
            />
          </Field>
          <Field label="Slug" hint="Used in addresses. Leave blank to create one." optional>
            <Input
              value={newOrgSlug}
              onChange={(event) =>
                setNewOrgSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              placeholder="acme"
              disabled={creatingOrganization}
            />
          </Field>
          <ActionBar>
            <Button
              variant="secondary"
              onClick={() => {
                setShowCreateOrg(false);
                setOrganizationError(null);
              }}
              disabled={creatingOrganization}
            >
              Cancel
            </Button>
            <Button type="submit" loading={creatingOrganization}>
              Create organization
            </Button>
          </ActionBar>
        </Form>
      </Dialog>
    </UserLayout>
  );
}
