import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import { transactionsQueryOptions } from "@/lib/api/transactions";
import type { Network } from "@/lib/store";

export async function refreshMempool(
  queryClient: QueryClient,
  queryKey: QueryKey,
  params: { network: Network; limit: number; order: "asc" | "desc" },
  canApply: () => boolean,
) {
  const previous = queryClient.getQueryData<InfiniteData<unknown>>(queryKey);
  if (!previous?.pages.length) return;
  const size = params.limit;
  const batchSize = Math.min(100, previous.pages.length * size);
  const pages = [];
  for (
    let offset = 0;
    offset < previous.pages.length * size;
    offset += batchSize
  ) {
    const batch = await queryClient.fetchQuery({
      ...transactionsQueryOptions({
        network: params.network,
        order: params.order,
        unconfirmed: true,
        limit: batchSize,
        page: offset / batchSize + 1,
      }),
      staleTime: 0,
    });
    if (
      !canApply() ||
      queryClient.isFetching({ queryKey, exact: true }) ||
      queryClient.getQueryData(queryKey) !== previous
    )
      return;
    const { total } = batch.pagination;
    for (
      let start = 0;
      start < batch.resultSet.length || !pages.length;
      start += size
    ) {
      pages.push({
        resultSet: batch.resultSet.slice(start, start + size),
        pagination: { page: pages.length + 1, limit: size, total },
      });
      if (pages.length === previous.pages.length) break;
    }
    if (batch.resultSet.length < batchSize || offset + batchSize >= total)
      break;
  }
  queryClient.setQueryData(queryKey, {
    pages,
    pageParams: previous.pageParams.slice(0, pages.length),
  });
  return pages[0].resultSet;
}
