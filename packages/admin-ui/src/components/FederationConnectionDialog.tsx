import {
  ActionBar,
  Alert,
  Button,
  Checkbox,
  Dialog,
  Disclosure,
  Field,
  FieldGrid,
  Form,
  Input,
  PasswordInput,
  RadioCards,
  Textarea,
} from "@DarkAuth/ui";
import { type FormEvent, useState } from "react";
import OrganizationCombobox from "@/components/OrganizationCombobox";
import { errorMessage } from "@/lib/attempt";
import { splitList } from "@/lib/format";
import adminApiService, {
  type FederationConnection,
  type FederationConnectionRequest,
  type FederationPolicyControls,
} from "@/services/api";

const defaultFederationPolicy: FederationPolicyControls = {
  jitProvisioning: true,
  requireScimPreProvisioning: false,
  requirePasswordForZk: false,
  allowPasskeyPrf: true,
  allowTrustedDeviceApproval: true,
  allowNonZkKeySetupBypass: true,
};

const policyFields: Array<{ key: keyof FederationPolicyControls; label: string; hint: string }> = [
  {
    key: "jitProvisioning",
    label: "Create accounts at first sign-in",
    hint: "When off, only people who already have an account can sign in.",
  },
  {
    key: "requireScimPreProvisioning",
    label: "Only allow people added through SCIM",
    hint: "The company directory has to add them first.",
  },
  {
    key: "requirePasswordForZk",
    label: "Require a password for encrypted data",
    hint: "People choose a DarkAuth password to unlock their encrypted data.",
  },
  {
    key: "allowPasskeyPrf",
    label: "Allow passkeys to unlock encrypted data",
    hint: "The passkey has to support it.",
  },
  {
    key: "allowTrustedDeviceApproval",
    label: "Allow approval from a trusted device",
    hint: "People can unlock a new browser from one they already use.",
  },
  {
    key: "allowNonZkKeySetupBypass",
    label: "Skip encryption setup for apps that do not need it",
    hint: "When off, everyone sets up encryption before their first sign-in.",
  },
];

type ConnectionDraft = FederationPolicyControls & {
  name: string;
  organizationId: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  replaceSecret: boolean;
  discoveryUrl: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  userinfoEndpoint: string;
  scopes: string;
  domains: string;
  accountLinkingPolicy: "disabled" | "email_verified";
  enabled: boolean;
  subjectClaim: string;
  emailClaim: string;
  emailVerifiedClaim: string;
  nameClaim: string;
  groupsClaim: string;
  metadata: Record<string, unknown> | undefined;
};

function draftFrom(connection: FederationConnection | null): ConnectionDraft {
  const claims = connection?.claimMapping ?? {};
  return {
    ...defaultFederationPolicy,
    ...(connection?.metadata?.darkauth_policy || {}),
    name: connection?.name ?? "",
    organizationId: connection?.organizationId ?? "",
    issuer: connection?.issuer ?? "",
    clientId: connection?.clientId ?? "",
    clientSecret: "",
    replaceSecret: false,
    discoveryUrl: connection?.discoveryUrl ?? "",
    authorizationEndpoint: connection?.authorizationEndpoint ?? "",
    tokenEndpoint: connection?.tokenEndpoint ?? "",
    jwksUri: connection?.jwksUri ?? "",
    userinfoEndpoint: connection?.userinfoEndpoint ?? "",
    scopes: (connection?.scopes ?? ["openid", "profile", "email"]).join("\n"),
    domains: (connection?.domains ?? []).join("\n"),
    accountLinkingPolicy:
      connection?.accountLinkingPolicy === "disabled" ? "disabled" : "email_verified",
    enabled: connection?.enabled ?? true,
    subjectClaim: String(claims.subject || "sub"),
    emailClaim: String(claims.email || "email"),
    emailVerifiedClaim: String(claims.emailVerified || "email_verified"),
    nameClaim: String(claims.name || "name"),
    groupsClaim: String(claims.groups || "groups"),
    metadata: connection?.metadata,
  };
}

