import { useInfiniteQuery } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import type { Page } from '../api/types';

/** Cursor tabanlı sayfalı liste */
export function usePaged<T>(key: unknown[], path: string, params: Record<string, unknown> = {}) {
  const q = useInfiniteQuery({
    queryKey: [...key, params],
    queryFn: ({ pageParam }) => api<Page<T>>(`${path}${qs({ ...params, cursor: pageParam })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [] };
}
