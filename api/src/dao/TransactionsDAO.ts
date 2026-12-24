import {Knex} from 'knex';
import Transaction from '../models/Transaction';
import TransactionStats from '../models/TransactionStats';
import AssetStats from '../models/AssetStats';
import PaginatedResultSet from '../models/PaginatedResultSet';
import SeriesData from '../models/SeriesData';
import {TransactionType} from "../enums/TransactionType";
import CursorResultSet from '../models/CursorResultSet';
import InvalidCursorError from '../errors/InvalidCursorError';

export default class TransactionsDAO {
  private knex: Knex;

  constructor(knex: Knex) {
    this.knex = knex;
  }

  // spent_by_* (V30) is set by the indexer at spend time; a confirmed spend
  // overwrites a mempool one. Only the spender's hash/height needs a join.
  private outputsAggregate = (): Knex.QueryBuilder => this.knex('tx_outputs')
    .leftJoin('addresses', 'addresses.id', 'tx_outputs.address_id')
    .leftJoin('transactions as spend_tx', 'spend_tx.id', 'tx_outputs.spent_by_tx_id')
    .whereIn('tx_outputs.tx_id', this.knex('subquery').select('id'))
    .select('tx_outputs.tx_id')
    .select(this.knex.raw(`
        json_agg(
          json_build_object(
            'value', tx_outputs.value,
            'vout_index', tx_outputs.vout_index,
            'script_pub_key', tx_outputs.script_pub_key,
            'script_type', tx_outputs.script_type,
            'address', addresses.address,
            'spent_tx_id', spend_tx.hash,
            'spent_index', tx_outputs.spent_by_vin_index,
            'spent_height', spend_tx.block_height
          ) ORDER BY tx_outputs.vout_index
        ) as outputs
      `))
    .groupBy('tx_outputs.tx_id');

  // tx_inputs.amount (V29) is the spent output's value, so no join to tx_outputs.
  private inputsAggregate = (): Knex.QueryBuilder => this.knex('tx_inputs')
    .leftJoin('addresses', 'addresses.id', 'tx_inputs.address_id')
    .whereIn('tx_inputs.tx_id', this.knex('subquery').select('id'))
    .select('tx_inputs.tx_id')
    .select(this.knex.raw(`
        json_agg(
          json_build_object(
            'prev_tx_hash', tx_inputs.prev_tx_hash,
            'prev_vout_index', tx_inputs.prev_vout_index,
            'address', addresses.address,
            'amount', tx_inputs.amount::text
          ) ORDER BY tx_inputs.vin_index
        ) as inputs
      `))
    .groupBy('tx_inputs.tx_id');

  private pendingTransactionIds = (
    ownedBy: (builder: Knex.QueryBuilder, column: string) => void,
    transactionType?: TransactionType,
  ): Knex.QueryBuilder => this.knex('transactions as pending')
    .whereNull('pending.block_height')
    .modify((builder) => {
      if (transactionType != null) {
        builder.where('pending.type', transactionType);
      }
    })
    .andWhere((builder) => {
      builder
        .whereExists(this.knex('tx_outputs as o')
          .whereRaw('o.tx_id = pending.id')
          .modify((inner) => ownedBy(inner, 'o.address_id')))
        .orWhereExists(this.knex('tx_inputs as i')
          .whereRaw('i.tx_id = pending.id')
          .modify((inner) => ownedBy(inner, 'i.address_id')));
    })
    .select('pending.id as tx_id', 'pending.block_height');