function buildPayload(draft: ConnectionDraft, editing: boolean): FederationConnectionRequest {
  const providerMetadata =
    draft.metadata ||
    (draft.authorizationEndpoint.trim() && draft.tokenEndpoint.trim() && draft.jwksUri.trim()
      ? {
          issuer: draft.issuer.trim(),
          authorization_endpoint: draft.authorizationEndpoint.trim(),
          token_endpoint: draft.tokenEndpoint.trim(),
          jwks_uri: draft.jwksUri.trim(),
          ...(draft.userinfoEndpoint.trim()
            ? { userinfo_endpoint: draft.userinfoEndpoint.trim() }
            : {}),
        }
      : undefined);
  const metadata = providerMetadata
    ? ({
        ...providerMetadata,
        darkauth_policy: Object.fromEntries(policyFields.map(({ key }) => [key, draft[key]])),
      } as FederationConnectionRequest["metadata"])
    : undefined;
  return {
    name: draft.name.trim(),
    organizationId: draft.organizationId || undefined,
    issuer: draft.issuer.trim(),
    clientId: draft.clientId.trim(),
    discoveryUrl: draft.discoveryUrl.trim() || undefined,
    authorizationEndpoint: draft.authorizationEndpoint.trim() || undefined,
    tokenEndpoint: draft.tokenEndpoint.trim() || undefined,
    jwksUri: draft.jwksUri.trim() || undefined,
    userinfoEndpoint: draft.userinfoEndpoint.trim() || null,
    scopes: splitList(draft.scopes),
    domains: splitList(draft.domains),
    accountLinkingPolicy: draft.accountLinkingPolicy,
    enabled: draft.enabled,
    claimMapping: {
      subject: draft.subjectClaim.trim(),
      email: draft.emailClaim.trim(),
      emailVerified: draft.emailVerifiedClaim.trim(),
      name: draft.nameClaim.trim(),
      groups: draft.groupsClaim.trim(),
    },
    metadata,
    ...(!editing || draft.replaceSecret ? { clientSecret: draft.clientSecret.trim() || null } : {}),
  };
}

function missingField(draft: ConnectionDraft, editing: boolean): string | null {
  if (!draft.name.trim()) return "Enter a name.";
  if (!editing && !draft.organizationId) return "Choose an organization.";
  if (!draft.issuer.trim()) return "Enter the issuer address.";
  if (!draft.clientId.trim()) return "Enter the client ID.";
  return null;
}

