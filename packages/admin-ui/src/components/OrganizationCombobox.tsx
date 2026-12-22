import { Combobox } from "@DarkAuth/ui";
import { useCallback, useEffect, useState } from "react";
import adminApiService, { type Organization } from "@/services/api";

export default function OrganizationCombobox({
  value,
  onValueChange,
  placeholder = "Select an organization",
  exclude = [],
  disabled,
}: {
  value: string;
  onValueChange: (value: string, organization?: Organization) => void;
  placeholder?: string;
  exclude?: string[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Organization | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [search]);

  const load = useCallback(async (nextPage: number, term: string) => {
    const response = await adminApiService.getOrganizationsPaged({
      page: nextPage,
      limit: 25,
      search: term || undefined,
      sortBy: "name",
      sortOrder: "asc",
    });
    return response;
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    load(1, query)
      .then((response) => {
        if (cancelled) return;
        setOrganizations(response.organizations);
        setPage(1);
        setTotalPages(response.pagination.totalPages);
      })
      .catch(() => {
        if (!cancelled) setOrganizations([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, open, query]);

  useEffect(() => {
    if (!value || selected?.organizationId === value) return;
    let cancelled = false;
    adminApiService
      .getOrganization(value)
      .then((organization) => {
        if (!cancelled) setSelected(organization);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selected, value]);

  const loadMore = () => {
    setLoading(true);
    load(page + 1, query)
      .then((response) => {
        setOrganizations((current) => [...current, ...response.organizations]);
        setPage(page + 1);
        setTotalPages(response.pagination.totalPages);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  return (
    <Combobox
      value={value}
      onValueChange={(next) => {
        const organization = organizations.find((item) => item.organizationId === next);
        if (organization) setSelected(organization);
        onValueChange(next, organization);
      }}
      onOpenChange={setOpen}
      placeholder={placeholder}
      selectedLabel={selected?.organizationId === value ? selected.name : undefined}
      searchLabel="Search organizations"
      emptyLabel="No organizations found"
      search={search}
      onSearchChange={setSearch}
      loading={loading}
      onLoadMore={page < totalPages ? loadMore : undefined}
      disabled={disabled}
      options={organizations
        .filter((organization) => !exclude.includes(organization.organizationId))
        .map((organization) => ({
          value: organization.organizationId,
          label: organization.name,
          detail: organization.slug,
        }))}
    />
  );
}
