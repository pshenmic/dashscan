import { Knex } from 'knex';
import { AI_SEARCH_SQL_TIMEOUT_MS, AI_SEARCH_MAX_PLAN_COST, AI_SEARCH_MAX_PLAN_ROWS } from '../constants';

// The DB user can be a superuser in dev setups, so also reject server-side
// file/program access and DoS functions reachable through a plain SELECT.
const FORBIDDEN_SQL = /\b(pg_read_file|pg_ls_dir|pg_stat_file|lo_import|lo_export|pg_execute_server_program|dblink|pg_sleep|pg_sleep_for|pg_sleep_until|pg_terminate_backend|pg_cancel_backend|set_config|pg_reload_conf)\b/i;

export const assertReadOnlySql = (sql: any): string => {
  const statement = String(sql).trim().replace(/;+\s*$/, '');

  if (!/^(select|with)\b/i.test(statement) || statement.includes(';') || FORBIDDEN_SQL.test(statement)) {
    throw new Error('Only a single SELECT statement is allowed');
  }

  // A recursive CTE can run away without touching any table.
  if (/\bwith\s+recursive\b/i.test(statement)) {
    throw new Error('WITH RECURSIVE is not allowed');
  }

  // Only a trailing % keeps LIKE index-usable; any other wildcard forces a scan.
  for (const match of statement.match(/\bi?like\s+'[^']*'/gi) ?? []) {
    const pattern = match.slice(match.indexOf("'") + 1, -1);
    const literal = pattern.endsWith('%') ? pattern.slice(0, -1) : pattern;

    if (/[%_]/.test(literal)) {
      throw new Error('LIKE patterns may only end with a single % wildcard: other wildcards cannot use an index');
    }
  }

  return statement;
};

// A query the cost pre-check refused as too heavy. Surfaced to the user as a
// plain "cannot do this" rather than a technical error or a retry loop.
export class QueryTooExpensiveError extends Error {}

// EXPLAIN only plans the query, never executes it: a query estimated to scan
// or sort too much (i.e. run for seconds) is rejected before it touches data.
// Cheap scans pass regardless of table size; the statement timeout is the
// backstop for misestimates.
export const assertCheapPlan = (plan: any): void => {
  const root = Array.isArray(plan) ? plan[0]?.Plan : plan?.Plan;

  const walk = (node: any): void => {
    if (node == null) return;

    if (Number(node['Plan Rows']) > AI_SEARCH_MAX_PLAN_ROWS) {
      throw new QueryTooExpensiveError(`query estimates ${Math.round(Number(node['Plan Rows']))} rows at "${node['Node Type']}": narrow the filters to indexed columns, aggregate over a rollup table, or use an explorer tool`);
    }

    (node.Plans ?? []).forEach(walk);
  };

  walk(root);

  if (Number(root?.['Total Cost']) > AI_SEARCH_MAX_PLAN_COST) {
    throw new QueryTooExpensiveError(`query is too expensive (estimated cost ${Math.round(Number(root['Total Cost']))}): narrow the filters to indexed columns or use a rollup table / explorer tool`);
  }
};

export default class AssistantDAO {
  private knex: Knex;
  private schema: string | null = null;
  private sizes: Map<string, number> | null = null;

  constructor(knex: Knex) {
    this.knex = knex;
  }

  // Approximate row counts let the model plan indexed filters instead of full
  // scans. Materialized views count too.
  private tableSizes = async (): Promise<Map<string, number>> => {
    if (!this.sizes) {
      const rows = await this.knex('pg_class')
        .select('relname', 'reltuples')
        .whereRaw("relnamespace = 'public'::regnamespace")
        .whereIn('relkind', ['r', 'm']);

      this.sizes = new Map(rows.map((row: any) => [row.relname, Number(row.reltuples)]));
    }

    return this.sizes;
  };

  getSchema = async (): Promise<string> => {
    if (this.schema == null) {
      const [rows, indexes, sizes] = await Promise.all([
        this.knex('information_schema.columns')
          .select('table_name', 'column_name', 'data_type')
          .where('table_schema', 'public')
          .whereRaw('table_name NOT LIKE ?', ['knex_%'])
          .whereNot('table_name', 'refinery_schema_history')
          .orderBy('table_name')
          .orderBy('ordinal_position'),
        this.knex('pg_indexes')
          .select('tablename', 'indexdef')
          .where('schemaname', 'public')
          .whereRaw('tablename NOT LIKE ?', ['knex_%'])
          .whereNot('tablename', 'refinery_schema_history')
          .orderBy('tablename'),
        this.tableSizes(),
      ]);

      const tables = new Map<string, { columns: string[]; indexes: string[] }>();
      for (const { table_name: table, column_name: column, data_type: type } of rows) {
        if (!tables.has(table)) {
          tables.set(table, { columns: [], indexes: [] });
        }
        tables.get(table).columns.push(`${column} ${type}`);
      }

      for (const { tablename, indexdef } of indexes) {
        tables.get(tablename)?.indexes.push(indexdef);
      }

      this.schema = [...tables]
        .map(([table, { columns, indexes }]) => {
          const reltuples = sizes.get(table); // -1 until the first ANALYZE
          const size = reltuples != null && reltuples >= 0 ? ` ~${Math.round(reltuples)} rows` : '';
          return `${table}(${columns.join(', ')})${size}${indexes.map(indexdef => `\n  index: ${indexdef}`).join('')}`;
        })
        .join('\n');
    }

    return this.schema;
  };

  // The statement itself comes from the model, so it cannot be built with the
  // query builder; the READ ONLY transaction is what keeps it safe.
  executeSql = async (sql: any) => {
    const statement = assertReadOnlySql(sql);

    const rows = await this.knex.transaction(async trx => {
      // Second line of defense: the database itself rejects any write.
      await trx.raw('SET TRANSACTION READ ONLY');
      await trx.raw(`SET LOCAL statement_timeout = ${Number(AI_SEARCH_SQL_TIMEOUT_MS)}`);
      // One query occupies at most one core, with bounded sort/hash memory
      // and no lock waits, so a bad query cannot saturate the whole server.
      await trx.raw('SET LOCAL max_parallel_workers_per_gather = 0');
      await trx.raw(`SET LOCAL work_mem = '4MB'`);
      await trx.raw('SET LOCAL lock_timeout = 500');

      const { rows: planRows } = await trx.raw(`EXPLAIN (FORMAT JSON) ${statement}`);
      assertCheapPlan(planRows[0]?.['QUERY PLAN']);

      const result: any = await trx.raw(statement);
      return result.rows;
    });

    return rows;
  };
}
