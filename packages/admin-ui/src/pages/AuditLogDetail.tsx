import {
  Alert,
  Badge,
  Copyable,
  DetailList,
  LoadingState,
  Page,
  PageHeader,
  Section,
} from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import BackLink from "@/components/BackLink";
import { errorMessage } from "@/lib/attempt";
import { describeActor, formatDateTime, formatEventType } from "@/lib/format";
import adminApiService, { type AuditLog } from "@/services/api";
import styles from "./AuditLogDetail.module.css";

function actorUrl(log: AuditLog): string | undefined {
  if (log.adminId) return `/settings/admin-users/${encodeURIComponent(log.adminId)}/edit`;
  if (log.userId) return `/users/${encodeURIComponent(log.userId)}`;
  return undefined;
}

export default function AuditLogDetail() {
  const { id } = useParams<{ id: string }>();
  const [log, setLog] = useState<AuditLog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    adminApiService
      .getAuditLog(id)
      .then(setLog)
      .catch((loadError) => setError(errorMessage(loadError)));
  }, [id]);

  const actor = log && describeActor(log);
  const url = log && actorUrl(log);

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/audit">Audit logs</BackLink>}
        title={log ? formatEventType(log.eventType) : "Audit event"}
        description={log ? formatDateTime(log.timestamp) : undefined}
        actions={
          log && (
            <Badge tone={log.success ? "success" : "danger"}>
              {log.success ? "Success" : "Failed"}
            </Badge>
          )
        }
      />
      {error && <Alert tone="danger">{error}</Alert>}
      {!log && !error && <LoadingState label="Loading event" />}
      {log && actor && (
        <>
          {log.errorMessage && (
            <Alert tone="danger" title="What went wrong">
              {log.errorMessage}
            </Alert>
          )}
          <Section title="Details">
            <DetailList
              items={[
                {
                  label: actor.type,
                  value: url ? <Link to={url}>{actor.name}</Link> : actor.name,
                },
                ...(log.resource
                  ? [
                      {
                        label: "Affected",
                        value: [log.resource, log.resourceId].filter(Boolean).join(" "),
                      },
                    ]
                  : []),
                {
                  label: "Request",
                  value: [log.method, log.path].filter(Boolean).join(" ") || "Unknown",
                },
                {
                  label: "Response",
                  value:
                    [log.statusCode, log.responseTime && `in ${log.responseTime} ms`]
                      .filter(Boolean)
                      .join(" ") || "Unknown",
                },
                { label: "IP address", value: log.ipAddress || "Unknown" },
                { label: "Browser", value: log.userAgent || "Unknown" },
                { label: "Event ID", value: <Copyable value={log.id} label="event ID" /> },
              ]}
            />
          </Section>
          {log.details && Object.keys(log.details).length > 0 && (
            <Section title="Recorded data">
              <pre className={styles.data}>{JSON.stringify(log.details, null, 2)}</pre>
            </Section>
          )}
        </>
      )}
    </Page>
  );
}
