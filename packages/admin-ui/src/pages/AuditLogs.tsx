import {
  Badge,
  Button,
  CellText,
  type Column,
  Combobox,
  EmptyState,
  Input,
  Select,
} from "@DarkAuth/ui";
import { Download, ScrollText } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import { AUDIT_EVENT_TYPES } from "@/lib/auditEvents";
import { downloadFile } from "@/lib/download";
import { describeActor, formatDateTime, formatEventType } from "@/lib/format";
import adminApiService, { type AuditLog } from "@/services/api";
import styles from "./Lists.module.css";

const eventOptions = [
  { value: "all", label: "All events" },
  ...AUDIT_EVENT_TYPES.map((value) => ({ value, label: formatEventType(value) })).sort((a, b) =>
    a.label.localeCompare(b.label)
  ),
];

const columns: Array<Column<AuditLog>> = [
  {
    key: "eventType",
    header: "Event",
    sortable: true,
    cell: (log) => (
      <CellText
        title={
          <Link to={`/audit/${encodeURIComponent(log.id)}`}>{formatEventType(log.eventType)}</Link>
        }
        detail={log.resource || undefined}
      />
    ),
  },
  {
    key: "actor",
    header: "Who",
    secondary: true,
    cell: (log) => {
      const actor = describeActor(log);
      return <CellText title={actor.name} detail={actor.type} />;
    },
  },
  {
    key: "success",
    header: "Result",
    sortable: true,
    cell: (log) => (
      <Badge tone={log.success ? "success" : "danger"}>{log.success ? "Success" : "Failed"}</Badge>
    ),
  },
  {
    key: "timestamp",
    header: "When",
    sortable: true,
    cell: (log) => formatDateTime(log.timestamp),
  },
  {
    key: "ipAddress",
    header: "IP address",
    secondary: true,
    cell: (log) => (log.ipAddress ? <code>{log.ipAddress}</code> : "Unknown"),
  },
];

export default function AuditLogs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const organizationIdFilter = searchParams.get("organizationId") || "";
  const [eventType, setEventType] = useState("all");
  const [result, setResult] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const filters = useMemo(
    () => ({
      eventType: eventType === "all" ? undefined : eventType,
      success: result === "all" ? undefined : result === "success",
      startDate: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined,
      endDate: endDate ? new Date(`${endDate}T23:59:59.999`).toISOString() : undefined,
      organizationId: organizationIdFilter || undefined,
    }),
    [endDate, eventType, organizationIdFilter, result, startDate]
  );
  const loadLogs = useCallback(
    async (query: ListQuery) => {
      const response = await adminApiService.getAuditLogs({ ...query, ...filters });
      return { rows: response.auditLogs, pagination: response.pagination };
    },
    [filters]
  );
  const list = usePagedList(loadLogs, { sortBy: "timestamp", sortOrder: "desc" });
  const filtered = Object.values(filters).some((value) => value !== undefined);

  const clearFilters = () => {
    setEventType("all");
    setResult("all");
    setStartDate("");
    setEndDate("");
    setSearchParams({});
  };

  const exportLogs = () =>
    attempt(
      async () => {
        const csv = await adminApiService.exportAuditLogs({ ...list.query, ...filters });
        downloadFile(csv, `audit-logs-${new Date().toISOString().split("T")[0]}.csv`);
      },
      { failure: "Unable to export the audit log" }
    );

  return (
    <ListPage
      title="Audit logs"
      description={
        organizationIdFilter
          ? "Showing what happened in one organization."
          : "Who did what, and whether it worked."
      }
      noun="events"
      actions={
        <Button
          variant="secondary"
          icon={<Download aria-hidden="true" />}
          onClick={() => void exportLogs()}
        >
          Export CSV
        </Button>
      }
      list={list}
      filtered={filtered}
      filters={
        <>
          <div className={styles.filter}>
            <Combobox
              aria-label="Event"
              searchLabel="Search events"
              value={eventType}
              onValueChange={setEventType}
              options={eventOptions}
            />
          </div>
          <div className={styles.filter}>
            <Select
              aria-label="Result"
              value={result}
              onValueChange={setResult}
              options={[
                { value: "all", label: "Any result" },
                { value: "success", label: "Success" },
                { value: "failed", label: "Failed" },
              ]}
            />
          </div>
          <div className={styles.filter}>
            <Input
              type="date"
              aria-label="From date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div className={styles.filter}>
            <Input
              type="date"
              aria-label="To date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
          {filtered && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </>
      }
      columns={columns}
      rowKey={(log) => log.id}
      empty={<EmptyState icon={<ScrollText />} title="Nothing recorded yet" />}
    />
  );
}
