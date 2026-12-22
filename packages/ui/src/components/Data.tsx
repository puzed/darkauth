import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  Search,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { Button, IconButton } from "./Button";
import styles from "./Data.module.css";
import { Alert, EmptyState, Skeleton } from "./Feedback";
import { Input } from "./Field";

export type SortOrder = "asc" | "desc";

export type Column<Row> = {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  sortable?: boolean;
  align?: "start" | "end";
  secondary?: boolean;
};

export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  sortBy,
  sortOrder,
  onSort,
  actions,
  loading,
  error,
  onRetry,
  empty,
}: {
  label: string;
  columns: Array<Column<Row>>;
  rows: Row[];
  rowKey: (row: Row) => string;
  sortBy?: string;
  sortOrder?: SortOrder;
  onSort?: (key: string) => void;
  actions?: (row: Row) => ReactNode;
  loading?: boolean;
  error?: ReactNode;
  onRetry?: () => void;
  empty?: ReactNode;
}) {
  if (error) {
    return (
      <Alert
        tone="danger"
        action={
          onRetry && (
            <Button variant="secondary" size="compact" onClick={onRetry}>
              Try again
            </Button>
          )
        }
      >
        {error}
      </Alert>
    );
  }
  if (!loading && rows.length === 0) {
    if (typeof empty === "string") return <EmptyState title={empty} />;
    return empty ?? <EmptyState title="Nothing here yet" />;
  }

  return (
    <section className={styles.scroll} aria-label={label} aria-busy={loading || undefined}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((column) => {
              const active = sortBy === column.key;
              const Icon = active ? (sortOrder === "desc" ? ArrowDown : ArrowUp) : ChevronsUpDown;
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={cx(
                    column.align === "end" && styles.end,
                    column.secondary && styles.secondary
                  )}
                  aria-sort={
                    active ? (sortOrder === "desc" ? "descending" : "ascending") : undefined
                  }
                >
                  {column.sortable && onSort ? (
                    <button
                      type="button"
                      className={styles.sort}
                      onClick={() => onSort(column.key)}
                    >
                      {column.header}
                      <Icon size={14} aria-hidden="true" />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
            {actions && (
              <th scope="col" className={styles.actions}>
                <span className={styles.visuallyHidden}>Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0
            ? ["first", "second", "third"].map((key) => (
                <tr key={key}>
                  {columns.map((column) => (
                    <td key={column.key} className={cx(column.secondary && styles.secondary)}>
                      <Skeleton width="70%" />
                    </td>
                  ))}
                  {actions && <td />}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cx(
                        column.align === "end" && styles.end,
                        column.secondary && styles.secondary
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  {actions && <td className={styles.actions}>{actions(row)}</td>}
                </tr>
              ))}
        </tbody>
      </table>
    </section>
  );
}

export function CellText({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <div className={styles.cellText}>
      <span className={styles.cellTitle}>{title}</span>
      {detail && <span className={styles.cellDetail}>{detail}</span>}
    </div>
  );
}

export function Toolbar({
  search,
  onSearchChange,
  searchLabel = "Search",
  maxLength = 128,
  children,
}: {
  search?: string;
  onSearchChange?: (value: string) => void;
  searchLabel?: string;
  maxLength?: number;
  children?: ReactNode;
}) {
  return (
    <div className={styles.toolbar}>
      {onSearchChange && (
        <div className={styles.search}>
          <Input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search ?? ""}
            maxLength={maxLength}
            leading={<Search aria-hidden="true" />}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
      )}
      {children}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total?: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pagination" className={styles.pagination}>
      <span aria-live="polite">
        Page {page} of {totalPages}
        {total !== undefined && ` (${total} total)`}
      </span>
      <div className={styles.paginationButtons}>
        <Button
          variant="secondary"
          size="compact"
          icon={<ChevronLeft aria-hidden="true" />}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="compact"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function DetailList({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className={styles.details}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ItemList({
  label,
  items,
}: {
  label?: string;
  items: Array<{
    key: string;
    icon?: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
  }>;
}) {
  return (
    <ul aria-label={label} className={styles.items}>
      {items.map((item) => (
        <li key={item.key} className={item.className}>
          {item.icon && (
            <span aria-hidden="true" className={styles.itemIcon}>
              {item.icon}
            </span>
          )}
          <div className={styles.itemText}>
            <span className={styles.itemTitle}>{item.title}</span>
            {item.description && <span className={styles.itemDescription}>{item.description}</span>}
          </div>
          {item.action && <div className={styles.itemAction}>{item.action}</div>}
        </li>
      ))}
    </ul>
  );
}

export function Copyable({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <span className={styles.copyable}>
      <code>{value}</code>
      <IconButton
        label={copied ? `${label} copied` : `Copy ${label}`}
        size="compact"
        onClick={() => void copy().catch(() => setCopied(false))}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </IconButton>
      <span role="status" className={styles.visuallyHidden}>
        {copied ? `${label} copied` : ""}
      </span>
    </span>
  );
}
