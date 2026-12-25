import {
  ActionBar,
  Alert,
  Button,
  Checkbox,
  Copyable,
  DetailList,
  Dialog,
  Field,
  FieldGrid,
  FileInput,
  Form,
  IconButton,
  Input,
  Page,
  PageHeader,
  RadioCards,
  Section,
  SegmentedControl,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { Plus, X } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import AuthenticationPolicyField from "@/components/AuthenticationPolicyField";
import BackLink from "@/components/BackLink";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt, errorMessage } from "@/lib/attempt";
import { type EncodedFile, encodeFile } from "@/lib/files";
import { formatDuration, splitList } from "@/lib/format";
import { slugify } from "@/lib/slug";
import adminApiService, { type Client, resolveAuthenticationPolicy } from "@/services/api";
import styles from "./ClientEdit.module.css";

type ScopeRow = { id: string; key: string; description: string };

const tabs = [
  { value: "basics", label: "Basics" },
  { value: "sign-in", label: "Sign-in" },
  { value: "dashboard", label: "App launcher" },
  { value: "encryption", label: "Encryption" },
  { value: "advanced", label: "Advanced" },
];

const defaultIcons = { letter: "D", emoji: "🚀" };

let nextScopeId = 0;

function scopeRow(key = "", description = ""): ScopeRow {
  nextScopeId += 1;
  return { id: `scope-${nextScopeId}`, key, description };
}

function deliveredKeyKindFor(version: Client["keyDeliveryVersion"]): Client["deliveredKeyKind"] {
  return version === "v1-drk" ? "root_key" : "client_app_key";
}

function draftFrom(client: Client | null) {
  return {
    clientId: client?.clientId ?? "",
    name: client?.name ?? "",
    type: client?.type ?? "public",
    requirePkce: client?.requirePkce ?? true,
    zkDelivery: client?.zkDelivery ?? "none",
    zkRequired: client?.zkRequired ?? false,
    keyDeliveryVersion: client?.keyDeliveryVersion || "v2",
    clientKeyScope: client?.clientKeyScope || "organization",
    requireOrganizationSelection: client?.requireOrganizationSelection ?? true,
    rememberConsent: client?.rememberConsent ?? true,
    authenticationPolicy: resolveAuthenticationPolicy(
      client?.authenticationPolicy,
      client?.requireTwoFactor
    ),
    showOnUserDashboard: client?.showOnUserDashboard ?? false,
    dashboardAutoLogin: client?.dashboardAutoLogin ?? false,
    dashboardPosition: String(client?.dashboardPosition ?? 0),
    appUrl: client?.appUrl ?? "",
    dashboardIconMode: client?.dashboardIconMode || ("letter" as const),
    dashboardIconEmoji: client?.dashboardIconEmoji ?? "",
    dashboardIconLetter: client?.dashboardIconLetter ?? "",
    dashboardIconUpload: null as EncodedFile | null,
    redirectUris: client?.redirectUris.join("\n") ?? "",
    postLogoutRedirectUris: client?.postLogoutRedirectUris.join("\n") ?? "",
    grantTypes: client?.grantTypes.join("\n") ?? "authorization_code",
    responseTypes: client?.responseTypes.join("\n") ?? "code",
    scopes: client
      ? client.scopes.map((scope) => scopeRow(scope.key, scope.description))
      : [
          scopeRow("openid", "Authenticate you"),
          scopeRow("profile", "Access your profile information"),
        ],
    allowedZkOrigins: client?.allowedZkOrigins.join("\n") ?? "",
    allowedJweAlgs: client?.allowedJweAlgs.join("\n") ?? "",
    allowedJweEncs: client?.allowedJweEncs.join("\n") ?? "",
    idTokenLifetimeSeconds: String(client?.idTokenLifetimeSeconds || ""),
    accessTokenLifetimeSeconds: String(client?.accessTokenLifetimeSeconds || ""),
    refreshTokenLifetimeSeconds: String(client?.refreshTokenLifetimeSeconds || ""),
  };
}

type ClientDraft = ReturnType<typeof draftFrom>;

