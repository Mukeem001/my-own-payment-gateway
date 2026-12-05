import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import { subscribeToApiUpdates } from '@/services/api';
import type {
  PageMetadata,
  PageRequest,
  PaginatedResponse,
} from '@/types/payment';

export function useApiResource<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    void load()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to load data.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [load, refreshKey]);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => subscribeToApiUpdates(refresh), [refresh]);

  return { data, setData, loading, error, refresh };
}

type IdentifiedItem = { id: string };
type LoadPage<T> = (page: PageRequest) => Promise<PaginatedResponse<T>>;

export function usePaginatedApiResource<T extends IdentifiedItem>(
  loadPage: LoadPage<T>,
  pageSize = 10,
) {
  const [data, setData] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [meta, setMeta] = useState<PageMetadata | undefined>();
  const dataRef = useRef<T[] | null>(null);
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const updateData = useCallback((update: SetStateAction<T[] | null>) => {
    setData((current) => {
      const next = typeof update === 'function' ? update(current) : update;
      dataRef.current = next;
      return next;
    });
  }, []);

  const loadFirstPage = useCallback(async (preserveLoaded: boolean) => {
    const generation = ++generationRef.current;
    try {
      const page = await loadPage({ limit: pageSize, offset: 0 });
      if (!mountedRef.current || generation !== generationRef.current) return;

      const existing = dataRef.current;
      const pageIds = new Set(page.items.map((item) => item.id));
      const remaining = preserveLoaded && existing
        ? existing.filter((item) => !pageIds.has(item.id))
        : [];
      updateData([...page.items, ...remaining]);
      setHasMore(page.hasMore || remaining.length > 0);
      setMeta(page.meta);
    } catch (cause: unknown) {
      if (mountedRef.current && generation === generationRef.current) {
        setError(cause instanceof Error ? cause.message : 'Unable to load data.');
      }
    } finally {
      if (mountedRef.current && generation === generationRef.current) setLoading(false);
    }
  }, [loadPage, pageSize, updateData]);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    return loadFirstPage(true);
  }, [loadFirstPage]);

  const loadMore = useCallback(async () => {
    const existing = dataRef.current;
    if (!hasMore || loading || loadingMoreRef.current || !existing) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const generation = generationRef.current;
    try {
      const page = await loadPage({ limit: pageSize, offset: existing.length });
      if (!mountedRef.current || generation !== generationRef.current) return;

      updateData((current) => {
        const currentItems = current ?? [];
        const currentIds = new Set(currentItems.map((item) => item.id));
        return [
          ...currentItems,
          ...page.items.filter((item) => !currentIds.has(item.id)),
        ];
      });
      setHasMore(page.hasMore);
      if (page.meta) setMeta(page.meta);
    } catch (cause: unknown) {
      if (mountedRef.current && generation === generationRef.current) {
        setError(cause instanceof Error ? cause.message : 'Unable to load more data.');
      }
    } finally {
      loadingMoreRef.current = false;
      if (mountedRef.current) setLoadingMore(false);
    }
  }, [hasMore, loadPage, loading, pageSize, updateData]);

  useEffect(() => {
    mountedRef.current = true;
    void loadFirstPage(false);
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
    };
  }, [loadFirstPage]);

  useEffect(() => subscribeToApiUpdates(() => { void refresh(); }), [refresh]);

  return {
    data,
    setData: updateData,
    loading,
    loadingMore,
    error,
    hasMore,
    meta,
    setMeta,
    refresh,
    loadMore,
  };
}
