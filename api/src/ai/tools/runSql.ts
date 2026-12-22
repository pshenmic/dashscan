import { AI_SEARCH_MAX_ROWS } from '../../constants';
import { duffsToDash } from '../../utils';
import AssistantDAO from '../../dao/AssistantDAO';

// Every monetary column in the Core chain index is duffs (1 DASH = 1e8 duffs).
const DUFF_COLUMNS = ['amount', 'value', 'balance', 'received', 'sent', 'fees', 'fee', 'coinjoin_amount', 'credit_pool_balance', 'amount_duffs', 'total_amount'];

export const runSql = {
  description: 'Run a single read-only SELECT query against the explorer PostgreSQL database and return the rows as JSON. Use ONLY when no explorer tool fits: custom aggregates, top-N by count, custom joins. Monetary columns are in duffs (1 DASH = 100000000 duffs); rows also carry ready *_dash values — use those instead of converting yourself. Queries are cost-checked before execution: filter and sort by indexed columns, prefer rollup tables over raw scans.',
  properties: { sql: { type: 'string', description: 'A single SELECT (or WITH ... SELECT) statement, with LIMIT 100. For category counts select the raw grouping field AS label and COUNT(*) AS metric. No CASE translations or flag counters. For the last N days use WITH tip AS (SELECT timestamp AS ts FROM blocks ORDER BY height DESC LIMIT 1), join block_height to blocks b on b.height, CROSS JOIN tip and filter b.timestamp BETWEEN tip.ts - the requested interval AND tip.ts.' } },
  required: ['sql'],
  deps: ['assistantDAO'],
  dataAccess: true,

  handler: async ({ assistantDAO }: { assistantDAO: AssistantDAO }, { sql }: any) => {
    const rows = (await assistantDAO.executeSql(sql)).slice(0, AI_SEARCH_MAX_ROWS);

    return rows.map((row: any) => {
      const dash: Record<string, number> = {};
      for (const column of DUFF_COLUMNS) {
        if (row[column] != null && Number.isFinite(Number(row[column]))) dash[`${column}_dash`] = duffsToDash(row[column]);
      }

      return Object.keys(dash).length ? { ...row, ...dash } : row;
    });
  },
};
