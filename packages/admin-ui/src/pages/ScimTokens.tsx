import {
  ActionBar,
  Alert,
  Badge,
  Button,
  CellText,
  Copyable,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  Page,
  PageHeader,
  Section,
  useConfirm,
} from "@DarkAuth/ui";
import { KeyRound, Plus } from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";
import OrganizationCombobox from "@/components/OrganizationCombobox";
import { useResource } from "@/hooks/useResource";
import { attempt, errorMessage } from "@/lib/attempt";
import { formatDate } from "@/lib/format";
import adminApiService, { type ScimBearerToken } from "@/services/api";

function tokenStatus(token: ScimBearerToken) {
  if (token.revokedAt) return <Badge>Revoked</Badge>;
  if (token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now())
    return <Badge tone="warning">Expired</Badge>;
  return <Badge tone="success">Active</Badge>;
}

export default function ScimTokens() {
  const confirm = useConfirm();
  const load = useCallback(async () => (await adminApiService.getScimTokens()).tokens, []);
  const { data: tokens, error, reload } = useResource(load);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<ScimBearerToken | null>(null);

  const openCreate = () => {
    setName("");
    setExpiresAt("");
    setOrganizationId("");
    setFormError(null);
    setCreatedToken(null);
    setCreating(true);
  };

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || !organizationId) {
      setFormError(name.trim() ? "Choose an organization." : "Enter a name.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      setCreatedToken(
        await adminApiService.createScimToken({
          name: name.trim(),
          organizationId,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        })
      );
      await reload();
    } catch (createError) {
      setFormError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  const revoke = async (token: ScimBearerToken) => {
    const confirmed = await confirm({
      title: `Revoke ${token.name}?`,
      description: "The directory using it can no longer add or remove people.",
      confirmLabel: "Revoke token",
      danger: true,
    });
    if (!confirmed) return;
    const revoked = await attempt(() => adminApiService.revokeScimToken(token.id), {
      success: "Token revoked",
      failure: "Unable to revoke token",
    });
    if (revoked) await reload();
  };

  const newToken = (
    <Button icon={<Plus aria-hidden="true" />} onClick={openCreate}>
      New token
    </Button>
  );

  return (
    <Page>
      <PageHeader
        title="SCIM tokens"
        count={tokens?.length}
        description="Let a company directory add and remove people for you."
        actions={newToken}
      />
      <Section flush>
        <DataTable
          label="SCIM tokens"
          rows={tokens ?? []}
          rowKey={(token) => token.id}
          loading={!tokens && !error}
          error={error}
          onRetry={() => void reload()}
          columns={[
            {
              key: "name",
              header: "Token",
              cell: (token) => (
                <CellText title={token.name} detail={<code>{token.tokenPrefix}…</code>} />
              ),
            },
            {
              key: "organization",
              header: "Organization",
              cell: (token) => token.organizationName || "None",
            },
            { key: "status", header: "Status", cell: tokenStatus },
            {
              key: "lastUsedAt",
              header: "Last used",
              secondary: true,
              cell: (token) => formatDate(token.lastUsedAt),
            },
            {
              key: "expiresAt",
              header: "Expires",
              secondary: true,
              cell: (token) => formatDate(token.expiresAt),
            },
            {
              key: "createdAt",
              header: "Created",
              secondary: true,
              cell: (token) => formatDate(token.createdAt),
            },
          ]}
          actions={(token) =>
            token.revokedAt ? null : (
              <Button
                variant="secondary"
                size="compact"
                aria-label={`Revoke ${token.name}`}
                onClick={() => void revoke(token)}
              >
                Revoke
              </Button>
            )
          }
          empty={
            <EmptyState icon={<KeyRound />} title="No tokens yet" action={newToken}>
              Create one for each directory you connect.
            </EmptyState>
          }
        />
      </Section>
      <Dialog
        open={creating}
        onOpenChange={(open) => {
          if (!submitting) setCreating(open);
        }}
        title={createdToken?.token ? "Copy this token now" : "New SCIM token"}
        description={
          createdToken?.token
            ? "Paste it into the directory's SCIM settings. It is not shown again."
            : undefined
        }
      >
        {createdToken?.token ? (
          <>
            <Copyable value={createdToken.token} label="SCIM token" />
            <ActionBar>
              <Button onClick={() => setCreating(false)}>Done</Button>
            </ActionBar>
          </>
        ) : (
          <Form onSubmit={create}>
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Field label="Name" required>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Okta"
                disabled={submitting}
              />
            </Field>
            <Field label="Organization" required>
              <OrganizationCombobox value={organizationId} onValueChange={setOrganizationId} />
            </Field>
            <Field label="Expires" hint="Leave empty to keep it until you revoke it" optional>
              <Input
                type="datetime-local"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
                disabled={submitting}
              />
            </Field>
            <ActionBar>
              <Button variant="secondary" onClick={() => setCreating(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Create token
              </Button>
            </ActionBar>
          </Form>
        )}
      </Dialog>
    </Page>
  );
}
