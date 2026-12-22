import {
  ActionBar,
  Alert,
  Badge,
  Button,
  Checkbox,
  Copyable,
  DataTable,
  DetailList,
  Field,
  FieldGrid,
  Form,
  Input,
  Page,
  PageHeader,
  Section,
  useConfirm,
} from "@DarkAuth/ui";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import BackLink from "@/components/BackLink";
import PageStatus from "@/components/PageStatus";
import TemporaryPasswordDialog, {
  type TemporaryPasswordTarget,
} from "@/components/TemporaryPasswordDialog";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import { formatDateTime } from "@/lib/format";
import adminApiService, { type UserKeyStatus } from "@/services/api";
import { setUserPassword } from "@/services/passwords";

const keyStates: Record<UserKeyStatus["keyState"], string> = {
  none: "Not set up",
  locked: "Set up and locked",
  unlocked: "Unlocked",
  setup_required: "Setup needed",
  recovery_required: "Recovery needed",
};

const unlockMethods: Record<string, string> = {
  password: "Password",
  passkey_prf: "Passkey",
  trusted_device: "Trusted device",
  recovery: "Recovery key",
};

const statusColumn = {
  key: "status",
  header: "Status",
  cell: (row: { revokedAt?: string | null }) =>
    row.revokedAt ? <Badge>Revoked</Badge> : <Badge tone="success">Active</Badge>,
};

const dateColumns = [
  {
    key: "createdAt",
    header: "Created",
    secondary: true,
    cell: (row: { createdAt: string }) => formatDateTime(row.createdAt),
  },
  {
    key: "lastUsedAt",
    header: "Last used",
    cell: (row: { lastUsedAt?: string | null }) => formatDateTime(row.lastUsedAt),
  },
];

const back = <BackLink to="/users">Users</BackLink>;

