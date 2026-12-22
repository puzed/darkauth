import { Badge, Button, CellText, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { AppWindow, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import { formatDate } from "@/lib/format";
import adminApiService, { type Client } from "@/services/api";

async function loadClients(query: ListQuery) {
  const response = await adminApiService.getClientsPaged(query);
  return { rows: response.clients, pagination: response.pagination };
}

const clientUrl = (client: Client) => `/clients/${encodeURIComponent(client.clientId)}`;

const columns: Array<Column<Client>> = [
  {
    key: "name",
    header: "Client",
    sortable: true,
    cell: (client) => (
      <CellText
        title={<Link to={clientUrl(client)}>{client.name}</Link>}
        detail={client.clientId}
      />
    ),
  },
  {
    key: "type",
    header: "Type",
    sortable: true,
    cell: (client) => (client.type === "public" ? "Public" : "Confidential"),
  },
  {
    key: "encryption",
    header: "Encrypted app keys",
    cell: (client) =>
      client.zkDelivery === "none" ? (
        "Off"
      ) : client.keyDeliveryVersion === "v1-drk" ? (
        <Badge tone="warning">Older method</Badge>
      ) : (
        <Badge tone="success">On</Badge>
      ),
  },
  {
    key: "createdAt",
    header: "Created",
    sortable: true,
    secondary: true,
    cell: (client) => formatDate(client.createdAt),
  },
];

export default function Clients() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadClients, { sortBy: "createdAt", sortOrder: "desc" });

  const deleteClient = async (client: Client) => {
    const confirmed = await confirm({
      title: `Delete ${client.name}?`,
      description: "People can no longer sign in to this app through DarkAuth.",
      confirmLabel: "Delete client",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteClient(client.clientId), {
      success: "Client deleted",
      failure: "Unable to delete client",
    });
    if (deleted) list.reload();
  };

  const create = (
    <Button asChild>
      <Link to="/clients/new">
        <Plus aria-hidden="true" /> New client
      </Link>
    </Button>
  );

  return (
    <ListPage
      title="Clients"
      description="Apps that sign people in with DarkAuth."
      noun="clients"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(client) => client.clientId}
      rowLabel={(client) => client.name}
      rowActions={(client) => [
        { key: "edit", label: "Edit", onSelect: () => navigate(clientUrl(client)) },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          onSelect: () => void deleteClient(client),
        },
      ]}
      empty={
        <EmptyState icon={<AppWindow />} title="No clients yet" action={create}>
          Add the first app that should sign people in with DarkAuth.
        </EmptyState>
      }
    />
  );
}