  getTransactions = async (page: number, limit: number, order: string, transactionType?: TransactionType, coinjoin?: boolean, multisig?: boolean, blockHeight?: number): Promise<PaginatedResultSet<Transaction>> => {
    const fromRank = (page - 1) * limit;

    const filtered = transactionType != null || coinjoin != null || multisig != null || blockHeight != null;

    // TODO: Slow on pages like 10000000, maybe we need to add cursor
    //  or something what can improve performance
    //
    // Counting the whole table per page is too slow: unfiltered uses the
    // pg_class estimate, filtered sums transaction_type_counts (V33).
    const countSubquery = blockHeight != null
      ? this.knex('transactions')
          .count('* as reltuples')
          .where('block_height', blockHeight)
          .modify((builder) => {
            if (transactionType != null) builder.where('type', transactionType);
            if (coinjoin != null) builder.where('coinjoin', coinjoin);
            if (multisig != null) builder.where('multisig', multisig);
          })
      : filtered
        ? this.knex('transaction_type_counts')
            .select(this.knex.raw('COALESCE(SUM(count), 0)::bigint as reltuples'))
            .modify((builder) => {
              if (transactionType != null) builder.where('type', transactionType);
              if (coinjoin != null) builder.where('coinjoin', coinjoin);
              if (multisig != null) builder.where('multisig', multisig);
            })
        : this.knex('pg_class')
            .select(this.knex.raw('reltuples::bigint'))
            .whereRaw(`relname='transactions'`)
            .limit(1)

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery')

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.block_height',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.id',
        'transactions.version',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig',
        'transactions.size',
        'transactions.is_coinbase'
      )
      .whereNotNull('transactions.block_height')
      .modify((builder) => {
        if (transactionType != null) builder.where('transactions.type', transactionType);
        if (coinjoin != null) builder.where('transactions.coinjoin', coinjoin);
        if (multisig != null) builder.where('transactions.multisig', multisig);
        if (blockHeight != null) builder.where('transactions.block_height', blockHeight);
      })
      .orderBy('transactions.block_height', order)
      .orderBy('transactions.is_coinbase', 'desc')
      .orderBy('transactions.id', 'asc')
      .limit(limit)
      .offset(fromRank)

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('subquery', subquery)
      .with('total_count', countSubquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select(this.knex('total_count').as('total_count'))
      .select(
        'subquery.hash', 'type', 'block_height',
        'blocks.timestamp as timestamp', 'chain_locked',
        'blocks.hash as block_hash', 'instant_lock', 'subquery.size',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig'
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'block_height')
      .from('subquery')
      .orderBy('subquery.block_height', order)
      .orderBy('subquery.is_coinbase', 'desc')
      .orderBy('subquery.id', 'asc');


    const [row] = rows;

    return new PaginatedResultSet(rows.map(Transaction.fromRow), page, limit, row?.total_count);
  };

  getTransactionByHash = async (hash: string): Promise<Transaction | null> => {
    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery')

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const subquery = this.knex('transactions')
      .where('transactions.hash', hash.trim())
      .limit(1)

    const row = await this.knex
      .with('subquery', subquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(
        'subquery.hash',
        'subquery.type',
        'subquery.version',
        'subquery.size',
        'subquery.locktime',
        'subquery.is_coinbase',
        'subquery.block_height',
        'subquery.instant_lock',
        'subquery.chain_locked',
        this.knex.raw('subquery.amount::text as amount'),
        'subquery.coinjoin',
        'subquery.multisig',
        'special_transactions.payload as extra_payload',
        'blocks.hash as block_hash',
        'blocks.timestamp as timestamp',
      )
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select('agg_inputs.inputs', 'agg_outputs.outputs')
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'subquery.block_height')
      .leftJoin('special_transactions', 'special_transactions.tx_id', 'subquery.id')
      .first()
      .from('subquery');

    if (!row) return null;

    return Transaction.fromRow(row);
  };

  getTransactionsByBlockHeight = async (height: number, page: number, limit: number, order: string): Promise<PaginatedResultSet<Transaction>> => {
    const fromRank = (page - 1) * limit;

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery')

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.block_height',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.id',
        'transactions.version',
        'transactions.size',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig',
        'transactions.is_coinbase',
      )
      .where('transactions.block_height', height)
      .orderBy('transactions.is_coinbase', 'desc')
      .orderBy('transactions.id', order)
      .limit(limit)
      .offset(fromRank)

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('subquery', subquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select(
        this.knex('blocks')
          .select('tx_count')
          .where('height', height)
          .as('total_count')
      )
      .select(
        'subquery.hash', 'type', 'block_height',
        'blocks.timestamp as timestamp', 'chain_locked',
        'blocks.hash as block_hash', 'instant_lock', 'subquery.size',
        'special_transactions.payload as extra_payload',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig'
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'block_height')
      .leftJoin('special_transactions', 'special_transactions.tx_id', 'subquery.id')
      .from('subquery')
      .orderBy('subquery.is_coinbase', 'desc')
      .orderBy('subquery.id', order)

    const [row] = rows;

    return new PaginatedResultSet(rows.map(Transaction.fromRow), page, limit, row?.total_count);
  };