function payloadFrom(draft: ClientDraft) {
  const { dashboardIconMode: iconMode } = draft;
  return {
    clientId: draft.clientId.trim(),
    name: draft.name.trim(),
    type: draft.type,
    tokenEndpointAuthMethod:
      draft.type === "public" ? ("none" as const) : ("client_secret_basic" as const),
    requirePkce: draft.requirePkce,
    zkDelivery: draft.zkDelivery,
    zkRequired: draft.zkRequired,
    keyDeliveryVersion: draft.keyDeliveryVersion,
    deliveredKeyKind: deliveredKeyKindFor(draft.keyDeliveryVersion),
    clientKeyScope: draft.clientKeyScope,
    requireOrganizationSelection: draft.requireOrganizationSelection,
    rememberConsent: draft.rememberConsent,
    authenticationPolicy: draft.authenticationPolicy,
    showOnUserDashboard: draft.showOnUserDashboard,
    dashboardAutoLogin: draft.dashboardAutoLogin,
    dashboardPosition: Number(draft.dashboardPosition || "0"),
    appUrl: draft.appUrl.trim(),
    dashboardIconMode: iconMode,
    dashboardIconEmoji:
      iconMode === "emoji" ? draft.dashboardIconEmoji.trim() || defaultIcons.emoji : undefined,
    dashboardIconLetter:
      iconMode === "letter" ? draft.dashboardIconLetter.trim() || defaultIcons.letter : undefined,
    dashboardIconUpload: iconMode === "upload" ? draft.dashboardIconUpload || undefined : undefined,
    redirectUris: splitList(draft.redirectUris),
    postLogoutRedirectUris: splitList(draft.postLogoutRedirectUris),
    grantTypes: splitList(draft.grantTypes),
    responseTypes: splitList(draft.responseTypes),
    scopes: draft.scopes
      .map((scope) => ({
        key: scope.key.trim(),
        description: scope.description.trim() || undefined,
      }))
      .filter((scope) => scope.key),
    allowedZkOrigins: splitList(draft.allowedZkOrigins),
    allowedJweAlgs: splitList(draft.allowedJweAlgs),
    allowedJweEncs: splitList(draft.allowedJweEncs),
    idTokenLifetimeSeconds: Number(draft.idTokenLifetimeSeconds) || undefined,
    accessTokenLifetimeSeconds: Number(draft.accessTokenLifetimeSeconds) || undefined,
    refreshTokenLifetimeSeconds: Number(draft.refreshTokenLifetimeSeconds) || undefined,
  };
}

function lifetimeHint(value: string) {
  return Number(value) > 0 ? formatDuration(Number(value)) : "Uses the server default";
}

const back = <BackLink to="/clients">Clients</BackLink>;

