import {
  Alert,
  Badge,
  Button,
  CellText,
  DataTable,
  EmptyState,
  ItemList,
  Page,
  PageHeader,
  Section,
} from "@DarkAuth/ui";
import { ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import ReleaseNotes from "@/components/ReleaseNotes";
import { useResource } from "@/hooks/useResource";
import { describeActor, formatDate, formatDateTime, formatEventType, plural } from "@/lib/format";
import { compareVersions, currentVersion, isCurrentRelease, loadReleases } from "@/lib/releases";
import adminApiService from "@/services/api";
import styles from "./Dashboard.module.css";

async function loadOverview() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [users, organizations, clients, activity, failures, jwks, settings] = await Promise.all([
    adminApiService.getUsersPaged({ page: 1, limit: 1 }),
    adminApiService.getOrganizationsPaged({ page: 1, limit: 1 }),
    adminApiService.getClients(),
    adminApiService.getAuditLogs({ page: 1, limit: 8, sortBy: "timestamp", sortOrder: "desc" }),
    adminApiService.getAuditLogs({ page: 1, limit: 1, success: false, startDate: since }),
    adminApiService.getJwks(),
    adminApiService.getSettings(),
  ]);
  return {
    userCount: users.pagination.total,
    organizationCount: organizations.pagination.total,
    clientCount: clients.length,
    olderKeyClients: clients.filter(
      (client) => client.zkDelivery !== "none" && client.keyDeliveryVersion === "v1-drk"
    ).length,
    activity: activity.auditLogs,
    failureCount: failures.pagination.total,
    signingKey: jwks.keys.find((key) => !key.rotatedAt),
    emailOn: settings.settings.some(
      (setting) => setting.key === "email.smtp.enabled" && setting.value === true
    ),
  };
}

type Overview = Awaited<ReturnType<typeof loadOverview>>;

function health(overview: Overview, newerVersion: string | null, checkedVersion: boolean) {
  const link = (to: string, label: string, text: string) => (
    <Button variant="secondary" size="compact" asChild>
      <Link to={to} aria-label={label}>
        {text}
      </Link>
    </Button>
  );
  const items: Array<{ key: string; title: string; description: string; action: ReactNode }> = [
    {
      key: "version",
      title: currentVersion ? `Version ${currentVersion}` : "Version",
      description: newerVersion
        ? `${newerVersion} is available.`
        : checkedVersion
          ? "No newer release."
          : "Newer releases could not be checked.",
      action: newerVersion ? (
        link("/changelog", "What's new", "What's new")
      ) : (
        <Badge tone={checkedVersion ? "success" : "neutral"}>
          {checkedVersion ? "Up to date" : "Unknown"}
        </Badge>
      ),
    },
    {
      key: "failures",
      title: "Failed events",
      description: `${plural(overview.failureCount, "failure")} in the last 24 hours.`,
      action: link("/audit", "Review failed events", "Review"),
    },
    {
      key: "email",
      title: "Email",
      description: overview.emailOn
        ? "Verification and reset emails can be sent."
        : "Off. People cannot get verification or reset emails.",
      action: overview.emailOn ? (
        <Badge tone="success">On</Badge>
      ) : (
        link("/settings?section=email", "Set up email", "Set up")
      ),
    },
    {
      key: "signing-key",
      title: "Signing key",
      description: overview.signingKey
        ? `Made ${formatDate(overview.signingKey.createdAt)}.`
        : "There is no active key, so apps cannot sign people in.",
      action: overview.signingKey ? (
        <Badge tone="success">Active</Badge>
      ) : (
        link("/keys", "Fix signing key", "Fix")
      ),
    },
  ];
  if (overview.olderKeyClients > 0) {
    items.push({
      key: "older-keys",
      title: "Older encryption method",
      description: `${plural(overview.olderKeyClients, "client")} on the older method, which shares each user's main key.`,
      action: link("/clients", "Review clients", "Review"),
    });
  }
  return items;
}

export default function Dashboard() {
  const { data: overview, error, reload } = useResource(loadOverview);
  const { data: releases, error: releasesError } = useResource(loadReleases);
  const latest = releases?.[0]?.title;
  const newerVersion =
    currentVersion && latest && compareVersions(latest, currentVersion) > 0 ? latest : null;
  const release = releases?.find(isCurrentRelease);

  return (
    <Page>
      <PageHeader title="Dashboard" />
      {error && (
        <Alert
          tone="danger"
          action={
            <Button variant="secondary" size="compact" onClick={() => void reload()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      <ul className={styles.counts} aria-label="Totals">
        {[
          { label: "Users", to: "/users", value: overview?.userCount },
          { label: "Organizations", to: "/organizations", value: overview?.organizationCount },
          { label: "Clients", to: "/clients", value: overview?.clientCount },
        ].map((count) => (
          <li key={count.to}>
            <Link to={count.to}>
              <span>{count.label}</span>
              <strong>{count.value?.toLocaleString() ?? "–"}</strong>
            </Link>
          </li>
        ))}
      </ul>
      <div className={styles.columns}>
        <Section
          title="Recent activity"
          actions={
            <Button variant="secondary" size="compact" asChild>
              <Link to="/audit">View all</Link>
            </Button>
          }
          flush
        >
          <DataTable
            label="Recent activity"
            rows={overview?.activity ?? []}
            rowKey={(log) => log.id}
            loading={!overview && !error}
            columns={[
              {
                key: "event",
                header: "Event",
                cell: (log) => (
                  <CellText
                    title={
                      <Link to={`/audit/${encodeURIComponent(log.id)}`}>
                        {formatEventType(log.eventType)}
                      </Link>
                    }
                    detail={describeActor(log).name}
                  />
                ),
              },
              {
                key: "result",
                header: "Result",
                cell: (log) => (
                  <Badge tone={log.success ? "success" : "danger"}>
                    {log.success ? "Success" : "Failed"}
                  </Badge>
                ),
              },
              {
                key: "when",
                header: "When",
                secondary: true,
                cell: (log) => formatDateTime(log.timestamp),
              },
            ]}
            empty={<EmptyState icon={<ScrollText />} title="Nothing has happened yet" />}
          />
        </Section>
        <Section title="Health">
          {overview && (
            <ItemList
              label="Health"
              items={health(overview, newerVersion, !!releases && !releasesError)}
            />
          )}
        </Section>
      </div>
      <div data-testid="dashboard-changelog">
        <Section
          title={currentVersion ? `In this version (${currentVersion})` : "In this version"}
          description={release?.date}
          actions={
            <Button variant="secondary" size="compact" asChild>
              <Link to="/changelog">All releases</Link>
            </Button>
          }
        >
          {release ? (
            <ReleaseNotes release={release} />
          ) : (
            <p>
              {releases || releasesError
                ? "There are no release notes for this version."
                : "Loading release notes."}
            </p>
          )}
        </Section>
      </div>
    </Page>
  );
}
