import {
  Alert,
  Badge,
  Button,
  Copyable,
  DetailList,
  Form,
  Input,
  Page,
  PageHeader,
  Section,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { type FormEvent, useCallback, useState } from "react";
import { useParams } from "react-router";
import BackLink from "@/components/BackLink";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import { formatDateTime } from "@/lib/format";
import adminApiService, { type FederationConnectionDomain } from "@/services/api";
import styles from "./FederationConnections.module.css";

function domainStatus({ verificationStatus }: FederationConnectionDomain) {
  if (verificationStatus === "verified") return <Badge tone="success">Verified</Badge>;
  if (verificationStatus === "failed") return <Badge tone="danger">Not found yet</Badge>;
  return <Badge tone="warning">Waiting for DNS</Badge>;
}

export default function OrganizationFederationSetup() {
  const { organizationId = "", connectionId = "" } = useParams<{
    organizationId: string;
    connectionId: string;
  }>();
  const confirm = useConfirm();
  const [newDomain, setNewDomain] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [organization, connection, settings, { domains }] = await Promise.all([
      adminApiService.getOrganization(organizationId),
      adminApiService.getFederationConnection(connectionId),
      adminApiService.getSystemSettings().catch(() => null),
      adminApiService.getFederationConnectionDomains(connectionId),
    ]);
    const origin = (settings?.publicOrigin || settings?.issuer || "").replace(/\/$/, "");
    return {
      organization,
      connection,
      domains,
      callbackUrl: origin ? `${origin}/api/user/federation/oidc/callback` : "",
    };
  }, [connectionId, organizationId]);
  const { data, error, reload } = useResource(load);

  const back = (
    <BackLink to={`/organizations/${encodeURIComponent(organizationId)}`}>
      {data?.organization.name ?? "Organization"}
    </BackLink>
  );
  if (!data) return <PageStatus title="Connection" back={back} error={error} onRetry={reload} />;
  const { connection, domains, callbackUrl } = data;

  const addDomain = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newDomain.trim()) return;
    setBusy("new");
    const added = await attempt(
      () => adminApiService.addFederationConnectionDomain(connectionId, newDomain.trim()),
      { failure: "Unable to add domain" }
    );
    if (added) {
      setNewDomain("");
      await reload();
    }
    setBusy(null);
  };

  const verifyDomain = async (domain: FederationConnectionDomain) => {
    setBusy(domain.id);
    await attempt(
      async () => {
        const updated = await adminApiService.verifyFederationConnectionDomain(
          connectionId,
          domain.id
        );
        toast(
          updated.verificationStatus === "verified"
            ? { title: `${domain.domain} is verified`, tone: "success" }
            : {
                title: "The DNS record was not found",
                description: "New records can take a few hours to appear.",
                tone: "warning",
              }
        );
      },
      { failure: "Unable to check domain" }
    );
    await reload();
    setBusy(null);
  };

  const removeDomain = async (domain: FederationConnectionDomain) => {
    const confirmed = await confirm({
      title: `Remove ${domain.domain}?`,
      description: "People with this email domain stop being sent to this connection.",
      confirmLabel: "Remove domain",
      danger: true,
    });
    if (!confirmed) return;
    setBusy(domain.id);
    const removed = await attempt(
      () => adminApiService.deleteFederationConnectionDomain(connectionId, domain.id),
      { success: "Domain removed", failure: "Unable to remove domain" }
    );
    if (removed) await reload();
    setBusy(null);
  };

  return (
    <Page narrow>
      <PageHeader
        back={back}
        title={connection.name}
        description="Finish these steps so members can sign in with their company account."
      />
      <Section
        title="1. Add the redirect URI"
        description="Paste it into the app you made at your identity provider."
      >
        {!callbackUrl && (
          <Alert tone="warning">Set the public address under Settings to see it here.</Alert>
        )}
        <DetailList
          items={[
            ...(callbackUrl
              ? [
                  {
                    label: "Redirect URI",
                    value: <Copyable value={callbackUrl} label="redirect URI" />,
                  },
                ]
              : []),
            { label: "Issuer", value: connection.issuer },
            { label: "Client ID", value: connection.clientId },
          ]}
        />
      </Section>
      <Section
        title="2. Verify your email domains"
        description="Sign-in by email domain starts once the domain is verified."
      >
        <Form onSubmit={addDomain}>
          <div className={styles.check}>
            <Input
              aria-label="Email domain"
              value={newDomain}
              placeholder="example.com"
              onChange={(event) => setNewDomain(event.target.value)}
              disabled={busy !== null}
            />
            <Button type="submit" variant="secondary" loading={busy === "new"}>
              Add domain
            </Button>
          </div>
        </Form>
      </Section>
      {domains.map((domain) => (
        <Section
          key={domain.id}
          title={domain.domain}
          description={
            domain.lastCheckedAt
              ? `Last checked ${formatDateTime(domain.lastCheckedAt)}`
              : undefined
          }
          actions={domainStatus(domain)}
        >
          {domain.verificationStatus !== "verified" && (
            <>
              <p>Add this TXT record where you manage DNS, then check it.</p>
              <DetailList
                items={[
                  {
                    label: "Record name",
                    value: (
                      <Copyable
                        value={domain.recordName || `_darkauth-verification.${domain.domain}`}
                        label="record name"
                      />
                    ),
                  },
                  {
                    label: "Record value",
                    value: domain.recordValue ? (
                      <Copyable value={domain.recordValue} label="record value" />
                    ) : (
                      "Only shown when the domain is added. Remove it and add it again to get a new one."
                    ),
                  },
                ]}
              />
            </>
          )}
          <div className={styles.actions}>
            {domain.verificationStatus !== "verified" && (
              <Button
                variant="secondary"
                size="compact"
                loading={busy === domain.id}
                onClick={() => void verifyDomain(domain)}
              >
                Check now
              </Button>
            )}
            <Button
              variant="ghost"
              size="compact"
              disabled={busy !== null}
              aria-label={`Remove ${domain.domain}`}
              onClick={() => void removeDomain(domain)}
            >
              Remove
            </Button>
          </div>
        </Section>
      ))}
    </Page>
  );
}