export default function ClientEdit({ mode = "edit" }: { mode?: "create" | "edit" }) {
  const creating = mode === "create";
  const { clientId = "" } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const [draft, setDraft] = useState(() => draftFrom(null));
  const [clientIdEdited, setClientIdEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ clientId: string; value: string } | null>(null);

  const load = useCallback(async () => {
    if (creating) return null;
    const client = (await adminApiService.getClients()).find((item) => item.clientId === clientId);
    if (!client) throw new Error("Client not found");
    return client;
  }, [clientId, creating]);
  const { data: client, error, reload } = useResource(load);

  useEffect(() => {
    setDraft(draftFrom(client));
  }, [client]);

  if (!creating && !client) {
    return <PageStatus title="Client" back={back} error={error} onRetry={reload} />;
  }

  const change = (values: Partial<ClientDraft>) =>
    setDraft((current) => ({ ...current, ...values }));
  const changeScope = (id: string, values: Partial<ScopeRow>) =>
    change({
      scopes: draft.scopes.map((scope) => (scope.id === id ? { ...scope, ...values } : scope)),
    });

  const requestedTab = searchParams.get("tab");
  const activeTab = tabs.find((tab) => tab.value === requestedTab)?.value ?? "basics";
  const setActiveTab = (value: string) =>
    setSearchParams(value === "basics" ? {} : { tab: value }, { replace: true });

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.clientId.trim()) {
      setFormError(draft.name.trim() ? "Enter a client ID." : "Enter a name.");
      setActiveTab("basics");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const payload = payloadFrom(draft);
    try {
      if (creating) {
        const created = await adminApiService.createClient({
          ...payload,
          appUrl: payload.appUrl || undefined,
        });
        toast({ title: "Client created", tone: "success" });
        if (created.clientSecret) {
          setSecret({ clientId: created.clientId, value: created.clientSecret });
        } else {
          navigate(`/clients/${encodeURIComponent(created.clientId)}`);
        }
      } else {
        const savedPolicy = resolveAuthenticationPolicy(
          client?.authenticationPolicy,
          client?.requireTwoFactor
        );
        await adminApiService.updateClient(clientId, {
          ...payload,
          authenticationPolicy:
            payload.authenticationPolicy === savedPolicy ? undefined : payload.authenticationPolicy,
        });
        await reload();
        toast({ title: "Client saved", tone: "success" });
      }
    } catch (saveError) {
      setFormError(errorMessage(saveError));
    } finally {
      setSubmitting(false);
    }
  };

  const rotateSecret = async () => {
    const confirmed = await confirm({
      title: "Make a new client secret?",
      description: "The current secret stops working straight away. Update the app right after.",
      confirmLabel: "Make new secret",
      danger: true,
    });
    if (!confirmed) return;
    await attempt(
      async () => {
        const rotated = await adminApiService.rotateClientSecret(clientId);
        if (rotated.clientSecret) setSecret({ clientId, value: rotated.clientSecret });
      },
      { failure: "Unable to make a new secret" }
    );
  };

  const deleteClient = async () => {
    const confirmed = await confirm({
      title: `Delete ${client?.name}?`,
      description: "People can no longer sign in to this app through DarkAuth.",
      confirmLabel: "Delete client",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteClient(clientId), {
      success: "Client deleted",
      failure: "Unable to delete client",
    });
    if (deleted) navigate("/clients");
  };

  const closeSecret = () => {
    const created = creating && secret;
    setSecret(null);
    if (created) navigate(`/clients/${encodeURIComponent(created.clientId)}`);
  };

  const encrypted = draft.zkDelivery !== "none";
  const iconUrl = draft.dashboardIconUpload
    ? `data:${draft.dashboardIconUpload.mimeType};base64,${draft.dashboardIconUpload.data}`
    : client?.dashboardIconMode === "upload"
      ? `/api/client-icons/${encodeURIComponent(clientId)}`
      : null;

  return (
    <Page>
      <PageHeader
        back={back}
        title={creating ? "New client" : client?.name}
        description={creating ? "Connect an app that signs people in with DarkAuth." : clientId}
      />
      <Form onSubmit={save}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList aria-label="Client settings">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="basics">
            <Section title="App">
              <FieldGrid>
                <Field label="Name" hint="People see this when they sign in" required>
                  <Input
                    value={draft.name}
                    onChange={(event) =>
                      change({
                        name: event.target.value,
                        ...(creating && !clientIdEdited
                          ? { clientId: slugify(event.target.value) }
                          : {}),
                      })
                    }
                    disabled={submitting}
                    placeholder="Acme Notes"
                  />
                </Field>
                <Field
                  label="Client ID"
                  hint={
                    creating
                      ? "The app sends this. It cannot be changed later."
                      : "Cannot be changed"
                  }
                  required={creating}
                >
                  <Input
                    value={draft.clientId}
                    onChange={(event) => {
                      setClientIdEdited(true);
                      change({ clientId: event.target.value });
                    }}
                    readOnly={!creating}
                    disabled={submitting}
                    placeholder="acme-notes"
                  />
                </Field>
              </FieldGrid>
              <RadioCards
                label="Type"
                value={draft.type}
                onValueChange={(type) => change({ type })}
                options={[
                  {
                    value: "public",
                    label: "Public",
                    hint: "Runs in a browser or on a device, so it cannot keep a secret.",
                  },
                  {
                    value: "confidential",
                    label: "Confidential",
                    hint: "Runs on a server and proves itself with a client secret.",
                  },
                ]}
              />
              <Field
                label="Redirect URIs"
                hint="Where people return after signing in. One per line, and an exact match, except that http://127.0.0.1 and http://[::1] accept any port. People approve the app every time when it returns to their own device."
              >
                <Textarea
                  rows={3}
                  value={draft.redirectUris}
                  onChange={(event) => change({ redirectUris: event.target.value })}
                  disabled={submitting}
                  placeholder="https://app.example.com/callback"
                />
              </Field>
            </Section>
            {client?.type === "confidential" && (
              <Section
                title="Client secret"
                description="The secret is only shown when it is made. Make a new one if it was lost or leaked."
                actions={
                  <Button variant="secondary" onClick={rotateSecret} disabled={submitting}>
                    Make new secret
                  </Button>
                }
              />
            )}
          </TabsContent>

          <TabsContent value="sign-in">
            <Section title="Signing in">
              <Checkbox
                label="Ask which organization to use"
                hint="Turn off for apps that do not work with organizations."
                checked={draft.requireOrganizationSelection}
                disabled={submitting}
                onCheckedChange={(requireOrganizationSelection) =>
                  change({ requireOrganizationSelection })
                }
              />
              <Checkbox
                label="Remember approval"
                hint="People approve the app once, then go straight back to it next time."
                checked={draft.rememberConsent}
                disabled={submitting}
                onCheckedChange={(rememberConsent) => change({ rememberConsent })}
              />
              <AuthenticationPolicyField
                value={draft.authenticationPolicy}
                onChange={(authenticationPolicy) => change({ authenticationPolicy })}
                disabled={submitting}
              />
              <Checkbox
                label="Require PKCE"
                hint="Protects the sign-in code from being stolen. Leave on unless the app cannot support it."
                checked={draft.requirePkce}
                disabled={submitting}
                onCheckedChange={(requirePkce) => change({ requirePkce })}
              />
              <Field
                label="Sign-out redirect URIs"
                hint="Where people may return after signing out. One per line."
                optional
              >
                <Textarea
                  rows={3}
                  value={draft.postLogoutRedirectUris}
                  onChange={(event) => change({ postLogoutRedirectUris: event.target.value })}
                  disabled={submitting}
                  placeholder="https://app.example.com"
                />
              </Field>
            </Section>
            <Section
              title="Scopes"
              description="What the app may ask for. People see the description when they approve."
              actions={
                <Button
                  variant="secondary"
                  size="compact"
                  icon={<Plus aria-hidden="true" />}
                  onClick={() => change({ scopes: [...draft.scopes, scopeRow()] })}
                >
                  Add scope
                </Button>
              }
            >
              <ul className={styles.scopes}>
                {draft.scopes.map((scope, index) => (
                  <li key={scope.id}>
                    <Input
                      aria-label={`Scope ${index + 1}`}
                      value={scope.key}
                      onChange={(event) => changeScope(scope.id, { key: event.target.value })}
                      placeholder="openid"
                    />
                    <Input
                      aria-label={`Scope ${index + 1} description`}
                      value={scope.description}
                      onChange={(event) =>
                        changeScope(scope.id, { description: event.target.value })
                      }
                      placeholder="Read your email address"
                    />
                    <IconButton
                      label={`Remove scope ${scope.key || index + 1}`}
                      onClick={() =>
                        change({ scopes: draft.scopes.filter((item) => item.id !== scope.id) })
                      }
                    >
                      <X aria-hidden="true" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </Section>
          </TabsContent>

          <TabsContent value="dashboard">
            <Section title="App launcher" description="How the app looks on each user's Apps page.">
              <Checkbox
                label="Show on the Apps page"
                checked={draft.showOnUserDashboard}
                disabled={submitting}
                onCheckedChange={(showOnUserDashboard) => change({ showOnUserDashboard })}
              />
              <FieldGrid>
                <Field label="App address" hint="Opens when people choose the app" optional>
                  <Input
                    type="url"
                    value={draft.appUrl}
                    onChange={(event) => change({ appUrl: event.target.value })}
                    disabled={submitting}
                    placeholder="https://app.example.com"
                  />
                </Field>
                <Field label="Position" hint="Lower numbers come first">
                  <Input
                    type="number"
                    min={0}
                    value={draft.dashboardPosition}
                    onChange={(event) => change({ dashboardPosition: event.target.value })}
                    disabled={submitting}
                  />
                </Field>
              </FieldGrid>
              <Checkbox
                label="Sign in as the app opens"
                hint={
                  <>
                    Adds <code>darkauth_login=1</code> to the address. The app has to support it.
                  </>
                }
                checked={draft.dashboardAutoLogin}
                disabled={submitting}
                onCheckedChange={(dashboardAutoLogin) => change({ dashboardAutoLogin })}
              />
            </Section>
            <Section title="Icon">
              <div className={styles.icon}>
                <SegmentedControl
                  label="Icon type"
                  value={draft.dashboardIconMode}
                  onValueChange={(dashboardIconMode) => change({ dashboardIconMode })}
                  options={[
                    { value: "letter", label: "Letter" },
                    { value: "emoji", label: "Emoji" },
                    { value: "upload", label: "Image" },
                  ]}
                />
                {draft.dashboardIconMode === "letter" && (
                  <Input
                    aria-label="Letter"
                    value={draft.dashboardIconLetter}
                    onChange={(event) => change({ dashboardIconLetter: event.target.value })}
                    placeholder={defaultIcons.letter}
                    maxLength={2}
                  />
                )}
                {draft.dashboardIconMode === "emoji" && (
                  <Input
                    aria-label="Emoji"
                    value={draft.dashboardIconEmoji}
                    onChange={(event) => change({ dashboardIconEmoji: event.target.value })}
                    placeholder={defaultIcons.emoji}
                    maxLength={16}
                  />
                )}
                {draft.dashboardIconMode === "upload" && (
                  <>
                    {iconUrl && <img src={iconUrl} alt="App icon" />}
                    <FileInput
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onFile={(file) =>
                        void attempt(
                          async () => change({ dashboardIconUpload: await encodeFile(file) }),
                          { failure: "Unable to use this image" }
                        )
                      }
                    >
                      Choose image
                    </FileInput>
                  </>
                )}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="encryption">
            <Section
              title="Encrypted app keys"
              description="Gives the app a key only the user can unlock, so it can encrypt data that DarkAuth cannot read."
            >
              <Checkbox
                label="Send an encrypted app key"
                checked={encrypted}
                disabled={submitting}
                onCheckedChange={(checked) =>
                  change(
                    checked
                      ? { zkDelivery: "fragment-jwe" }
                      : { zkDelivery: "none", zkRequired: false }
                  )
                }
              />
              {encrypted && (
                <>
                  <Checkbox
                    label="Refuse sign-in without a key"
                    hint="Only for apps that always ask for one."
                    checked={draft.zkRequired}
                    disabled={submitting}
                    onCheckedChange={(zkRequired) => change({ zkRequired })}
                  />
                  <RadioCards
                    label="Key type"
                    value={draft.keyDeliveryVersion}
                    onValueChange={(keyDeliveryVersion) => change({ keyDeliveryVersion })}
                    options={[
                      {
                        value: "v2",
                        label: "App key (v2)",
                        hint: "The app gets its own key and never sees the user's main key.",
                      },
                      {
                        value: "v1-drk",
                        label: "Main key (v1, older)",
                        hint: "The app gets the user's main key. Move the app to v2 when you can.",
                      },
                    ]}
                  />
                  <RadioCards
                    label="One key for each"
                    value={draft.clientKeyScope}
                    onValueChange={(clientKeyScope) => change({ clientKeyScope })}
                    options={[
                      {
                        value: "organization",
                        label: "Organization",
                        hint: "A user gets a different key in every organization.",
                      },
                      {
                        value: "account",
                        label: "Account",
                        hint: "A user has the same key everywhere.",
                      },
                    ]}
                  />
                  <Field
                    label="Allowed origins"
                    hint="Sites that may ask for a key. One per line, with https://"
                  >
                    <Textarea
                      rows={3}
                      value={draft.allowedZkOrigins}
                      onChange={(event) => change({ allowedZkOrigins: event.target.value })}
                      disabled={submitting}
                      placeholder="https://app.example.com"
                    />
                  </Field>
                  <FieldGrid>
                    <Field label="Key algorithms" hint="For example ECDH-ES" optional>
                      <Textarea
                        rows={2}
                        value={draft.allowedJweAlgs}
                        onChange={(event) => change({ allowedJweAlgs: event.target.value })}
                        disabled={submitting}
                      />
                    </Field>
                    <Field label="Content encryption" hint="For example A256GCM" optional>
                      <Textarea
                        rows={2}
                        value={draft.allowedJweEncs}
                        onChange={(event) => change({ allowedJweEncs: event.target.value })}
                        disabled={submitting}
                      />
                    </Field>
                  </FieldGrid>
                </>
              )}
            </Section>
          </TabsContent>

          <TabsContent value="advanced">
            <Section title="How long tokens last" description="In seconds.">
              <FieldGrid>
                <Field label="ID token" hint={lifetimeHint(draft.idTokenLifetimeSeconds)} optional>
                  <Input
                    type="number"
                    min={60}
                    value={draft.idTokenLifetimeSeconds}
                    onChange={(event) => change({ idTokenLifetimeSeconds: event.target.value })}
                    disabled={submitting}
                  />
                </Field>
                <Field
                  label="Access token"
                  hint={lifetimeHint(draft.accessTokenLifetimeSeconds)}
                  optional
                >
                  <Input
                    type="number"
                    min={60}
                    value={draft.accessTokenLifetimeSeconds}
                    onChange={(event) => change({ accessTokenLifetimeSeconds: event.target.value })}
                    disabled={submitting}
                  />
                </Field>
                <Field
                  label="Refresh token"
                  hint={lifetimeHint(draft.refreshTokenLifetimeSeconds)}
                  optional
                >
                  <Input
                    type="number"
                    min={300}
                    value={draft.refreshTokenLifetimeSeconds}
                    onChange={(event) =>
                      change({ refreshTokenLifetimeSeconds: event.target.value })
                    }
                    disabled={submitting}
                  />
                </Field>
              </FieldGrid>
            </Section>
            <Section title="OAuth">
              <FieldGrid>
                <Field label="Grant types" hint="One per line">
                  <Textarea
                    rows={3}
                    value={draft.grantTypes}
                    onChange={(event) => change({ grantTypes: event.target.value })}
                    disabled={submitting}
                  />
                </Field>
                <Field label="Response types" hint="One per line">
                  <Textarea
                    rows={3}
                    value={draft.responseTypes}
                    onChange={(event) => change({ responseTypes: event.target.value })}
                    disabled={submitting}
                  />
                </Field>
              </FieldGrid>
            </Section>
            {!creating && (
              <Section
                title="Delete client"
                description="People can no longer sign in to this app through DarkAuth."
                actions={
                  <Button variant="danger" onClick={deleteClient} disabled={submitting}>
                    Delete client
                  </Button>
                }
              />
            )}
          </TabsContent>
        </Tabs>
        <ActionBar sticky>
          <Button variant="secondary" asChild>
            <Link to="/clients">Cancel</Link>
          </Button>
          <Button type="submit" loading={submitting}>
            {creating ? "Create client" : "Save changes"}
          </Button>
        </ActionBar>
      </Form>
      <Dialog
        open={!!secret}
        onOpenChange={(open) => {
          if (!open) closeSecret();
        }}
        title="Client secret"
        description="Copy it into the app now. It is not shown again."
        footer={
          <ActionBar>
            <Button onClick={closeSecret}>Done</Button>
          </ActionBar>
        }
      >
        {secret && (
          <DetailList
            items={[
              { label: "Client ID", value: <Copyable value={secret.clientId} label="client ID" /> },
              { label: "Secret", value: <Copyable value={secret.value} label="client secret" /> },
            ]}
          />
        )}
      </Dialog>
    </Page>
  );
}
