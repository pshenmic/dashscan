import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "./client";

const proposal = z.object({
  hash: z.string().regex(/^[a-f0-9]{64}$/i),
  name: z.string(),
  title: z.string().nullish(),
  owner_username: z.string().nullish(),
  dw_url: z.string().nullish(),
  dw_url_comments: z.string().nullish(),
  comment_amount: z.number().int().nonnegative().nullish(),
  total_payment_count: z.number().int().positive().nullish().catch(null),
  remaining_payment_count: z.number().int().nonnegative().nullish().catch(null),
  date_end: z.string().nullish(),
  date_added: z.string().nullish(),
  monthly_amount: z.number().nonnegative().nullish(),
  yes: z.number().int().nonnegative().nullish(),
  no: z.number().int().nonnegative().nullish(),
  abstain: z.number().int().nonnegative().nullish(),
});

export type CentralProposal = z.infer<typeof proposal>;

export const centralCache = {
  staleTime: 15 * 60_000,
  gcTime: 30 * 60_000,
  retry: false,
  refetchOnWindowFocus: false,
};

export function centralLink(value?: string | null) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (
    url.origin === "https://www.dashcentral.org" ||
    url.origin === "https://dashcentral.org"
  )
    return url.href;
}

let rateLimited = false;

async function centralRequest(path: string, signal: AbortSignal) {
  const response = await apiFetch(
    `https://www.dashcentral.org/api/v1/${path}`,
    {
      signal,
      referrerPolicy: "no-referrer",
      credentials: "omit",
    },
  );
  if (response.status === 429) rateLimited = true;
  if (!response.ok) throw new Error("DashCentral unavailable");
  return response.json();
}

const details = proposal.extend({
  description_base64_html: z.string().nullish(),
});

export function centralProposalOptions(hash: string, background = false) {
  return queryOptions({
    ...centralCache,
    queryKey: ["dashcentral", "proposal", hash],
    queryFn: async ({ signal }) => {
      if (background && rateLimited) throw new Error("DashCentral rate limit");
      const result = await centralRequest(
        `proposal?hash=${encodeURIComponent(hash)}`,
        signal,
      );
      if (result.proposal?.hash !== hash) return null;
      return details.parse(result.proposal);
    },
  });
}

export async function centralList(signal: AbortSignal, page?: number) {
  const result = await centralRequest(
    page == null ? "budget" : `budgethistory?pageid=${page}`,
    signal,
  );
  if (result.status === "error" || !Array.isArray(result.proposals))
    throw new Error("DashCentral proposals unavailable");
  return z.array(proposal).parse(result.proposals);
}
