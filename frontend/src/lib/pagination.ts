import { z } from "zod";
import type { PaginatedResponse, PaginationResult } from "@/lib/api/types";

export function nextPageByHash(limit: number) {
  return (
    last: PaginatedResponse<{ hash: string }>,
    pages: PaginatedResponse<{ hash: string }>[],
    requestedPage: number,
  ) => {
    if (
      last.pagination.page !== requestedPage ||
      last.pagination.limit !== limit ||
      last.resultSet.length !== limit
    )
      return undefined;
    const previous = new Set(
      pages
        .slice(0, -1)
        .flatMap((page) => page.resultSet.map((row) => row.hash)),
    );
    return last.resultSet.some((row) => !previous.has(row.hash))
      ? requestedPage + 1
      : undefined;
  };
}

export const DEFAULT_PAGE_SIZE = 25;
export const PAGE_SIZE_OPTIONS = [DEFAULT_PAGE_SIZE, 10, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export const paginationSearchSchema = z.object({
  page: z.number().int().min(1).catch(1).default(1),
  limit: z
    .union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)])
    .catch(DEFAULT_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export type PaginationSearch = z.infer<typeof paginationSearchSchema>;

export function getPageCount(pagination: PaginationResult | undefined): number {
  if (!pagination) return 0;
  return Math.ceil(pagination.total / pagination.limit);
}
