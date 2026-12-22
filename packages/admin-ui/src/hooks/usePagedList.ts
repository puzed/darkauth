import type { SortOrder } from "@DarkAuth/ui";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/attempt";
import { logger } from "@/services/logger";

export type ListQuery = {
  page: number;
  limit: number;
  search?: string;
  sortBy: string;
  sortOrder: SortOrder;
};

export type ListPageResult<Row> = {
  rows: Row[];
  pagination: { page: number; totalPages: number; total: number };
};

export function usePagedList<Row>(
  load: (query: ListQuery) => Promise<ListPageResult<Row>>,
  initial: { sortBy: string; sortOrder?: SortOrder }
) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [query, setQuery] = useState<ListQuery>({
    page: 1,
    limit: 20,
    sortBy: initial.sortBy,
    sortOrder: initial.sortOrder ?? "asc",
  });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = search.trim() || undefined;
      setQuery((current) =>
        current.search === next ? current : { ...current, page: 1, search: next }
      );
    }, 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    if (revision >= 0) setLoading(true);
    load(query)
      .then((result) => {
        if (cancelled) return;
        if (result.rows.length === 0 && query.page > 1) {
          setQuery((current) => ({ ...current, page: 1 }));
          return;
        }
        setRows(result.rows);
        setTotalPages(result.pagination.totalPages);
        setTotal(result.pagination.total);
        setError(null);
      })
      .catch((loadError) => {
        if (cancelled) return;
        logger.error(loadError, "Failed to load list");
        setError(errorMessage(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, query, revision]);

  const toggleSort = (key: string) =>
    setQuery((current) => ({
      ...current,
      page: 1,
      sortBy: key,
      sortOrder: current.sortBy === key && current.sortOrder === "asc" ? "desc" : "asc",
    }));

  return {
    rows,
    loading,
    error,
    search,
    setSearch,
    searching: !!query.search,
    query,
    total,
    totalPages,
    toggleSort,
    setPage: (page: number) => setQuery((current) => ({ ...current, page })),
    reload: useCallback(() => setRevision((current) => current + 1), []),
  };
}

export type PagedList<Row> = ReturnType<typeof usePagedList<Row>>;
