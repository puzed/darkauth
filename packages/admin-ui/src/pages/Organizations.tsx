import { Button, type Column, EmptyState, useConfirm } from "@DarkAuth/ui";
import { Building2, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router";
import ListPage from "@/components/ListPage";
import { type ListQuery, usePagedList } from "@/hooks/usePagedList";
import { attempt } from "@/lib/attempt";
import adminApiService, { type Organization } from "@/services/api";

async function loadOrganizations(query: ListQuery) {
  const response = await adminApiService.getOrganizationsPaged(query);
  return { rows: response.organizations, pagination: response.pagination };
}

const organizationUrl = (organization: Organization) =>
  `/organizations/${encodeURIComponent(organization.organizationId)}`;

const columns: Array<Column<Organization>> = [
  {
    key: "name",
    header: "Name",
    sortable: true,
    cell: (organization) => <Link to={organizationUrl(organization)}>{organization.name}</Link>,
  },
  {
    key: "slug",
    header: "Slug",
    sortable: true,
    cell: (organization) => <code>{organization.slug}</code>,
  },
  {
    key: "members",
    header: "Members",
    align: "end",
    cell: (organization) => organization.memberCount || 0,
  },
];

export default function Organizations() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const list = usePagedList(loadOrganizations, { sortBy: "name" });

  const deleteOrganization = async (organization: Organization) => {
    const confirmed = await confirm({
      title: `Delete ${organization.name}?`,
      description: "Every member loses access through it. This cannot be undone.",
      confirmLabel: "Delete organization",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(
      () => adminApiService.deleteOrganization(organization.organizationId),
      { success: "Organization deleted", failure: "Unable to delete organization" }
    );
    if (deleted) list.reload();
  };

  const create = (
    <Button asChild>
      <Link to="/organizations/new">
        <Plus aria-hidden="true" /> New organization
      </Link>
    </Button>
  );

  return (
    <ListPage
      title="Organizations"
      description="Groups of people who share roles and sign-in rules."
      noun="organizations"
      actions={create}
      list={list}
      columns={columns}
      rowKey={(organization) => organization.organizationId}
      rowLabel={(organization) => organization.name}
      rowActions={(organization) => [
        { key: "edit", label: "Manage", onSelect: () => navigate(organizationUrl(organization)) },
        {
          key: "delete",
          label: "Delete",
          danger: true,
          separated: true,
          onSelect: () => void deleteOrganization(organization),
        },
      ]}
      empty={<EmptyState icon={<Building2 />} title="No organizations yet" action={create} />}
    />
  );
}
