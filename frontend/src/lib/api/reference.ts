export type Endpoint = {
  method: "GET" | "POST";
  path: string;
  description: string;
  params: string[];
};

function get(path: string, description: string, ...params: string[]): Endpoint {
  return { method: "GET", path, description, params };
}

function post(
  path: string,
  description: string,
  ...params: string[]
): Endpoint {
  return { method: "POST", path, description, params };
}

const pagination = ["page", "limit", "order"];
const period = ["timestamp_start", "timestamp_end"];
const interval = [...period, "intervals_count"];
const wallet = ["xpub", "gap_limit"];

export const apiGroups: Record<string, Endpoint[]> = {
  Blocks: [
    get("/blocks", "List blocks", ...pagination, "superblock"),
    get("/block/:hash", "Block by hash"),
    get("/blocks/:height/reward", "Get the reward breakdown at a block height"),
    get(
      "/blocks/transactions/chart",
      "Get average transactions per block over time",
      ...interval,
    ),
  ],
  Transactions: [
    get(
      "/transactions",
      "List confirmed transactions",
      ...pagination,
      "transaction_type",
      "block_height",
      "coinjoin",
      "multisig",
    ),
    get("/transaction/:hash", "Find a transaction by its hash"),
    post("/transaction/broadcast", "Broadcast a signed transaction", "hex"),
    get("/events/isdLock/:hash", "Stream a live InstantSend lock (SSE)"),
    get(
      "/transactions/height/:height",
      "List transactions in a block",
      ...pagination,
    ),
    get(
      "/transactions/mempool",
      "List unconfirmed transactions",
      ...pagination,
    ),
    get(
      "/transactions/stats",
      "Get transaction statistics for a period",
      ...period,
    ),
    get(
      "/transactions/assetlocks/stats",
      "Get asset lock and unlock statistics",
      ...period,
    ),
    get(
      "/transactions/chart",
      "Get transaction counts over time",
      ...interval,
      "running_total",
    ),
  ],
  Addresses: [
    get("/addresses", "List indexed addresses", ...pagination),
    get("/address/:address", "Get an address summary"),
    get(
      "/address/:address/payouts",
      "List coinbase payouts for an address",
      ...pagination,
    ),
    get(
      "/addresses/payouts",
      "Get recent coinbase payouts and lifetime totals for addresses",
      "addresses",
    ),
    get(
      "/address/:address/transactions",
      "List transactions for an address",
      ...pagination,
      "transaction_type",
    ),
    get(
      "/address/:address/balance/chart",
      "Get address balance history",
      ...interval,
    ),
    get(
      "/address/:address/utxo",
      "List unspent outputs for an address",
      ...pagination,
    ),
    get(
      "/addresses/info",
      "Get summaries for a comma-separated address list",
      "addresses",
    ),
    get(
      "/addresses/utxo",
      "Get unspent outputs for a comma-separated address list",
      "addresses",
    ),
    get("/addresses/chart", "Get new address counts over time", ...interval),
    get(
      "/addresses/rich-list",
      "Get ranked balances and their share of UTXO value",
      ...pagination,
    ),
    get(
      "/addresses/activity",
      "List active addresses over a period",
      ...pagination,
      ...period,
    ),
  ],
  Masternodes: [
    get(
      "/masternodes",
      "List and filter registered masternodes",
      ...pagination,
      "status",
      "type",
      "country",
      "last_paid_before",
      "has_penalty",
      "owner_address",
      "voting_address",
      "collateral_address",
      "pub_key_operator",
    ),
    get("/masternodes/stats", "Get masternode statistics"),
    get(
      "/masternode/:proTxHash/transactions",
      "List masternode transactions",
      ...pagination,
    ),
    get("/masternode/:proTxHash/votes", "Get governance votes by masternode"),
  ],
  Governance: [
    get("/governance/budget", "Get the governance cycle budget"),
    get(
      "/governance/proposals",
      "List governance proposals",
      "proposalType",
      "order",
      "order_by",
    ),
    get("/governance/proposal/:hash", "Get a governance proposal by hash"),
    post(
      "/governance/proposal/:hash/vote",
      "Submit a signed masternode funding vote",
      "collateralTxId",
      "collateralIndex",
      "outcome",
      "time",
      "signature",
    ),
    get(
      "/governance/proposal/:hash/votes/chart",
      "Get proposal votes over time",
      ...interval,
      "running_total",
    ),
    get(
      "/governance/proposals/stats",
      "Get proposal activity statistics",
      ...period,
    ),
  ],
  Peers: [
    get(
      "/peers",
      "List peers discovered by the crawler",
      ...pagination,
      "available",
      "country",
      "user_agent",
      "ip",
    ),
    get("/peers/user-agents", "List peer user agents", ...pagination),
  ],
  Market: [
    get("/price/:currency", "Get the DASH price in USD or BTC"),
    get("/price/:currency/chart", "Get historical DASH prices in USD or BTC"),
    get("/marketcap/:currency", "Get DASH market capitalization in USD or BTC"),
    get(
      "/marketcap/:currency/chart",
      "Get historical market capitalization in USD or BTC",
    ),
    get("/volume/:currency", "Get DASH trading volume in USD or BTC"),
    get(
      "/volume/:currency/chart",
      "Get historical trading volume in USD or BTC",
    ),
  ],
  "Chain & search": [
    get("/status", "Get network and indexer status"),
    get("/chain/stats", "Get chain statistics"),
    get("/chain/stats/chart", "Get historical chain statistics", ...interval),
    get("/chain/deployments", "Get Dash Core deployment states"),
    get("/supply", "Get DASH supply from the UTXO set"),
    get("/search", "Search indexed chain data", "query"),
  ],
  XPUB: [
    post(
      "/xpub",
      "Get a wallet summary from its extended public key",
      ...wallet,
    ),
    post(
      "/xpub/addresses",
      "List addresses derived from an extended public key",
      ...wallet,
      "page",
      "limit",
    ),
    post(
      "/xpub/utxo",
      "List unspent outputs for an extended public key",
      ...wallet,
      "page",
      "limit",
    ),
    post(
      "/xpub/transactions",
      "List wallet transactions using cursor pagination",
      ...wallet,
      "limit",
      "cursor",
    ),
  ],
};
