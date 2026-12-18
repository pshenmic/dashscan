import { z } from "zod";
import { apiFetch, getBaseUrl } from "./api/client";
import type { ResultCard, Tool } from "./ask";
import { formatDuffs, formatHashRate, formatNumber } from "./format";
import { defaultNetwork } from "./store";

const count = z.number().int().nonnegative();

async function fetchData(path: string, signal?: AbortSignal) {
  const response = await apiFetch(new URL(path, getBaseUrl(defaultNetwork)), {
    timeoutMs: 8000,
    signal,
    redirect: "error",
  });
  if (!response.ok) throw new Error("DashScan unavailable");
  return response.json();
}

function summary(
  metric: string,
  rows: Record<string, string[]>,
  path: string,
  action: string,
) {
  const [title, value] = rows[metric];
  return {
    title,
    value,
    details: Object.entries(rows)
      .filter(([name]) => name !== metric)
      .map(([, row]) => row),
    path,
    action,
  };
}

const historyLabels = {
  hashRate: "Hashrate",
  difficulty: "Difficulty",
  transactionsPerSecond: "TPS",
  utxoCount: "Unspent outputs",
  peers: "Reachable peers",
};

async function history(
  tool: Extract<Tool, { name: "history" }>,
  signal?: AbortSignal,
): Promise<ResultCard | null> {
  const { metric, days, previous } = tool;
  const day = 86400000;
  const end = Math.floor(Date.now() / day) * day - (previous ? days * day : 0);
  const start = end - days * day;
  const range = new URLSearchParams({
    timestamp_start: new Date(start).toISOString(),
    timestamp_end: new Date(end).toISOString(),
    intervals_count: String(days),
  });
  const rows = z
    .array(
      z.object({
        timestamp: z.iso.datetime(),
        data: z.record(z.string(), z.unknown()).nullable(),
      }),
    )
    .parse(await fetchData(`/chain/stats/chart?${range}`, signal));
  const byTime = new Map(
    rows.map((row) => [Date.parse(row.timestamp), row.data?.[metric]]),
  );
  const format = (value: number) =>
    metric === "hashRate"
      ? formatHashRate(value)
      : formatNumber(value, { maximumFractionDigits: 4 });
  const series = Array.from({ length: days }, (_, index) => {
    const time = start + index * day;
    const raw = byTime.get(time);
    const parsed = typeof raw === "string" && raw.trim() ? Number(raw) : raw;
    const value =
      typeof parsed === "number" &&
      Number.isFinite(parsed) &&
      parsed >= 0 &&
      (parsed > 0 || metric === "transactionsPerSecond")
        ? parsed
        : null;
    return {
      date: new Date(time).toISOString().slice(0, 10),
      value,
      label: value === null ? "No data" : format(value),
    };
  });
  const valid = series.filter((point) => point.value !== null);
  if (!valid.length) return null;
  const first = series[0].value;
  const last = series[days - 1].value;
  const details = [
    [series[0].date, series[0].label],
    [series[days - 1].date, series[days - 1].label],
    ["Coverage", `${valid.length} / ${days}`],
  ];
  if (first !== null && first > 0 && last !== null)
    details.push(["Change", `${((last / first - 1) * 100).toFixed(2)}%`]);
  return {
    title: `${historyLabels[metric]} · ${previous ? "previous " : ""}${days}D · UTC`,
    value: series[days - 1].label,
    series,
    details,
    path: "/statistics",
    action: "Explore statistics",
  };
}

const page = z.object({ pagination: z.object({ total: count }) });
const blockSchema = z.object({
  height: count,
  hash: z.string().regex(/^[a-f0-9]{64}$/i),
  size: count,
  txCount: count,
});
const duffs = z.string().regex(/^\d+$/).transform(Number).pipe(count);