  getPendingTransactions = async (page: number, limit: number, order: string): Promise<PaginatedResultSet<Transaction>> => {
    const fromRank = (page - 1) * limit;

    const countSubquery = this.knex('transactions')
      .whereNull('block_height')
      .select(this.knex.raw('COUNT(*)::bigint'))

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.id',
        'transactions.version',
        'transactions.size',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig'
      )
      .whereNull('block_height')
      .orderBy('id', order)
      .limit(limit)
      .offset(fromRank)

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('subquery', subquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .with('total_count', countSubquery)
      .select(this.knex('total_count').as('total_count'))
      .select(
        'subquery.hash', 'type', 'chain_locked', 'instant_lock','subquery.size',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig'
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .from('subquery')

    const [row] = rows;

    return new PaginatedResultSet(rows.map(Transaction.fromRow), page, limit, row?.total_count ?? -1);
  }

  getTransactionCountSeries = async (start: Date, end: Date, interval: string, intervalInMs: number, runningTotal: boolean): Promise<SeriesData[]> => {
    const startSql = `'${new Date(start.getTime() + intervalInMs).toISOString()}'::timestamptz`;
    const endSql = `'${new Date(end.getTime()).toISOString()}'::timestamptz`;

    // UNION adds the trailing partial interval
    const ranges = this.knex
      .from(this.knex.raw(
        `(SELECT generate_series(${startSql}, ${endSql}, '${interval}'::interval) AS date_to UNION SELECT ${endSql}) series`
      ))
      .select('date_to')
      .select(
        this.knex.raw(
          'LAG(date_to, 1, ?::timestamptz) OVER (ORDER BY date_to ASC) AS date_from',
          [start.toISOString()]
        )
      );

    // Use blocks.tx_count directly — avoids touching the transactions table entirely.
    // The block_timestamp index covers the range scan; tx_count is in the same row.
    const bucketsCTE = this.knex('ranges')
      .select('date_from')
      .select(this.knex.raw('COALESCE(SUM(blocks.tx_count), 0)::bigint AS count'))
      .leftJoin('blocks', function () {
        this.on('blocks.timestamp', '>=', 'ranges.date_from')
          .andOn('blocks.timestamp', '<', 'ranges.date_to');
      })
      .groupBy('date_from');

    const countSelect = runningTotal
      ? this.knex.raw('SUM(count) OVER (ORDER BY date_from ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS value')
      : this.knex.raw('count AS value');

    const rows = await this.knex
      .with('ranges', ranges)
      .with('buckets', bucketsCTE)
      .select('date_from')
      .select(countSelect)
      .from('buckets')
      .orderBy('date_from', 'asc');

    return rows.map((row: any) => new SeriesData(
      new Date(row.date_from),
      { count: row.value !== null ? Number(row.value) : 0 },
    ));
  }

  getAddressTransactions = async (address: string, page: number, limit: number, order: string, transactionType?: TransactionType): Promise<PaginatedResultSet<Transaction>> => {
    const fromRank = (page - 1) * limit;

    const addressIdSubquery = this.knex('addresses').select('id').where('address', address);

    // address_transactions holds one row per (address_id, tx_id) carrying block_height, so
    // a single address's page is an index range scan over (address_id,
    // block_height DESC) that stops at LIMIT — no tx_outputs/tx_inputs union.
    // A type filter lives on transactions, so join it in only when present.
    const addressTxIdsCTE = this.knex('address_transactions')
      .where('address_transactions.address_id', addressIdSubquery)
      .select('address_transactions.tx_id')
      .select('address_transactions.block_height')
      .modify((builder) => {
        if (transactionType != null) {
          builder
            .join('transactions', 'transactions.id', 'address_transactions.tx_id')
            .where('transactions.type', transactionType);
        }
      })
      .orderBy('address_transactions.block_height', order)
      .limit(limit)
      .offset(fromRank);

    // Pending transactions are returned in full on the first page of a
    // newest-first listing, above the tip. They have no height, so they cannot
    // be placed within an offset page or counted toward `total`.
    const includePending = page === 1 && order === 'desc';

    const pendingIds = this.pendingTransactionIds(
      (builder, column) => builder.where(column, addressIdSubquery),
      transactionType,
    );

    const pageIds = includePending
      ? this.knex.queryBuilder().unionAll([addressTxIdsCTE, pendingIds], true)
      : addressTxIdsCTE;

    // addresses.tx_count (V28) is the stored total. No counter exists per type,
    // so a type filter still counts.
    const countSubquery = transactionType != null
      ? this.knex('address_transactions')
          .where('address_transactions.address_id', addressIdSubquery)
          .join('transactions', 'transactions.id', 'address_transactions.tx_id')
          .where('transactions.type', transactionType)
          .count('*')
      : this.knex('addresses')
          .where('address', address)
          .select('tx_count');

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery')

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.block_height',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.version',
        'transactions.size',
        'transactions.id',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig',
      )
      .whereIn('transactions.id', this.knex('address_tx_ids').select('tx_id'))
      .orderBy('transactions.block_height', order)

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('address_tx_ids', pageIds)
      .with('subquery', subquery)
      .with('total_count', countSubquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select(this.knex('total_count').as('total_count'))
      .select(
        'subquery.hash', 'type', 'block_height',
        'blocks.timestamp as timestamp', 'chain_locked',
        'blocks.hash as block_hash', 'instant_lock',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig',
        'special_transactions.payload as extra_payload', 'subquery.size'
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .leftJoin('special_transactions', 'special_transactions.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'block_height')
      // DESC puts NULL block heights first in Postgres, so pending sort above
      // the tip. ASC leaves them last, which is why they are only included on a
      // newest-first first page.
      .orderBy('subquery.block_height', order)
      .orderBy('subquery.id', order)
      .from('subquery')

    const [row] = rows;

    return new PaginatedResultSet(rows.map(Transaction.fromRow), page, limit, row?.total_count ?? -1);
  }

  /**
   * Merged, deduplicated transaction history across every address of an xpub.
   *
   * Top N per address, then merged — exact, since a transaction in the global
   * top N is always in some address's top N. A plain
   * `address_id = ANY(...) ORDER BY block_height LIMIT n` gets no LIMIT pushdown.
   * `cursor` is the previous page's last transaction hash.
   */
  getXpubTransactions = async (
    addressIds: number[],
    limit: number,
    cursor?: string,
  ): Promise<CursorResultSet<Transaction>> => {
    if (addressIds.length === 0) {
      return new CursorResultSet<Transaction>([], limit, null);
    }

    let position: { id: number; block_height: number } | undefined;

    if (cursor != null) {
      [position] = await this.knex('transactions')
        .where('hash', cursor)
        .whereNotNull('block_height')
        .select('id', 'block_height');

      if (position == null) {
        throw new InvalidCursorError(`Unknown cursor transaction ${cursor}`);
      }
    }

    // One extra row tells us whether a further page exists.
    const perAddress = limit + 1;

    // knex cannot express CROSS JOIN LATERAL, so only the join is raw.
    const perAddressPage = this.knex('address_transactions as at')
      .whereRaw('at.address_id = ids.address_id')
      .modify((builder) => {
        if (position != null) {
          // <= bounds the index range; the rest discards the already-returned
          // part of the boundary block. Stays index-only (tx_id is INCLUDEd).
          builder
            .where('at.block_height', '<=', position.block_height)
            .andWhere((inner) => {
              inner
                .where('at.block_height', '<', position!.block_height)
                .orWhere('at.tx_id', '<', position!.id);
            });
        }
      })
      .select('at.tx_id', 'at.block_height')
      // Must match the outer ordering, or rows sharing the boundary block are
      // cut arbitrarily and the cursor skips past the dropped ones.
      .orderBy('at.block_height', 'desc')
      .orderBy('at.tx_id', 'desc')
      .limit(perAddress);

    // toSQL keeps the cursor values as bind parameters; toString inlines them.
    const lateral = perAddressPage.toSQL();

    const addressTxIdsCTE = this.knex
      .from(this.knex.raw('unnest(?::int[]) AS ids(address_id)', [addressIds]))
      .joinRaw(`CROSS JOIN LATERAL (${lateral.sql}) s`, lateral.bindings as any[])
      .select('s.tx_id')
      .max('s.block_height as block_height')
      .groupBy('s.tx_id')
      .orderBy('block_height', 'desc')
      .orderBy('s.tx_id', 'desc')
      .limit(perAddress);

    // address_transactions is keyed by block height, so unconfirmed spends and
    // receipts are not in it. Driven from the mempool side — the set of pending
    // transactions is small — rather than from the wallet's addresses, whose
    // history is not. Only on the first page: later pages sit below the tip.
    const pendingIds = this.pendingTransactionIds(
      (builder, column) => builder.whereRaw(`${column} = ANY(?)`, [addressIds]),
    );

    // Union from an empty base builder, as getAddressesActivity does: hanging
    // it off the first part would render that part's GROUP BY after the union.
    const pageIds = cursor != null
      ? addressTxIdsCTE
      : this.knex.queryBuilder().unionAll([addressTxIdsCTE, pendingIds], true);

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery');

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.block_height',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.version',
        'transactions.size',
        'transactions.id',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig',
      )
      .whereIn('transactions.id', this.knex('address_tx_ids').select('tx_id'));

    const outputsCTE = this.outputsAggregate();
    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('address_tx_ids', pageIds)
      .with('subquery', subquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select(
        'subquery.hash', 'type', 'block_height',
        'blocks.timestamp as timestamp', 'chain_locked',
        'blocks.hash as block_hash', 'instant_lock',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig',
        'special_transactions.payload as extra_payload', 'subquery.size',
        'subquery.id',
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .leftJoin('special_transactions', 'special_transactions.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'block_height')
      // DESC puts NULL block heights first in Postgres, so pending sort above
      // the tip, which is where a wallet expects them.
      .orderBy('subquery.block_height', 'desc')
      .orderBy('subquery.id', 'desc')
      .from('subquery');

    // `limit` applies to confirmed transactions; pending are always returned in
    // full, and only on the first page. They carry no height, so they can
    // neither be counted against the page nor named by a cursor.
    const pending = rows.filter((row: any) => row.block_height == null);
    const confirmed = rows.filter((row: any) => row.block_height != null);

    const hasMore = confirmed.length > limit;
    const page = hasMore ? confirmed.slice(0, limit) : confirmed;
    const last = page[page.length - 1];

    return new CursorResultSet(
      [...pending, ...page].map(Transaction.fromRow),
      limit,
      hasMore && last != null ? last.hash : null,
    );
  }

  getMasternodeTransactions = async (proTxHash: string, page: number, limit: number, order: string): Promise<PaginatedResultSet<Transaction>> => {
    const fromRank = (page - 1) * limit;

    // Shared masternodes keep each participant's refund/reward addresses in
    // masternode_shares and comma-separated payee/owner address lists in masternodes.
    const masternodeAddresses = this.knex('masternodes')
      .where('pro_tx_hash', proTxHash)
      .select(this.knex.raw(
        "unnest(ARRAY[voting_address, collateral_address] || string_to_array(REPLACE(COALESCE(payee, ''), ' ', ''), ',') || string_to_array(REPLACE(COALESCE(owner_address, ''), ' ', ''), ','))",
      ))
      .union(
        this.knex('masternode_shares')
          .where('pro_tx_hash', proTxHash)
          .select(this.knex.raw('unnest(ARRAY[owner_address, refund_address, reward_address])')),
      );

    const masternodeAddressIdsCTE = this.knex('addresses')
      .whereIn('addresses.address', masternodeAddresses)
      .select('addresses.id');

    // Ranging address_transactions by (address_id, block_height DESC) gives the
    // page off the index. A tx can appear under several of the masternode's
    // addresses, so dedup per tx_id.
    const addressTxIdsCTE = this.knex('address_transactions')
      .whereIn('address_id', this.knex('masternode_address_ids').select('id'))
      .select('tx_id')
      .max('block_height as block_height')
      .groupBy('tx_id')
      .orderBy('block_height', order)
      .limit(limit)
      .offset(fromRank);

    // One transaction can touch several of the masternode's addresses, so
    // summing per-address counters overstates the total. Count distinct.
    const countSubquery = this.knex('address_transactions')
      .whereIn('address_id', this.knex('masternode_address_ids').select('id'))
      .countDistinct('tx_id as count');

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery');

    const subquery = this.knex('transactions')
      .select(
        'transactions.hash',
        'transactions.type',
        'transactions.block_height',
        'transactions.chain_locked',
        'transactions.instant_lock',
        'transactions.version',
        'transactions.size',
        'transactions.id',
        this.knex.raw('transactions.amount::text as amount'),
        'transactions.coinjoin',
        'transactions.multisig',
      )
      .whereIn('transactions.id', this.knex('address_tx_ids').select('tx_id'))
      .orderBy('transactions.block_height', order);

    const outputsCTE = this.outputsAggregate();

    const inputsCTE = this.inputsAggregate();

    const rows = await this.knex
      .with('masternode_address_ids', masternodeAddressIdsCTE)
      .with('address_tx_ids', addressTxIdsCTE)
      .with('subquery', subquery)
      .with('total_count', countSubquery)
      .with('agg_outputs', outputsCTE)
      .with('agg_inputs', inputsCTE)
      .select(this.knex.raw('max_height - block_height + 1 AS confirmations'))
      .select(this.knex('total_count').as('total_count'))
      .select(
        'subquery.hash', 'type', 'block_height',
        'blocks.timestamp as timestamp', 'chain_locked',
        'blocks.hash as block_hash', 'instant_lock',
        'agg_inputs.inputs', 'agg_outputs.outputs', 'subquery.version',
        'subquery.amount', 'subquery.coinjoin', 'subquery.multisig',
        'special_transactions.payload as extra_payload', 'subquery.size',
      )
      .leftJoin('agg_outputs', 'agg_outputs.tx_id', 'subquery.id')
      .leftJoin('agg_inputs', 'agg_inputs.tx_id', 'subquery.id')
      .leftJoin('special_transactions', 'special_transactions.tx_id', 'subquery.id')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .leftJoin('blocks', 'blocks.height', 'block_height')
      .orderBy('subquery.id', order)
      .from('subquery');

    const [row] = rows;

    return new PaginatedResultSet(rows.map(Transaction.fromRow), page, limit, row?.total_count ?? -1);
  }

  // locked amount is the AssetLock's OP_RETURN output, the rest is change
  getAssetLockStats = async (start: Date, end: Date): Promise<AssetStats> => {
    // OFFSET 0 keeps the planner on block_timestamp; MIN/MAX alone walk the height index
    const [bounds] = await this.knex
      .from(this.knex('blocks')
        .where('timestamp', '>=', start.toISOString())
        .andWhere('timestamp', '<', end.toISOString())
        .select('height')
        .offset(0)
        .as('window'))
      .select(this.knex.raw('MIN(height) AS lo'), this.knex.raw('MAX(height) AS hi')) as any[];

    if (bounds?.lo == null) {
      return AssetStats.fromRow({});
    }

    const [row] = await this.knex('transactions')
      .join('blocks', 'blocks.height', 'transactions.block_height')
      .leftJoin('tx_outputs', function () {
        this.on('tx_outputs.tx_id', 'transactions.id')
          .andOnVal('tx_outputs.script_type', 'nulldata');
      })
      .whereIn('transactions.type', [TransactionType.ASSET_LOCK, TransactionType.ASSET_UNLOCK])
      .whereBetween('transactions.block_height', [bounds.lo, bounds.hi])
      .where('blocks.timestamp', '>=', start.toISOString())
      .andWhere('blocks.timestamp', '<', end.toISOString())
      .select(
        this.knex.raw('COUNT(*) FILTER (WHERE transactions.type = ?) AS asset_lock_count', [TransactionType.ASSET_LOCK]),
        this.knex.raw('COALESCE(SUM(tx_outputs.value) FILTER (WHERE transactions.type = ?), 0)::text AS asset_lock_amount', [TransactionType.ASSET_LOCK]),
        this.knex.raw('COUNT(*) FILTER (WHERE transactions.type = ?) AS asset_unlock_count', [TransactionType.ASSET_UNLOCK]),
        this.knex.raw('COALESCE(SUM(transactions.amount) FILTER (WHERE transactions.type = ?), 0)::text AS asset_unlock_amount', [TransactionType.ASSET_UNLOCK]),
      ) as any[];

    return AssetStats.fromRow(row);
  }

  // Whole hours come from chain_stats_hourly (V32); the partial hours at each
  // edge are counted live. A sub-hour window runs fully live.
  getTransactionStats = async (start: Date, end: Date): Promise<TransactionStats | null> => {
    const msPerHour = 3600000;
    const hourLo = new Date(Math.ceil(start.getTime() / msPerHour) * msPerHour);
    const hourHi = new Date(Math.floor(end.getTime() / msPerHour) * msPerHour);
    const useRollup = hourLo.getTime() < hourHi.getTime();

    // Bucket `h` covers [h, h+1h), so it lies entirely inside the window only
    // for h in [hourLo, hourHi).
    const liveSlices: Array<{ from: Date; to: Date }> = [];

    if (useRollup) {
      if (start.getTime() < hourLo.getTime()) {
        liveSlices.push({ from: start, to: hourLo });
      }
      if (hourHi.getTime() < end.getTime()) {
        liveSlices.push({ from: hourHi, to: end });
      }
    } else {
      liveSlices.push({ from: start, to: end });
    }

    const totals = { total: 0, special: 0, coinjoin: 0, multisig: 0, normal: 0, fees: 0, fee_tx_count: 0, coinjoin_amount: 0 };

    const add = (row: any) => {
      if (row == null) return;
      totals.total += Number(row.total ?? 0);
      totals.special += Number(row.special ?? 0);
      totals.coinjoin += Number(row.coinjoin ?? 0);
      totals.multisig += Number(row.multisig ?? 0);
      totals.normal += Number(row.normal ?? 0);
      totals.fees += Number(row.fees ?? 0);
      totals.fee_tx_count += Number(row.fee_tx_count ?? 0);
      totals.coinjoin_amount += Number(row.coinjoin_amount ?? 0);
    };

    if (useRollup) {
      const [row] = await this.knex('chain_stats_hourly')
        .where('hour', '>=', hourLo.toISOString())
        .andWhere('hour', '<', hourHi.toISOString())
        .select(
          this.knex.raw('COALESCE(SUM(tx_count), 0)::bigint AS total'),
          this.knex.raw('COALESCE(SUM(special), 0)::bigint AS special'),
          this.knex.raw('COALESCE(SUM(coinjoin), 0)::bigint AS coinjoin'),
          this.knex.raw('COALESCE(SUM(multisig), 0)::bigint AS multisig'),
          this.knex.raw('COALESCE(SUM(normal), 0)::bigint AS normal'),
          this.knex.raw('COALESCE(SUM(fees), 0)::bigint AS fees'),
          this.knex.raw('COALESCE(SUM(fee_tx_count), 0)::bigint AS fee_tx_count'),
          this.knex.raw('COALESCE(SUM(coinjoin_amount), 0)::bigint AS coinjoin_amount'),
        );

      add(row);
    }

    // by timestamp, not height range: block times are not monotonic
    for (const { from, to } of liveSlices) {
      const [row] = await this.knex('transactions')
        .join('blocks', 'blocks.height', 'transactions.block_height')
        .joinRaw(`CROSS JOIN LATERAL (SELECT CASE WHEN transactions.type = ? THEN
            (SELECT get_byte(p, 9) + (get_byte(p, 10) << 8) + (get_byte(p, 11) << 16) + (get_byte(p, 12)::bigint << 24)
             FROM special_transactions st, decode(st.payload->>'extraPayload', 'hex') p
             WHERE st.tx_id = transactions.id)
          ELSE
            (SELECT SUM(amount) FROM tx_inputs
             WHERE tx_id = transactions.id AND coinbase_data IS NULL
             HAVING COUNT(*) > 0 AND COUNT(*) = COUNT(amount))
            - (SELECT SUM(value) FROM tx_outputs WHERE tx_id = transactions.id)
          END AS fee) fee`, [TransactionType.ASSET_UNLOCK])
        .where('blocks.timestamp', '>=', from.toISOString())
        .andWhere('blocks.timestamp', '<', to.toISOString())
        .select(
          this.knex.raw('COUNT(*)::bigint AS total'),
          this.knex.raw('COALESCE(SUM(fee.fee), 0)::bigint AS fees'),
          this.knex.raw('COUNT(fee.fee)::bigint AS fee_tx_count'),
          this.knex.raw('COALESCE(SUM(amount) FILTER (WHERE coinjoin), 0)::bigint AS coinjoin_amount'),
          this.knex.raw('COUNT(*) FILTER (WHERE type > 0)::bigint AS special'),
          this.knex.raw('COUNT(*) FILTER (WHERE coinjoin)::bigint AS coinjoin'),
          this.knex.raw('COUNT(*) FILTER (WHERE multisig)::bigint AS multisig'),
          this.knex.raw('COUNT(*) FILTER (WHERE type = 0 AND NOT coinjoin AND NOT multisig)::bigint AS normal'),
        );

      add(row);
    }

    return TransactionStats.fromRow(totals);
  }
}