export default function UserEdit() {
  const { sub = "" } = useParams<{ sub: string }>();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<TemporaryPasswordTarget | null>(null);

  const load = useCallback(async () => {
    const [user, twoFactor, keyStatus] = await Promise.all([
      adminApiService.getUser(sub),
      adminApiService.getUserOtpStatus(sub).catch(() => null),
      adminApiService.getUserKeyStatus(sub).catch(() => null),
    ]);
    return { user, twoFactor, keyStatus };
  }, [sub]);
  const { data, error, reload } = useResource(load);
  const savedUser = data?.user;

  useEffect(() => {
    if (!savedUser) return;
    setEmail(savedUser.email);
    setName(savedUser.name || "");
    setEmailVerified(!!savedUser.emailVerifiedAt);
  }, [savedUser]);

  if (!data) return <PageStatus title="User" back={back} error={error} onRetry={reload} />;
  const { user, twoFactor, keyStatus } = data;

  const run = async (action: () => Promise<unknown>, success: string, failure: string) => {
    setSubmitting(true);
    if (await attempt(action, { success, failure })) await reload();
    setSubmitting(false);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(
      () => adminApiService.updateUser(sub, { email, name: name || null, emailVerified }),
      "User saved",
      "Unable to save user"
    );
  };

  const turnOffTwoFactor = async () => {
    const confirmed = await confirm({
      title: `Turn off two-factor for ${user.email}?`,
      description: "They can sign in without a code until they set it up again.",
      confirmLabel: "Turn off two-factor",
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () => adminApiService.deleteUserOtp(sub),
      "Two-factor turned off",
      "Unable to turn off two-factor"
    );
  };

  const revokeEnvelope = async (envelopeId: string, method: string) => {
    const confirmed = await confirm({
      title: `Revoke ${method.toLowerCase()} unlock?`,
      description:
        "They can no longer use it to reach their encrypted data. If it is their only way in, that data is lost.",
      confirmLabel: "Revoke",
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () => adminApiService.revokeUserKeyEnvelope(sub, envelopeId),
      "Unlock method revoked",
      "Unable to revoke unlock method"
    );
  };

  const revokeTrustedDevice = async (deviceId: string, device: string) => {
    const confirmed = await confirm({
      title: `Revoke ${device}?`,
      description: "That device can no longer unlock their encrypted data.",
      confirmLabel: "Revoke device",
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () => adminApiService.revokeUserTrustedDevice(sub, deviceId),
      "Device revoked",
      "Unable to revoke device"
    );
  };

  const deleteUser = async () => {
    const confirmed = await confirm({
      title: `Delete ${user.email}?`,
      description: "Their account and encrypted access are removed. This cannot be undone.",
      confirmLabel: "Delete user",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteUser(sub), {
      success: "User deleted",
      failure: "Unable to delete user",
    });
    if (deleted) navigate("/users");
  };

  return (
    <Page>
      <PageHeader
        back={back}
        title={user.name || user.email}
        description={user.name ? user.email : undefined}
      />
      {user.passwordResetRequired && (
        <Alert tone="warning">They must choose a new password when they next sign in.</Alert>
      )}
      <Section title="Details">
        <Form onSubmit={save}>
          <FieldGrid>
            <Field label="Email" required>
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
              />
            </Field>
            <Field label="Name" optional>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={submitting}
              />
            </Field>
          </FieldGrid>
          <Checkbox
            label="Email address is verified"
            checked={emailVerified}
            disabled={submitting}
            onCheckedChange={setEmailVerified}
          />
          <DetailList
            items={[
              { label: "User ID", value: <Copyable value={user.sub} label="user ID" /> },
              { label: "Created", value: formatDateTime(user.createdAt) },
              { label: "Last active", value: formatDateTime(user.lastActivityAt) },
            ]}
          />
          <ActionBar>
            <Button type="submit" loading={submitting} disabled={!email.trim()}>
              Save changes
            </Button>
          </ActionBar>
        </Form>
      </Section>
      <Section title="Password">
        <ActionBar>
          <Button
            variant="secondary"
            onClick={() =>
              setPasswordTarget({
                name: user.email,
                setPassword: (password) => setUserPassword(sub, password),
              })
            }
          >
            Set temporary password
          </Button>
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() =>
              void run(
                () => adminApiService.sendUserPasswordResetEmail(sub),
                "Password reset email sent",
                "Unable to send the email"
              )
            }
          >
            Email a reset link
          </Button>
        </ActionBar>
      </Section>
      <Section
        title="Two-factor authentication"
        description={
          twoFactor
            ? twoFactor.enabled
              ? `On. Last used: ${formatDateTime(twoFactor.last_used_at)}`
              : "Off. They can turn it on from their security settings."
            : "The status could not be loaded."
        }
        actions={
          twoFactor?.enabled && (
            <>
              <Button
                variant="secondary"
                disabled={submitting}
                onClick={() =>
                  void run(
                    () => adminApiService.unlockUserOtp(sub),
                    "Two-factor unlocked",
                    "Unable to unlock two-factor"
                  )
                }
              >
                Unlock
              </Button>
              <Button variant="danger" disabled={submitting} onClick={turnOffTwoFactor}>
                Turn off
              </Button>
            </>
          )
        }
      />
      {keyStatus ? (
        <>
          <Section
            title="Encryption keys"
            description={`${keyStates[keyStatus.keyState] ?? keyStatus.keyState}. These are the ways they can unlock their encrypted data.`}
            flush
          >
            <DataTable
              label="Unlock methods"
              rows={keyStatus.envelopes}
              rowKey={(envelope) => envelope.envelopeId}
              columns={[
                {
                  key: "type",
                  header: "Unlock with",
                  cell: (envelope) => unlockMethods[envelope.type] ?? envelope.type,
                },
                statusColumn,
                ...dateColumns,
              ]}
              actions={(envelope) =>
                envelope.revokedAt ? null : (
                  <Button
                    variant="secondary"
                    size="compact"
                    disabled={submitting}
                    onClick={() =>
                      void revokeEnvelope(
                        envelope.envelopeId,
                        unlockMethods[envelope.type] ?? envelope.type
                      )
                    }
                  >
                    Revoke
                  </Button>
                )
              }
              empty="No unlock methods yet."
            />
          </Section>
          <Section title="Trusted devices" flush>
            <DataTable
              label="Trusted devices"
              rows={keyStatus.trustedDevices}
              rowKey={(device) => device.deviceId}
              columns={[
                {
                  key: "name",
                  header: "Device",
                  cell: (device) => device.name || "Unnamed device",
                },
                statusColumn,
                ...dateColumns,
              ]}
              actions={(device) =>
                device.revokedAt ? null : (
                  <Button
                    variant="secondary"
                    size="compact"
                    disabled={submitting}
                    onClick={() =>
                      void revokeTrustedDevice(device.deviceId, device.name || "this device")
                    }
                  >
                    Revoke
                  </Button>
                )
              }
              empty="No trusted devices yet."
            />
          </Section>
        </>
      ) : (
        <Section title="Encryption keys">
          <Alert tone="warning">Their encryption key status could not be loaded.</Alert>
        </Section>
      )}
      <Section
        title="Delete user"
        description="Removes their account and encrypted access for good."
        actions={
          <Button variant="danger" onClick={deleteUser}>
            Delete user
          </Button>
        }
      />
      <TemporaryPasswordDialog
        target={passwordTarget}
        onClose={() => {
          setPasswordTarget(null);
          void reload();
        }}
      />
    </Page>
  );
}
