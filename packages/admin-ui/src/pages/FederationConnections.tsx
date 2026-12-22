import {
  Alert,
  Badge,
  Button,
  CellText,
  type Column,
  EmptyState,
  Form,
  Input,
  Section,
  toast,
  useConfirm,
} from "@DarkAuth/ui";
import { Network, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import FederationConnectionDialog from "@/components/FederationConnectionDialog";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt, errorMessage } from "@/lib/attempt";
import { formatDate } from "@/lib/format";
import adminApiService, { type FederationConnection } from "@/services/api";
import styles from "./FederationConnections.module.css";
import listStyles from "./Lists.module.css";

async function loadConnections(query: ListQuery) {
  const response = await adminApiService.getFederationConnections(query);
  return { rows: response.connections, pagination: response.pagination };
}

function RouteCheck() {
  const [email, setEmail] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "info" | "danger"; text: string }>();

  const check = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) return;
    setChecking(true);
    try {
      const { connection } = await adminApiService.previewFederationDomainRoute(email.trim());
      setResult(
        connection
          ? { tone: "success", text: `They sign in with ${connection.name}.` }
          : { tone: "info", text: "They sign in with DarkAuth. No connection covers this address." }
      );
    } catch (checkError) {
      setResult({ tone: "danger", text: errorMessage(checkError) });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Section
      title="Check an email address"
      description="See which connection someone would sign in with."
    >
      <Form onSubmit={check}>
        <div className={styles.check}>
          <Input
            type="email"
            aria-label="Email address to check"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setResult(undefined);
            }}
            placeholder="jane@example.com"
          />
          <Button type="submit" variant="secondary" loading={checking}>
            Check
          </Button>
        </div>
        {result && <Alert tone={result.tone}>{result.text}</Alert>}
      </Form>
    </Section>
  );
}

export default function FederationConnections() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadConnections, { sortBy: "createdAt", sortOrder: "desc" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FederationConnection | null>(null);

  const open = (connection: FederationConnection | null) => {
    setEditing(connection);
    setDialogOpen(true);
  };

  const remove = async (connection: FederationConnection) => {
    const confirmed = await confirm({
      title: `Delete ${connection.name}?`,
      description: "People who sign in with it can no longer reach their account this way.",
      confirmLabel: "Delete connection",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteFederationConnection(connection.id), {
      success: "Connection deleted",
      failure: "Unable to delete connection",
    });
    if (deleted) list.reload();
  };

  const columns: Array<Column<FederationConnection>> = [
    {
      key: "name",
      header: "Connection",
      sortable: true,
      cell: (connection) => (
        <CellText
          title={
            <Button variant="link" onClick={() => open(connection)}>
              {connection.name}
            </Button>
          }
          detail={connection.issuer}
        />
      ),
    },
    {
      key: "organization",
      header: "Organization",
      cell: (connection) => connection.organizationName || "None",
    },
    {
      key: "domains",
      header: "Email domains",
      cell: (connection) => (
        <span className={listStyles.wrap}>{connection.domains.join(", ") || "None"}</span>
      ),
    },
    {
      key: "enabled",
      header: "Status",
      cell: (connection) => (
        <Badge tone={connection.enabled ? "success" : "neutral"}>
          {connection.enabled ? "Enabled" : "Disabled"}
        </Badge>
      ),
    },
    {
      key: "updatedAt",
      header: "Updated",
      sortable: true,
      secondary: true,
      cell: (connection) => formatDate(connection.updatedAt),
    },
  ];

  const create = (
    <Button icon={<Plus aria-hidden="true" />} onClick={() => open(null)}>
      New connection
    </Button>
  );

  return (
    <ListPage
      title="Federation"
      description="Let people sign in with the account they have at work."
      noun="connections"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(connection) => connection.id}
      rowLabel={(connection) => connection.name}
      rowActions={(connection) => [
        { key: "edit", label: "Edit", onSelect: () => open(connection) },
        {
          key: "domains",
          label: "Verify domains",
          disabled: !connection.organizationId,
          onSelect: () =>
            navigate(
              `/organizations/${encodeURIComponent(connection.organizationId ?? "")}/federation/${encodeURIComponent(connection.id)}`
            ),
        },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          onSelect: () => void remove(connection),
        },
      ]}
      empty={
        <EmptyState icon={<Network />} title="No connections yet" action={create}>
          Connect a provider such as Okta, Google Workspace or Microsoft Entra ID.
        </EmptyState>
      }
    >
      {list.rows.length > 0 && <RouteCheck />}
      <FederationConnectionDialog
        open={dialogOpen}
        connection={editing}
        onOpenChange={setDialogOpen}
        onSaved={() => {
          setDialogOpen(false);
          toast({ title: "Connection saved", tone: "success" });
          list.reload();
        }}
      />
    </ListPage>
  );
}