function ConnectionForm({
  connection,
  onCancel,
  onSaved,
}: {
  connection: FederationConnection | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(() => draftFrom(connection));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "discover" | null>(null);
  const change = (values: Partial<ConnectionDraft>) =>
    setDraft((current) => ({ ...current, ...values }));

  const textField = (
    key: {
      [Key in keyof ConnectionDraft]: ConnectionDraft[Key] extends string ? Key : never;
    }[keyof ConnectionDraft],
    label: string,
    options: { hint?: string; required?: boolean; placeholder?: string; rows?: number } = {}
  ) => {
    const { hint, required, placeholder, rows } = options;
    const control = {
      value: draft[key],
      placeholder,
      disabled: busy === "save",
    };
    return (
      <Field label={label} hint={hint} required={required}>
        {rows ? (
          <Textarea
            {...control}
            rows={rows}
            onChange={(event) => change({ [key]: event.target.value })}
          />
        ) : (
          <Input {...control} onChange={(event) => change({ [key]: event.target.value })} />
        )}
      </Field>
    );
  };

  const discover = async () => {
    setBusy("discover");
    setError(null);
    try {
      const metadata = await adminApiService.discoverFederationOidc(draft.issuer.trim());
      const supported = ["openid", "profile", "email"].filter((scope) =>
        metadata.scopes_supported?.includes(scope)
      );
      change({
        issuer: metadata.issuer,
        discoveryUrl: `${metadata.issuer}/.well-known/openid-configuration`,
        authorizationEndpoint: metadata.authorization_endpoint,
        tokenEndpoint: metadata.token_endpoint,
        jwksUri: metadata.jwks_uri,
        userinfoEndpoint: metadata.userinfo_endpoint || "",
        metadata: { ...metadata },
        ...(supported.length > 0 ? { scopes: supported.join("\n") } : {}),
      });
    } catch (discoverError) {
      setError(errorMessage(discoverError));
    } finally {
      setBusy(null);
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const missing = missingField(draft, !!connection);
    setError(missing);
    if (missing) return;
    setBusy("save");
    try {
      const payload = buildPayload(draft, !!connection);
      if (connection) await adminApiService.updateFederationConnection(connection.id, payload);
      else await adminApiService.createFederationConnection(payload);
      onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Form onSubmit={save}>
      {error && <Alert tone="danger">{error}</Alert>}
      <FieldGrid>
        {textField("name", "Name", { required: true, placeholder: "Acme Entra ID" })}
        <Field label="Organization" required={!connection}>
          <OrganizationCombobox
            value={draft.organizationId}
            onValueChange={(organizationId) => change({ organizationId })}
          />
        </Field>
      </FieldGrid>
      {textField("issuer", "Issuer", {
        required: true,
        hint: "The address of the identity provider",
        placeholder: "https://login.example.com",
      })}
      <ActionBar>
        <Button
          variant="secondary"
          onClick={discover}
          loading={busy === "discover"}
          disabled={!draft.issuer.trim() || busy === "save"}
        >
          Look up its settings
        </Button>
      </ActionBar>
      {textField("clientId", "Client ID", { required: true })}
      {connection && (
        <Checkbox
          label={connection.hasClientSecret ? "Replace the client secret" : "Add a client secret"}
          hint={connection.hasClientSecret ? "The saved secret is never shown." : undefined}
          checked={draft.replaceSecret}
          onCheckedChange={(replaceSecret) => change({ replaceSecret })}
        />
      )}
      {(!connection || draft.replaceSecret) && (
        <Field label="Client secret">
          <PasswordInput
            value={draft.clientSecret}
            onChange={(event) => change({ clientSecret: event.target.value })}
            autoComplete="new-password"
            disabled={busy === "save"}
          />
        </Field>
      )}
      {textField("domains", "Email domains", {
        rows: 2,
        placeholder: "example.com",
        hint: "People with these addresses are sent to this provider. One per line.",
      })}
      <Checkbox
        label="Enabled"
        hint="People can sign in with this provider."
        checked={draft.enabled}
        onCheckedChange={(enabled) => change({ enabled })}
      />
      <Disclosure
        title="Accounts and encryption"
        description="Who can sign in and how they unlock encrypted data"
      >
        <RadioCards
          label="When an account with the same email already exists"
          value={draft.accountLinkingPolicy}
          onValueChange={(accountLinkingPolicy) => change({ accountLinkingPolicy })}
          options={[
            {
              value: "email_verified",
              label: "Connect it",
              hint: "Only if the provider says the email address is verified.",
            },
            { value: "disabled", label: "Do not connect it" },
          ]}
        />
        {policyFields.map((policy) => (
          <Checkbox
            key={policy.key}
            label={policy.label}
            hint={policy.hint}
            checked={!!draft[policy.key]}
            onCheckedChange={(checked) => change({ [policy.key]: checked })}
          />
        ))}
      </Disclosure>
      <Disclosure title="Endpoints" description="Filled in when you look up the settings">
        {textField("discoveryUrl", "Discovery URL")}
        {textField("authorizationEndpoint", "Authorization endpoint")}
        {textField("tokenEndpoint", "Token endpoint")}
        {textField("jwksUri", "JWKS URI")}
        {textField("userinfoEndpoint", "UserInfo endpoint")}
      </Disclosure>
      <Disclosure title="Scopes and claims" description="How the provider describes each person">
        {textField("scopes", "Scopes", { rows: 3, hint: "One per line" })}
        <FieldGrid>
          {textField("subjectClaim", "ID claim")}
          {textField("emailClaim", "Email claim")}
          {textField("emailVerifiedClaim", "Email verified claim")}
          {textField("nameClaim", "Name claim")}
          {textField("groupsClaim", "Groups claim")}
        </FieldGrid>
      </Disclosure>
      <ActionBar>
        <Button variant="secondary" onClick={onCancel} disabled={busy === "save"}>
          Cancel
        </Button>
        <Button type="submit" loading={busy === "save"} disabled={busy === "discover"}>
          {connection ? "Save changes" : "Create connection"}
        </Button>
      </ActionBar>
    </Form>
  );
}

export default function FederationConnectionDialog({
  open,
  connection,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  connection: FederationConnection | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={connection ? "Edit connection" : "New connection"}
      description="Works with any provider that supports OpenID Connect."
    >
      <ConnectionForm
        connection={connection}
        onCancel={() => onOpenChange(false)}
        onSaved={onSaved}
      />
    </Dialog>
  );
}