export async function execute(
  tool: Tool,
  signal?: AbortSignal,
): Promise<ResultCard | null> {
  const read = (path: string) => fetchData(path, signal);
  if (tool.name === "history") return history(tool, signal);
  if (tool.name === "address") {
    const { id, outputs } = tool;
    if (!(defaultNetwork === "mainnet" ? /^[X7]/ : /^[y8]/).test(id))
      return null;
    const link = { path: `/address/${id}`, action: "Explore address" };
    if (outputs) {
      const entries = z
        .array(z.object({ address: z.literal(id), amount: duffs }))
        .parse(await read(`/addresses/utxo?addresses=${id}`));
      return {
        ...link,
        title: "Unspent outputs",
        value: formatNumber(entries.length),
        details: [
          [
            "Total",
            `${formatDuffs(entries.reduce((sum, row) => sum + row.amount, 0))} DASH`,
          ],
        ],
      };
    }
    const [info] = z
      .array(
        z.object({ address: z.literal(id), balance: duffs, txCount: count }),
      )
      .parse(await read(`/addresses/info?addresses=${id}`));
    return info
      ? {
          ...link,
          title: "Address balance",
          value: `${formatDuffs(info.balance)} DASH`,
          details: [["Transactions", formatNumber(info.txCount)]],
        }
      : null;
  }
  if (tool.name === "transaction") {
    const transaction = z
      .object({
        hash: z.literal(tool.id),
        confirmations: count.nullable(),
        blockHeight: count.nullable(),
        vIn: z.array(z.unknown()),
        vOut: z.array(z.object({ value: count })),
      })
      .parse(await read(`/transaction/${tool.id}`));
    return {
      title: "Transaction outputs",
      value: `${formatDuffs(transaction.vOut.reduce((sum, row) => sum + row.value, 0))} DASH`,
      details: [
        ["Inputs", String(transaction.vIn.length)],
        ["Outputs", String(transaction.vOut.length)],
        [
          "Block",
          transaction.blockHeight === null
            ? "Not indexed"
            : `#${formatNumber(transaction.blockHeight)}`,
        ],
        ["Confirmations", String(transaction.confirmations ?? "Unknown")],
      ],
      path: `/transactions/${tool.id}`,
      action: "Trace funds",
    };
  }
  if (tool.name === "masternodes") {
    const params = new URLSearchParams({ limit: "1" });
    if (tool.country) params.set("country", tool.country);
    if (tool.type !== "all") params.set("type", tool.type);
    if (tool.status === "enabled") params.set("status", "ENABLED");
    const { total } = page.parse(
      await read(`/masternodes?${params}`),
    ).pagination;
    const region = tool.country
      ? new Intl.DisplayNames("en", { type: "region" }).of(tool.country)
      : "Worldwide";
    return {
      title: `${region} · ${tool.status} ${tool.type === "all" ? "masternodes" : tool.type}`,
      value: formatNumber(total),
      comparison: {
        unit: tool.status + tool.type,
        value: total,
        worldwide: !tool.country,
      },
      details: [],
      path: "/masternodes",
      action: "Explore masternodes",
    };
  }
  if (tool.name === "block") {
    const { block } = z
      .object({ block: blockSchema.nullable() })
      .parse(await read(`/search?query=${tool.height}`));
    if (!block || block.height !== tool.height) return null;
    return {
      title: `Block #${formatNumber(block.height)}`,
      value: `${formatNumber(block.txCount)} transactions`,
      details: [["Size", `${formatNumber(block.size)} B`]],
      path: `/blocks/${block.hash}`,
      action: "View block",
    };
  }
  const { metric } = tool;
  if (metric === "peers") {
    const { total } = page.parse(await read("/peers?limit=1")).pagination;
    return {
      title: "Indexed peers",
      value: formatNumber(total),
      details: [],
      path: "/peers",
      action: "Explore peers",
    };
  }
  if (metric === "budget") {
    const budget = z
      .object({
        totalBudget: z.number(),
        totalRequested: z.number(),
        enoughVotesAndFundsTotal: z.number(),
        enoughVotesAndFundsCount: count,
        requiredVotes: count,
      })
      .parse(await read("/governance/budget"));
    const dash = (value: number) =>
      `${formatNumber(value, { maximumFractionDigits: 8 })} DASH`;
    return {
      title: "DAO cycle budget",
      value: dash(budget.totalBudget),
      details: [
        ["Requested", dash(budget.totalRequested)],
        ["Projected", dash(budget.enoughVotesAndFundsTotal)],
        ["Projected proposals", String(budget.enoughVotesAndFundsCount)],
        ["Vote threshold", String(budget.requiredVotes)],
      ],
      path: "/dao",
      action: "View proposals",
    };
  }
  if (metric === "scope" || metric === "unavailable") return null;
  if (metric === "blockCount" || metric === "height") {
    const { latestHeight } = z
      .object({ latestHeight: count })
      .parse(await read("/chain/stats"));
    return summary(
      metric,
      {
        blockCount: ["Total blocks", formatNumber(latestHeight + 1)],
        height: ["Indexed height", `#${formatNumber(latestHeight)}`],
      },
      "/blocks",
      "Explore blocks",
    );
  }
  if (metric === "transactionCount" || metric === "transactions24h") {
    const daily = metric === "transactions24h";
    const total = daily
      ? z.object({ total: count }).parse(await read("/transactions/stats"))
          .total
      : page.parse(await read("/transactions?page=1&limit=1&order=desc"))
          .pagination.total;
    return {
      title: daily
        ? "Confirmed transactions · 24H"
        : "Total indexed transactions",
      value: daily ? formatNumber(total) : `≈ ${formatNumber(total)}`,
      details: [],
      path: "/transactions",
      action: "Explore transactions",
    };
  }
  if (
    [
      "enabled",
      "registered",
      "regular",
      "evo",
      "enabledRegular",
      "enabledEvo",
    ].includes(metric)
  ) {
    const stats = z
      .object({
        total: count,
        regular: count,
        evo: count,
        regularEnabled: count,
        evoEnabled: count,
      })
      .parse(await read("/masternodes/stats"));
    return summary(
      metric,
      {
        registered: ["Registered masternodes", formatNumber(stats.total)],
        enabled: [
          "Enabled masternodes",
          formatNumber(stats.regularEnabled + stats.evoEnabled),
        ],
        regular: ["Regular", formatNumber(stats.regular)],
        evo: ["Evonodes", formatNumber(stats.evo)],
        enabledRegular: ["Enabled regular", formatNumber(stats.regularEnabled)],
        enabledEvo: ["Enabled Evonodes", formatNumber(stats.evoEnabled)],
      },
      "/masternodes",
      "Explore masternodes",
    );
  }
  if (metric === "latest" || metric === "largest") {
    const limit = metric === "latest" ? 1 : 100;
    const { resultSet } = z
      .object({
        resultSet: z.array(blockSchema).length(limit),
      })
      .parse(await read(`/blocks?limit=${limit}&order=desc`));
    const block = resultSet.reduce((best, item) =>
      item.size > best.size ? item : best,
    );
    return {
      title:
        limit === 1
          ? "Latest indexed block"
          : "Largest by size · last 100 blocks",
      value: `#${formatNumber(block.height)}`,
      details: [
        ["Size", `${formatNumber(block.size)} B`],
        ["Transactions", formatNumber(block.txCount)],
      ],
      path: `/blocks/${block.hash}`,
      action: "View block",
    };
  }
  const stats = z
    .object({
      latestHeight: count,
      hashRate: z.string().or(z.number()),
      mempoolSize: count,
      transactionsPerSecond: z.number(),
      difficulty: z.number(),
    })
    .parse(await read("/chain/stats"));
  return summary(
    metric === "network" ? "height" : metric,
    {
      height: ["Indexed height", formatNumber(stats.latestHeight)],
      hashrate: ["Network hashrate", formatHashRate(stats.hashRate)],
      mempool: ["Mempool transactions", formatNumber(stats.mempoolSize)],
      tps: ["Transactions per second", String(stats.transactionsPerSecond)],
      difficulty: [
        "Difficulty",
        formatNumber(stats.difficulty, { maximumFractionDigits: 4 }),
      ],
    },
    "/statistics",
    "Explore statistics",
  );
}
