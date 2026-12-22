import {
  ActionBar,
  Alert,
  Badge,
  Button,
  Checkbox,
  Copyable,
  DetailList,
  EmptyState,
  Field,
  FieldGrid,
  Form,
  Input,
  ItemList,
  LoadingState,
  PasswordInput,
  RowMenu,
  Section,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import apiService, {
  type OrgFederationConnection,
  type OrgFederationConnectionInput,
  type OrgFederationDomain,
  type OrgScimConnection,
  type OrgScimToken,
} from "../services/api";
import styles from "./EnterpriseConnections.module.css";

interface EnterpriseConnectionsProps {
  organizationId: string;
}

function domainStatusTone(status: string) {
  if (status === "verified") return "success";
  if (status === "failed") return "danger";
  return "warning";
}

function isForbidden(err: unknown) {
  const code = (err as { code?: string } | undefined)?.code;
  return code === "FORBIDDEN" || (err instanceof Error && /403/.test(err.message));
}

const emptyConnectionInput: OrgFederationConnectionInput = {
  name: "",
  discoveryUrl: "",
  clientId: "",
  clientSecret: "",
  emailClaim: "email",
  nameClaim: "name",
  subjectClaim: "sub",
  jitProvisioning: true,
  membershipOnAuthentication: true,
  requireScimPreProvisioning: false,
};

export default function EnterpriseConnections({ organizationId }: EnterpriseConnectionsProps) {
  const confirm = useConfirm();
  const [managed, setManaged] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [federationConnections, setFederationConnections] = useState<OrgFederationConnection[]>([]);
  const [selectedFederationId, setSelectedFederationId] = useState<string | null>(null);
  const [federationForm, setFederationForm] =
    useState<OrgFederationConnectionInput>(emptyConnectionInput);
  const [creatingFederation, setCreatingFederation] = useState(false);
  const [domains, setDomains] = useState<OrgFederationDomain[]>([]);
  const [newDomain, setNewDomain] = useState("");

  const [scimConnections, setScimConnections] = useState<OrgScimConnection[]>([]);
  const [scimName, setScimName] = useState("");
  const [scimTokensByConnection, setScimTokensByConnection] = useState<
    Record<string, OrgScimToken[]>
  >({});
  const [revealedToken, setRevealedToken] = useState<{
    connectionId: string;
    value: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const [federation, scim] = await Promise.all([
        apiService.getOrgFederationConnections(organizationId),
        apiService.getOrgScimConnections(organizationId),
      ]);
      setFederationConnections(federation);
      setScimConnections(scim);
      setManaged(true);
    } catch (err) {
      if (isForbidden(err)) {
        setManaged(false);
      } else {
        setError(err instanceof Error ? err.message : "Unable to load enterprise connections.");
        setManaged(true);
      }
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadDomains = useCallback(
    async (connectionId: string) => {
      try {
        const list = await apiService.getOrgFederationDomains(organizationId, connectionId);
        setDomains(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load domains.");
      }
    },
    [organizationId]
  );

  const selectFederation = async (connection: OrgFederationConnection) => {
    setCreatingFederation(false);
    setSelectedFederationId(connection.id);
    setError(null);
    try {
      const full = await apiService.getOrgFederationConnection(organizationId, connection.id);
      setFederationForm({
        name: full.name || "",
        enabled: full.enabled,
        discoveryUrl: full.discoveryUrl || "",
        clientId: full.clientId || "",
        clientSecret: "",
        scopes: full.scopes,
        emailClaim: full.emailClaim || "email",
        nameClaim: full.nameClaim || "name",
        subjectClaim: full.subjectClaim || "sub",
        jitProvisioning: full.jitProvisioning ?? true,
        membershipOnAuthentication: full.membershipOnAuthentication ?? true,
        requireScimPreProvisioning: full.requireScimPreProvisioning ?? false,
      });
      await loadDomains(connection.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load connection.");
    }
  };

  const startCreateFederation = () => {
    setCreatingFederation(true);
    setSelectedFederationId(null);
    setFederationForm(emptyConnectionInput);
    setDomains([]);
    setError(null);
  };

  const submitFederation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!federationForm.name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const { clientSecret, ...rest } = federationForm;
      const payload: OrgFederationConnectionInput = {
        ...rest,
        name: federationForm.name.trim(),
        ...(clientSecret ? { clientSecret } : {}),
      };
      if (creatingFederation) {
        const created = await apiService.createOrgFederationConnection(organizationId, payload);
        toast({ title: "SSO connection created" });
        const list = await apiService.getOrgFederationConnections(organizationId);
        setFederationConnections(list);
        await selectFederation(created);
      } else if (selectedFederationId) {
        await apiService.updateOrgFederationConnection(
          organizationId,
          selectedFederationId,
          payload
        );
        toast({ title: "SSO connection updated" });
        const list = await apiService.getOrgFederationConnections(organizationId);
        setFederationConnections(list);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save SSO connection.");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteFederation = async (connection: OrgFederationConnection) => {
    const confirmed = await confirm({
      title: `Delete ${connection.name}?`,
      description: "Members can no longer sign in through this provider.",
      confirmLabel: "Delete connection",
      danger: true,
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.deleteOrgFederationConnection(organizationId, connection.id);
      setSelectedFederationId(null);
      setCreatingFederation(false);
      setDomains([]);
      const list = await apiService.getOrgFederationConnections(organizationId);
      setFederationConnections(list);
      toast({ title: "SSO connection deleted" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete SSO connection.");
    } finally {
      setSubmitting(false);
    }
  };

  const addDomain = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFederationId || !newDomain.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.createOrgFederationDomain(
        organizationId,
        selectedFederationId,
        newDomain.trim()
      );
      setNewDomain("");
      await loadDomains(selectedFederationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add domain.");
    } finally {
      setSubmitting(false);
    }
  };

  const removeDomain = async (domain: OrgFederationDomain) => {
    if (!selectedFederationId) return;
    const confirmed = await confirm({
      title: `Remove ${domain.domain}?`,
      description: "People with this email domain stop being sent to this connection.",
      confirmLabel: "Remove domain",
      danger: true,
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.deleteOrgFederationDomain(organizationId, selectedFederationId, domain.id);
      await loadDomains(selectedFederationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove domain.");
    } finally {
      setSubmitting(false);
    }
  };

  const verifyDomain = async (domain: OrgFederationDomain) => {
    if (!selectedFederationId) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await apiService.verifyOrgFederationDomain(
        organizationId,
        selectedFederationId,
        domain.id
      );
      setDomains((current) =>
        current.map((item) => (item.id === domain.id ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check verification.");
    } finally {
      setSubmitting(false);
    }
  };

  const recordName = (domain: OrgFederationDomain) =>
    domain.recordName || `_darkauth-verification.${domain.domain}`;
  const recordValue = (domain: OrgFederationDomain) => domain.recordValue || "";

  const createScim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!scimName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.createOrgScimConnection(organizationId, scimName.trim());
      setScimName("");
      const list = await apiService.getOrgScimConnections(organizationId);
      setScimConnections(list);
      toast({ title: "SCIM connection created" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create SCIM connection.");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteScim = async (connection: OrgScimConnection) => {
    const confirmed = await confirm({
      title: `Delete ${connection.name}?`,
      description: "Directory provisioning stops. Existing members keep their access.",
      confirmLabel: "Delete connection",
      danger: true,
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.deleteOrgScimConnection(organizationId, connection.id);
      const list = await apiService.getOrgScimConnections(organizationId);
      setScimConnections(list);
      toast({ title: "SCIM connection deleted" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete SCIM connection.");
    } finally {
      setSubmitting(false);
    }
  };

  const loadScimTokens = async (connection: OrgScimConnection) => {
    setError(null);
    try {
      const tokens = await apiService.getOrgScimTokens(organizationId, connection.id);
      setScimTokensByConnection((current) => ({ ...current, [connection.id]: tokens }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load tokens.");
    }
  };

  const createScimToken = async (connection: OrgScimConnection) => {
    setSubmitting(true);
    setError(null);
    setRevealedToken(null);
    try {
      const token = await apiService.createOrgScimToken(organizationId, connection.id);
      if (token.token) {
        setRevealedToken({ connectionId: connection.id, value: token.token });
      }
      await loadScimTokens(connection);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create token.");
    } finally {
      setSubmitting(false);
    }
  };

  const revokeScimToken = async (connection: OrgScimConnection, token: OrgScimToken) => {
    const confirmed = await confirm({
      title: "Revoke this bearer token?",
      description: "The identity provider using it will stop syncing.",
      confirmLabel: "Revoke token",
      danger: true,
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiService.deleteOrgScimToken(organizationId, connection.id, token.id);
      if (revealedToken?.connectionId === connection.id) setRevealedToken(null);
      await loadScimTokens(connection);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to revoke token.");
    } finally {
      setSubmitting(false);
    }
  };

  const scimBaseUrl = (connection: OrgScimConnection) =>
    connection.baseUrl || `${window.location.origin}/scim/v2`;

  if (loading) return <LoadingState label="Loading enterprise connections" />;

  if (managed === false) {
    return (
      <EmptyState title="Enterprise Connections unavailable">
        You need organization management permission to configure SSO and SCIM for this organization.
      </EmptyState>
    );
  }

  const updateForm = (changes: Partial<OrgFederationConnectionInput>) =>
    setFederationForm((current) => ({ ...current, ...changes }));
  const closeForm = () => {
    setCreatingFederation(false);
    setSelectedFederationId(null);
    setError(null);
  };
  const editing = creatingFederation || !!selectedFederationId;

  return (
    <div className={styles.stack}>
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {editing ? (
        <>
          <Section title={creatingFederation ? "New OIDC connection" : "Edit OIDC connection"}>
            <Form onSubmit={submitFederation}>
              <Field label="Connection name" required>
                <Input
                  value={federationForm.name}
                  onChange={(event) => updateForm({ name: event.target.value })}
                  placeholder="Acme Okta"
                />
              </Field>
              <Field label="Discovery URL">
                <Input
                  type="url"
                  value={federationForm.discoveryUrl || ""}
                  onChange={(event) => updateForm({ discoveryUrl: event.target.value })}
                  placeholder="https://idp.example.com/.well-known/openid-configuration"
                />
              </Field>
              <FieldGrid>
                <Field label="Client ID">
                  <Input
                    value={federationForm.clientId || ""}
                    onChange={(event) => updateForm({ clientId: event.target.value })}
                  />
                </Field>
                <Field
                  label="Client secret"
                  hint={creatingFederation ? undefined : "Leave blank to keep the current secret."}
                >
                  <PasswordInput
                    value={federationForm.clientSecret || ""}
                    onChange={(event) => updateForm({ clientSecret: event.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="Email claim">
                  <Input
                    value={federationForm.emailClaim || ""}
                    onChange={(event) => updateForm({ emailClaim: event.target.value })}
                  />
                </Field>
                <Field label="Name claim">
                  <Input
                    value={federationForm.nameClaim || ""}
                    onChange={(event) => updateForm({ nameClaim: event.target.value })}
                  />
                </Field>
                <Field label="Subject claim">
                  <Input
                    value={federationForm.subjectClaim || ""}
                    onChange={(event) => updateForm({ subjectClaim: event.target.value })}
                  />
                </Field>
              </FieldGrid>
              <Checkbox
                label="Create members on first login"
                hint="Just-in-time provisioning."
                checked={federationForm.jitProvisioning ?? false}
                onCheckedChange={(checked) => updateForm({ jitProvisioning: checked })}
              />
              <Checkbox
                label="Add organization membership on sign-in"
                hint="Existing people join this organization when they sign in this way."
                checked={federationForm.membershipOnAuthentication ?? false}
                onCheckedChange={(checked) => updateForm({ membershipOnAuthentication: checked })}
              />
              <Checkbox
                label="Require SCIM pre-provisioning"
                hint="Only people your directory has already added can sign in."
                checked={federationForm.requireScimPreProvisioning ?? false}
                onCheckedChange={(checked) => updateForm({ requireScimPreProvisioning: checked })}
              />
              {!creatingFederation ? (
                <Checkbox
                  label="Connection enabled"
                  hint="Turn off to stop sign-ins through this provider."
                  checked={federationForm.enabled ?? false}
                  onCheckedChange={(checked) => updateForm({ enabled: checked })}
                />
              ) : null}
              <ActionBar>
                <Button variant="secondary" onClick={closeForm} disabled={submitting}>
                  {creatingFederation ? "Cancel" : "Close"}
                </Button>
                <Button type="submit" loading={submitting} disabled={!federationForm.name.trim()}>
                  {creatingFederation ? "Create connection" : "Save changes"}
                </Button>
              </ActionBar>
            </Form>
          </Section>

          {selectedFederationId ? (
            <Section
              title="Domains"
              description="People with these email domains are sent to this connection. Each domain needs a DNS TXT record before it takes effect."
            >
              <Form onSubmit={addDomain} className={styles.inlineForm}>
                <Field label="Domain">
                  <Input
                    value={newDomain}
                    onChange={(event) => setNewDomain(event.target.value)}
                    placeholder="example.com"
                  />
                </Field>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={submitting || !newDomain.trim()}
                >
                  Add domain
                </Button>
              </Form>
              {domains.length === 0 ? (
                <EmptyState title="No domains yet" />
              ) : (
                domains.map((domain) => (
                  <div key={domain.id} className={styles.group}>
                    <ItemList
                      items={[
                        {
                          key: domain.id,
                          title: domain.domain,
                          description: domain.lastCheckedAt
                            ? `Last checked ${new Date(domain.lastCheckedAt).toLocaleString()}`
                            : "Not checked yet",
                          action: (
                            <div className={styles.actions}>
                              <Badge tone={domainStatusTone(domain.verificationStatus)}>
                                {domain.verificationStatus}
                              </Badge>
                              <Button
                                variant="secondary"
                                size="compact"
                                disabled={submitting}
                                onClick={() => verifyDomain(domain)}
                              >
                                Check now
                              </Button>
                              <Button
                                variant="danger"
                                size="compact"
                                disabled={submitting}
                                onClick={() => removeDomain(domain)}
                              >
                                Remove
                              </Button>
                            </div>
                          ),
                        },
                      ]}
                    />
                    {domain.verificationStatus !== "verified" ? (
                      <DetailList
                        items={[
                          {
                            label: "TXT record name",
                            value: <Copyable value={recordName(domain)} label="TXT record name" />,
                          },
                          {
                            label: "TXT record value",
                            value: recordValue(domain) ? (
                              <Copyable value={recordValue(domain)} label="TXT record value" />
                            ) : (
                              "Shown once the domain is created"
                            ),
                          },
                        ]}
                      />
                    ) : null}
                  </div>
                ))
              )}
            </Section>
          ) : null}
        </>
      ) : (
        <Section
          title="Single Sign-On (SSO)"
          description="Connect your identity provider over OIDC so members can sign in with it."
          actions={<Button onClick={startCreateFederation}>New connection</Button>}
        >
          {federationConnections.length === 0 ? (
            <EmptyState title="No SSO connections">
              Create an OIDC connection to turn on enterprise sign-in.
            </EmptyState>
          ) : (
            <ItemList
              items={federationConnections.map((connection) => ({
                key: connection.id,
                title: connection.name,
                description: connection.issuer || connection.discoveryUrl,
                action: (
                  <div className={styles.actions}>
                    <Badge tone={connection.enabled ? "success" : "neutral"}>
                      {connection.enabled ? "Enabled" : "Disabled"}
                    </Badge>
                    <RowMenu
                      label={`Actions for ${connection.name}`}
                      items={[
                        {
                          key: "edit",
                          label: "Edit",
                          onSelect: () => void selectFederation(connection),
                        },
                        {
                          key: "delete",
                          label: "Delete",
                          danger: true,
                          separated: true,
                          disabled: submitting,
                          onSelect: () => void deleteFederation(connection),
                        },
                      ]}
                    />
                  </div>
                ),
              }))}
            />
          )}
        </Section>
      )}

      <Section
        title="Directory Provisioning (SCIM)"
        description="Let your identity provider add and remove members. Removing someone here suspends their membership, not their DarkAuth account."
      >
        <Form onSubmit={createScim} className={styles.inlineForm}>
          <Field label="Connection name">
            <Input
              value={scimName}
              onChange={(event) => setScimName(event.target.value)}
              placeholder="Acme directory"
            />
          </Field>
          <Button type="submit" variant="secondary" disabled={submitting || !scimName.trim()}>
            Add SCIM connection
          </Button>
        </Form>
        {scimConnections.length === 0 ? (
          <EmptyState title="No SCIM connections" />
        ) : (
          scimConnections.map((connection) => {
            const tokens = scimTokensByConnection[connection.id];
            return (
              <div key={connection.id} className={styles.group}>
                <ItemList
                  items={[
                    {
                      key: connection.id,
                      title: connection.name,
                      action: (
                        <div className={styles.actions}>
                          <Badge tone={connection.enabled === false ? "neutral" : "success"}>
                            {connection.enabled === false ? "Disabled" : "Enabled"}
                          </Badge>
                          <RowMenu
                            label={`Actions for ${connection.name}`}
                            items={[
                              {
                                key: "tokens",
                                label: tokens ? "Refresh tokens" : "View tokens",
                                onSelect: () => void loadScimTokens(connection),
                              },
                              {
                                key: "create",
                                label: "Create bearer token",
                                disabled: submitting,
                                onSelect: () => void createScimToken(connection),
                              },
                              {
                                key: "delete",
                                label: "Delete",
                                danger: true,
                                separated: true,
                                disabled: submitting,
                                onSelect: () => void deleteScim(connection),
                              },
                            ]}
                          />
                        </div>
                      ),
                    },
                  ]}
                />
                <DetailList
                  items={[
                    {
                      label: "SCIM base URL",
                      value: <Copyable value={scimBaseUrl(connection)} label="SCIM base URL" />,
                    },
                  ]}
                />
                {revealedToken?.connectionId === connection.id ? (
                  <Alert tone="warning" title="Copy this bearer token now. It is shown only once.">
                    <Copyable value={revealedToken.value} label="bearer token" />
                  </Alert>
                ) : null}
                {tokens ? (
                  tokens.length === 0 ? (
                    <EmptyState title="No tokens for this connection" />
                  ) : (
                    <ItemList
                      label={`Tokens for ${connection.name}`}
                      items={tokens.map((token) => ({
                        key: token.id,
                        title: token.prefix ? `${token.prefix}…` : token.id,
                        description: `${token.status || "active"}${
                          token.lastUsedAt
                            ? `, last used ${new Date(token.lastUsedAt).toLocaleString()}`
                            : ""
                        }`,
                        action: (
                          <Button
                            variant="danger"
                            size="compact"
                            disabled={submitting}
                            onClick={() => revokeScimToken(connection, token)}
                          >
                            Revoke
                          </Button>
                        ),
                      }))}
                    />
                  )
                ) : null}
              </div>
            );
          })
        )}
      </Section>
    </div>
  );
}
