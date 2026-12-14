import type { Endpoint } from "./reference";

const descriptions: Record<string, string> = {
  page: "Page number, starting at 1.",
  limit: "Maximum number of records to return.",
  order: "Sort direction: asc or desc.",
  superblock:
    "true for superblocks only, false for ordinary blocks. Omit for both.",
  hash: "Required. The 64-character hash of the requested object.",
  hex: "Required. Signed raw transaction encoded as hex.",
  collateralTxId: "Required. Transaction ID of the masternode collateral.",
  collateralIndex: "Required. Zero-based collateral output index.",
  outcome: "Required. Funding vote: yes, no or abstain.",
  time: "Required. Unix timestamp used to sign the vote, in seconds.",
  signature:
    "Required. Base64-encoded 65-byte signature from the masternode voting key.",
  height: "Required. Block height on the selected network.",
  address: "Required. A Dash Core address on the selected network.",
  proTxHash: "Required. Masternode provider registration transaction hash.",
  currency: "Required. Quote currency: usd or btc.",
  timestamp_start: "Start of the time window, as an ISO 8601 timestamp.",
  timestamp_end: "End of the time window, as an ISO 8601 timestamp.",
  intervals_count: "Number of time buckets, from 2 to 100.",
  running_total: "Return cumulative totals instead of per-interval counts.",
  transaction_type:
    "Core transaction type, such as CLASSIC, COINBASE or ASSET_LOCK.",
  block_height: "Restrict results to a block height (minimum 1).",
  coinjoin: "Filter by CoinJoin classification (true or false).",
  multisig: "Filter by multisig classification (true or false).",
  addresses: "Required. Comma-separated list of up to 100 Dash addresses.",
  country: "Two-letter country code, such as US.",
  status: "Masternode status: ENABLED or POSE_BANNED.",
  type: "Masternode type: REGULAR or EVO.",
  last_paid_before: "Filter by last payment before this ISO 8601 timestamp.",
  has_penalty: "Filter by presence of a PoSe penalty (true or false).",
  owner_address: "One or more comma-separated owner addresses.",
  voting_address: "One or more comma-separated voting addresses.",
  collateral_address: "One or more comma-separated collateral addresses.",
  pub_key_operator:
    "One or more comma-separated operator public keys (96 hex characters each).",
  proposalType: "Governance filter: valid, funding, delete, endorsed or all.",
  order_by: "Sort by creation_time, name, votes or payment_amount.",
  available: "Filter by reachability at the last crawl (true or false).",
  user_agent:
    "Case-insensitive user agent filter, 3–64 letters, digits or spaces.",
  ip: "Filter by IPv4 address.",
  query: "Required. Alphanumeric search term, such as a block height or hash.",
  xpub: "Required. Network-specific extended public key. Never send a private key.",
  gap_limit: "Unused addresses to scan per branch, from 1 to 100 (default 20).",
  cursor:
    "Continue from the previous page’s pagination.nextCursor transaction hash.",
};

export function parameterDescription(path: string, name: string) {
  if (path === "/blocks") {
    if (name === "page") return "Page number, starting at 1. Default: 1.";
    if (name === "limit") return "Blocks per page, from 0 to 100. Default: 10.";
    if (name === "order") return "Height order: asc (default) or desc.";
  }
  if (path === "/block/:hash" && name === "hash")
    return "Required. The 64-character block hash, not the block height.";
  return descriptions[name];
}

const notFound: Record<string, string> = {
  "/block/:hash": "Block",
  "/blocks/:height/reward": "Block",
  "/transaction/:hash": "Transaction",
  "/address/:address": "Address",
  "/governance/proposal/:hash": "Proposal",
};
const rpcRoutes = new Set([
  "/chain/stats",
  "/chain/deployments",
  "/supply",
  "/blocks/:height/reward",
  "/addresses/rich-list",
  "/governance/budget",
  "/governance/proposals",
  "/governance/proposal/:hash",
  "/governance/proposal/:hash/vote",
  "/transaction/broadcast",
]);
export function statusRows({ path, params, method }: Endpoint) {
  const rows = [
    [
      "200",
      path === "/blocks"
        ? "Page returned. An empty page is not an error."
        : "Request succeeded.",
    ],
  ];
  if (params.length || path.includes(":")) {
    rows.push([
      "400",
      params.includes("xpub")
        ? "Invalid request body or extended public key for this network."
        : method === "POST"
          ? "Invalid request or rejection by Dash Core."
          : params.includes("timestamp_start")
            ? "Invalid parameters or start timestamp later than end timestamp."
            : "Invalid request parameters.",
    ]);
  }
  if (notFound[path])
    rows.push(["404", `{"error":"${notFound[path]} not found"}`]);
  rows.push([
    "500",
    path === "/transactions/stats"
      ? "No indexed transactions or an unexpected server error."
      : "Unexpected server error.",
  ]);
  if (path === "/status")
    rows.push(["503", 'Indexer is syncing: {"status":"syncing"}']);
  else if (/^\/(price|marketcap|volume)\//.test(path))
    rows.push(["503", "Market data provider unavailable."]);
  else if (rpcRoutes.has(path))
    rows.push(["503", "Dash Core backend unavailable."]);
  return rows;
}
