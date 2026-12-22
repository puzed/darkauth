import {
  type Column,
  DataTable,
  EmptyState,
  type MenuItem,
  Page,
  PageHeader,
  Pagination,
  RowMenu,
  Section,
  Toolbar,
} from "@DarkAuth/ui";
import type { ReactNode } from "react";
import type { PagedList } from "@/hooks/usePagedList";

export default function ListPage<Row>({
  title,
  description,
  actions,
  noun,
  list,
  columns,
  rowKey,
  rowLabel,
  rowActions,
  empty,
  filters,
  filtered,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  noun: string;
  list: PagedList<Row>;
  columns: Array<Column<Row>>;
  rowKey: (row: Row) => string;
  rowLabel?: (row: Row) => string;
  rowActions?: (row: Row) => MenuItem[];
  empty: ReactNode;
  filters?: ReactNode;
  filtered?: boolean;
  children?: ReactNode;
}) {
  const plainEmpty = !list.searching && !filtered;
  const showToolbar = !plainEmpty || list.loading || list.rows.length > 0;

  return (
    <Page>
      <PageHeader title={title} count={list.total} description={description} actions={actions} />
      {showToolbar && (
        <Toolbar
          search={list.search}
          onSearchChange={list.setSearch}
          searchLabel={`Search ${noun}`}
        >
          {filters}
        </Toolbar>
      )}
      <Section flush>
        <DataTable
          label={title}
          columns={columns}
          rows={list.rows}
          rowKey={rowKey}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          sortBy={list.query.sortBy}
          sortOrder={list.query.sortOrder}
          onSort={list.toggleSort}
          actions={
            rowActions && rowLabel
              ? (row) => <RowMenu label={`Actions for ${rowLabel(row)}`} items={rowActions(row)} />
              : undefined
          }
          empty={
            plainEmpty ? (
              empty
            ) : (
              <EmptyState title={`No ${noun} match`}>Try a different search or filter.</EmptyState>
            )
          }
        />
      </Section>
      <Pagination
        page={list.query.page}
        totalPages={list.totalPages}
        total={list.total}
        onPageChange={list.setPage}
      />
      {children}
    </Page>
  );
}
