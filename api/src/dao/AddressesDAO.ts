import {Knex} from 'knex';
import Address from '../models/Address';
import PaginatedResultSet from '../models/PaginatedResultSet';
import SeriesData from '../models/SeriesData';
import AddressBalance from "../models/AddressBalance";
import AddressInfo from "../models/AddressInfo";
import AddressPayout, {Payout} from "../models/AddressPayout";
import {PayoutRow, PayoutSummaryRow} from "../types/address";
import Utxo from "../models/Utxo";
import XpubSummary from "../models/XpubSummary";
import {
  ADDRESSES_ACTIVITY_DAILY_MIN_TX_COUNT,
  ADDRESSES_ACTIVITY_LOW_PRECISION_AFTER,
  ADDRESSES_ACTIVITY_WEEKLY_AFTER,
  ADDRESSES_ACTIVITY_WEEKLY_MIN_TX_COUNT,
} from "../constants";

export default class AddressesDAO {
  private knex: Knex;

  constructor(knex: Knex) {
    this.knex = knex;
  }

  getAddresses = async (page: number, limit: number, order: string): Promise<PaginatedResultSet<Address>> => {
    const fromRank = (page - 1) * limit;

    const subquery = this.knex('addresses')
      .select('address', 'first_seen_block', 'first_seen_tx_id', 'last_seen_block', 'last_seen_tx_id')
      .orderBy('last_seen_block', order)
      .offset(fromRank)
      .limit(limit)
      .as('subquery');

    // TODO: Implement more accurate solution
    // we cannot use count() on tables with 100 million rows
    // we can use pg_class to get approximate information about the table
    const countSubquery = this.knex('pg_class')
      .select(this.knex.raw('reltuples::bigint'))
      .whereRaw(`relname='addresses'`)
      .limit(1)

    const rows = await this.knex(subquery)
      .select('address')
      .with('total_count', countSubquery)
      .select(this.knex('total_count').as('total_count'))
      .select(this.knex('transactions').select('hash').whereRaw('id=first_seen_tx_id').as('first_seen_tx'))
      .select(this.knex('transactions').select('hash').whereRaw('id=last_seen_tx_id').as('last_seen_tx'))
      .select(this.knex('blocks').select('hash').whereRaw('height=first_seen_block').as('first_seen_block'))
      .select(this.knex('blocks').select('hash').whereRaw('height=last_seen_block').as('last_seen_block'))

    const [row] = rows;

    return new PaginatedResultSet(rows.map(row => Address.fromRow(row)), page, limit, row?.total_count);
  };

  // received/sent/tx_count are stored columns (V28). Balance comes from `utxo`,
  // not received - sent: the columns are confirmed-only, `utxo` includes mempool.
  getAddress = async (address: string): Promise<Address | null> => {
    const [row] = await this.knex('addresses')
      .where('addresses.address', address)
      .leftJoin('transactions as first_tx', 'first_tx.id', 'addresses.first_seen_tx_id')
      .leftJoin('transactions as last_tx', 'last_tx.id', 'addresses.last_seen_tx_id')
      .leftJoin('blocks as first_block', 'first_block.height', 'addresses.first_seen_block')
      .leftJoin('blocks as last_block', 'last_block.height', 'addresses.last_seen_block')
      .select(
        'addresses.address',
        'first_tx.hash as first_seen_tx',
        'last_tx.hash as last_seen_tx',
        'last_block.hash as last_seen_block',
        'last_block.timestamp as last_seen_block_timestamp',
        'first_block.hash as first_seen_block',
        'first_block.timestamp as first_seen_block_timestamp',
        this.knex.raw('addresses.received::text as received'),
        this.knex.raw('addresses.sent::text as sent'),
        this.knex.raw('addresses.tx_count::text as tx_count'),
      )
      .select(
        this.knex('utxo')
          .select(this.knex.raw('COALESCE(SUM(amount), 0)::text'))
          .whereRaw('utxo.address_id = addresses.id')
          .as('balance'),
      )
      .limit(1);

    if (!row) {
      return null;
    }

    return Address.fromObject({
      ...Address.fromRow(row),
      balance: row.balance ?? '0',
    });
  }

  // tx_count is a stored column (V28); balance sums the address's unspent outputs.
  getAddressesInfo = async (addresses: string[]): Promise<AddressInfo[]> => {
    const unique = [...new Set(addresses)];

    const rows = await this.knex('addresses')
      .whereIn('addresses.address', unique)
      .select('addresses.address')
      .select(this.knex.raw('addresses.tx_count::text as tx_count'))
      .select(
        this.knex('utxo')
          .select(this.knex.raw('COALESCE(SUM(amount), 0)::text'))
          .whereRaw('utxo.address_id = addresses.id')
          .as('balance'),
      );

    const byAddress = new Map<string, any>(rows.map((row: any) => [row.address, row]));

    return addresses.map((address) => {
      const row = byAddress.get(address);

      return row
        ? AddressInfo.fromRow(row)
        : AddressInfo.fromObject({address, balance: '0', txCount: 0});
    });
  }

  /**
   * Latest 100 coinbase payouts per address plus a full-history summary, in a
   * single query. A payout is a block reward: miner, masternode payee or
   * treasury.
   *
   * The LATERAL subquery stops after 100 rows per address via the
   * (address_id, block_height DESC, vout_index DESC) index; the summary is an
   * index-only COUNT/SUM over the same index. txid/timestamp are joined only
   * for the returned rows, never for the whole history.
   */
  getAddressesPayouts = async (addresses: string[]): Promise<AddressPayout[]> => {
    const unique = [...new Set(addresses)];

    const summary = this.knex('address_payouts as p')
      .join('addresses as a2', 'a2.id', 'p.address_id')
      .whereIn('a2.address', unique)
      .groupBy('p.address_id')
      .select('p.address_id')
      .select(this.knex.raw('COUNT(*)::text as payout_count'))
      .select(this.knex.raw('SUM(p.amount)::text as total_amount'));

    const rows = await this.knex('addresses as a')
      .join(summary.as('s'), 's.address_id', 'a.id')
      .joinRaw(
        `CROSS JOIN LATERAL (
           SELECT tx_id, vout_index, block_height, amount
           FROM address_payouts
           WHERE address_id = a.id
           ORDER BY block_height DESC, vout_index DESC
           LIMIT 100
         ) p`,
      )
      .join('transactions as t', 't.id', 'p.tx_id')
      .join('blocks as b', 'b.height', 'p.block_height')
      .whereIn('a.address', unique)
      .select(
        'a.id as address_id',
        'a.address as address',
        't.hash as txid',
        // blocks.timestamp is stored as naive UTC; pin the zone so the
        // API's Date is correct on hosts that do not run in UTC.
        this.knex.raw("b.timestamp AT TIME ZONE 'UTC' as timestamp"),
        this.knex.raw('p.amount::text as amount'),
        's.payout_count',
        's.total_amount',
      )
      .orderBy('a.address', 'asc')
      .orderBy('p.block_height', 'desc')
      .orderBy('p.vout_index', 'desc');

    const payoutsByAddress = new Map<string, PayoutRow[]>();
    const summariesByAddress = new Map<string, PayoutSummaryRow>();

    for (const row of rows) {
      if (row.txid != null) {
        const payouts = payoutsByAddress.get(row.address) ?? [];
        payouts.push(row);
        payoutsByAddress.set(row.address, payouts);
      }

      if (row.payout_count != null && !summariesByAddress.has(row.address)) {
        summariesByAddress.set(row.address, {
          address_id: row.address_id,
          payout_count: row.payout_count,
          total_amount: row.total_amount,
        });
      }
    }

    return addresses.map((address) => AddressPayout.fromRows(
      address,
      payoutsByAddress.get(address) ?? [],
      summariesByAddress.get(address),
    ));
  }

  // Paginated full payout history for one address. The count and the page are
  // both index range scans; transactions/blocks are joined only for the page.
  getAddressPayouts = async (address: string, page: number, limit: number, order: string): Promise<PaginatedResultSet<Payout>> => {
    const fromRank = (page - 1) * limit;

    const addressIdSubquery = this.knex('addresses').select('id').where('address', address);

    const countSubquery = this.knex('address_payouts')
      .where('address_id', addressIdSubquery)
      .count('* as total');

    const pageSubquery = this.knex('address_payouts')
      .where('address_id', addressIdSubquery)
      .select('tx_id', 'vout_index', 'block_height', 'amount')
      .orderBy('block_height', order)
      .orderBy('vout_index', order)
      .limit(limit)
      .offset(fromRank);

    const rows = await this.knex('page')
      .with('total_count', countSubquery)
      .with('page', pageSubquery)
      .join('transactions', 'transactions.id', 'page.tx_id')
      .join('blocks', 'blocks.height', 'page.block_height')
      .select(
        'transactions.hash as txid',
        this.knex.raw("blocks.timestamp AT TIME ZONE 'UTC' as timestamp"),
        this.knex.raw('page.amount::text as amount'),
      )
      .select(this.knex('total_count').select('total').as('total_count'))
      .orderBy('page.block_height', order)
      .orderBy('page.vout_index', order);

    const [row] = rows;

    return new PaginatedResultSet(rows.map((row) => Payout.fromRow(row)), page, limit, row?.total_count ?? -1);
  }

  // A row exists only once the indexer has seen the address on chain, so
  // presence means "used". Feeds the xpub gap scan.
  getAddressIds = async (addresses: string[]): Promise<{ id: number; address: string }[]> => {
    if (addresses.length === 0) {
      return [];
    }

    return this.knex('addresses').whereIn('address', addresses).select('id', 'address');
  }

  /**
   * Wallet-level totals for a set of address ids.
   *
   * tx_count must be counted distinct, not summed: a transaction paying a
   * receive address with change back to the same wallet appears under two ids.
   */
  getXpubSummary = async (addressIds: number[]): Promise<XpubSummary> => {
    if (addressIds.length === 0) {
      return XpubSummary.fromRow({balance: '0', received: '0', sent: '0', tx_count: '0'});
    }

    // ANY(?) not whereIn: an xpub resolves to thousands of ids, and whereIn
    // emits one bind parameter each.
    const ofWallet = (column: string) => (builder: Knex.QueryBuilder) =>
      builder.whereRaw(`${column} = ANY(?)`, [addressIds]);

    const [row] = await this.knex
      .select(
        this.knex('utxo')
          .modify(ofWallet('address_id'))
          .select(this.knex.raw('COALESCE(SUM(amount), 0)::text'))
          .as('balance'),
        this.knex('addresses')
          .modify(ofWallet('id'))
          .select(this.knex.raw('COALESCE(SUM(received), 0)::text'))
          .as('received'),
        this.knex('addresses')
          .modify(ofWallet('id'))
          .select(this.knex.raw('COALESCE(SUM(sent), 0)::text'))
          .as('sent'),
        this.knex('address_transactions')
          .modify(ofWallet('address_id'))
          .countDistinct('tx_id')
          .as('tx_count'),
      ) as any[];

    return XpubSummary.fromRow({
      balance: row?.balance ?? '0',
      received: row?.received ?? '0',
      sent: row?.sent ?? '0',
      tx_count: row?.tx_count ?? '0',
    });
  }

  // Opening balance comes from the per-day rollup (V31); only the window itself
  // is read live, scoped to literal block heights so the planner can index it.
  getAddressBalanceSeries = async (address: string, start: Date, end: Date, interval: string, intervalInMs: number): Promise<SeriesData[]> => {
    const addressIdSubquery = this.knex('addresses').select('id').where('address', address);

    const startSql = `'${new Date(start.getTime() + intervalInMs).toISOString()}'::timestamptz`;
    const endSql = `'${new Date(end.getTime()).toISOString()}'::timestamptz`;

    // The rollup only covers whole UTC days, so the window's first partial day
    // is read live along with the rest of the window.
    const startDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));

    const [heights] = await this.knex.select(
      this.knex('blocks')
        .where('timestamp', '>=', startDay.toISOString())
        .orderBy('timestamp', 'asc')
        .limit(1)
        .select('height')
        .as('height_from'),
      this.knex('blocks')
        .where('timestamp', '<=', end.toISOString())
        .orderBy('timestamp', 'desc')
        .limit(1)
        .select('height')
        .as('height_to'),
    ) as any[];

    const windowTxsCTE = this.knex('address_transactions')
      .join('blocks', 'blocks.height', 'address_transactions.block_height')
      .where('address_transactions.address_id', addressIdSubquery)
      .modify((builder) => {
        if (heights?.height_from == null || heights?.height_to == null) {
          builder.whereRaw('false');
        } else {
          builder.whereBetween('address_transactions.block_height', [heights.height_from, heights.height_to]);
        }
      })
      .select('address_transactions.tx_id', 'blocks.timestamp');

    const openingCTE = this.knex('address_balance_deltas')
      .where('address_id', addressIdSubquery)
      .andWhere('day', '<', startDay.toISOString().slice(0, 10))
      .select(this.knex.raw('COALESCE(SUM(received) - SUM(sent), 0)::bigint as opening'));

    const ranges = this.knex
      .from(this.knex.raw(`generate_series(${startSql}, ${endSql}, '${interval}'::interval) date_to`))
      .select('date_to')
      .select(
        this.knex.raw(
          'LAG(date_to, 1, ?::timestamptz) OVER (ORDER BY date_to ASC) AS date_from',
          [start.toISOString()]
        )
      );

    const allTxsCTE = this.knex('window_txs')
      .join('tx_outputs', 'tx_outputs.tx_id', 'window_txs.tx_id')
      .where('tx_outputs.address_id', addressIdSubquery)
      .select('window_txs.timestamp', this.knex.raw('tx_outputs.value::bigint as value'), this.knex.raw("'received' as direction"))
      .unionAll(
        this.knex('window_txs')
          .join('tx_inputs', 'tx_inputs.tx_id', 'window_txs.tx_id')
          .where('tx_inputs.address_id', addressIdSubquery)
          .select('window_txs.timestamp', this.knex.raw('COALESCE(tx_inputs.amount, 0)::bigint as value'), this.knex.raw("'spent' as direction"))
      );

    const flowsCTE = this.knex('all_txs')
      .select('timestamp')
      .select(
        this.knex.raw(
          "COALESCE(SUM(value) FILTER (WHERE direction = 'received'), 0)::bigint - COALESCE(SUM(value) FILTER (WHERE direction = 'spent'), 0)::bigint AS net_change"
        )
      )
      .groupBy('timestamp');

    // Rollup days before the window, plus the first partial day before `start`.
    const initialBalanceCTE = this.knex('flows')
      .where('timestamp', '<', start.toISOString())
      .select(
        this.knex.raw('(SELECT opening FROM opening) + COALESCE(SUM(net_change), 0)::bigint AS initial_balance')
      );

    const bucketsCTE = this.knex('ranges')
      .select('date_from')
      .select(
        this.knex.raw('COALESCE(SUM(flows.net_change), 0)::bigint AS net_change')
      )
      .leftJoin('flows', function () {
        this.on('flows.timestamp', '>', 'ranges.date_from')
          .andOn('flows.timestamp', '<=', 'ranges.date_to');
      })
      .groupBy('date_from');

    const rows = await this.knex
      .with('opening', openingCTE)
      .with('window_txs', windowTxsCTE)
      .with('all_txs', allTxsCTE)
      .with('flows', flowsCTE)
      .with('ranges', ranges)
      .with('initial_balance', initialBalanceCTE)
      .with('buckets', bucketsCTE)
      .select('date_from')
      .select(
        this.knex.raw(
          '(SELECT initial_balance FROM initial_balance) + SUM(net_change) OVER (ORDER BY date_from ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS balance'
        )
      )
      .from('buckets')
      .orderBy('date_from', 'asc');

    return rows
      .map((row: any) => {
        const timestamp = new Date(row.date_from);
        const data = {balance: row.balance !== null ? row.balance.toString() : '0'};

        return new SeriesData(timestamp, data)
      })
  }

  getAddressUtxo = async (address: string, page: number, limit: number, order: string): Promise<PaginatedResultSet<Utxo>> => {
    const fromRank = (page - 1) * limit;

    const addressIdSubquery = this.knex('addresses').select('id').where('address', address);

    const countSubquery = this.knex('utxo')
      .where('address_id', addressIdSubquery)
      .count('* as total');

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery');

    const pageSubquery = this.knex('utxo')
      .where('address_id', addressIdSubquery)
      .select('tx_id', 'vout_index', 'amount')
      .orderBy('amount', order)
      .limit(limit)
      .offset(fromRank);

    const rows = await this.knex('page')
      .with('total_count', countSubquery)
      .with('page', pageSubquery)
      .leftJoin('transactions', 'transactions.id', 'page.tx_id')
      .leftJoin('tx_outputs', function () {
        this.on('tx_outputs.tx_id', '=', 'page.tx_id')
          .andOn('tx_outputs.vout_index', '=', 'page.vout_index');
      })
      .leftJoin('blocks', 'blocks.height', 'transactions.block_height')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .select(
        'transactions.hash as prev_tx_hash',
        'page.vout_index as prev_vout_index',
        'transactions.block_height',
        'tx_outputs.script_pub_key',
        'blocks.timestamp as timestamp',
        this.knex.raw('page.amount::text as amount'),
        this.knex.raw('max_height - transactions.block_height + 1 as confirmations'),
      )
      .select(this.knex('total_count').select('total').as('total_count'))
      // The CTE's own ordering does not survive the joins.
      .orderBy('page.amount', order);

    const [row] = rows;

    return new PaginatedResultSet(
      rows.map((r: any) => Utxo.fromRow({...r, address})),
      page,
      limit,
      row?.total_count ?? -1,
    );
  }

  // Paginated: the unspent set across an xpub's addresses is unbounded. Largest
  // first, so a wallet building a spend finds its inputs on page one.
  getXpubUtxo = async (addressIds: number[], page: number, limit: number): Promise<PaginatedResultSet<Utxo>> => {
    if (addressIds.length === 0) {
      return new PaginatedResultSet<Utxo>([], page, limit, 0);
    }

    const fromRank = (page - 1) * limit;

    const countSubquery = this.knex('utxo')
      .whereRaw('address_id = ANY(?)', [addressIds])
      .count('* as total');

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery');

    const pageSubquery = this.knex('utxo')
      .whereRaw('address_id = ANY(?)', [addressIds])
      .select('tx_id', 'vout_index', 'amount', 'address_id')
      .orderBy('amount', 'desc')
      .limit(limit)
      .offset(fromRank);

    const rows = await this.knex('page')
      .with('total_count', countSubquery)
      .with('page', pageSubquery)
      .leftJoin('addresses', 'addresses.id', 'page.address_id')
      .leftJoin('transactions', 'transactions.id', 'page.tx_id')
      .leftJoin('tx_outputs', function () {
        this.on('tx_outputs.tx_id', '=', 'page.tx_id')
          .andOn('tx_outputs.vout_index', '=', 'page.vout_index');
      })
      .leftJoin('blocks', 'blocks.height', 'transactions.block_height')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .select(
        'addresses.address',
        'transactions.hash as prev_tx_hash',
        'page.vout_index as prev_vout_index',
        'transactions.block_height',
        'tx_outputs.script_pub_key',
        'blocks.timestamp as timestamp',
        this.knex.raw('page.amount::text as amount'),
        this.knex.raw('max_height - transactions.block_height + 1 as confirmations'),
      )
      .select(this.knex('total_count').select('total').as('total_count'))
      .orderBy('page.amount', 'desc');

    const [row] = rows;

    return new PaginatedResultSet(Utxo.fromRows(rows), page, limit, row?.total_count ?? 0);
  }

  getAddressesUtxo = async (addresses: string[]): Promise<Utxo[]> => {
    const idsCTE = this.knex('addresses')
      .whereIn('address', [...new Set(addresses)])
      .select('id', 'address');

    const blockMaxHeightSubquery = this.knex('blocks')
      .select(this.knex.raw('MAX(height) as max_height'))
      .as('height_subquery');

    const rows = await this.knex('utxo')
      .with('ids', idsCTE)
      .join('ids', 'ids.id', 'utxo.address_id')
      .leftJoin('transactions', 'transactions.id', 'utxo.tx_id')
      .leftJoin('tx_outputs', function () {
        this.on('tx_outputs.tx_id', '=', 'utxo.tx_id')
          .andOn('tx_outputs.vout_index', '=', 'utxo.vout_index');
      })
      .leftJoin('blocks', 'blocks.height', 'transactions.block_height')
      .join(blockMaxHeightSubquery, this.knex.raw('true'))
      .select(
        'ids.address',
        'transactions.hash as prev_tx_hash',
        'utxo.vout_index as prev_vout_index',
        'transactions.block_height',
        'tx_outputs.script_pub_key',
        'blocks.timestamp as timestamp',
        this.knex.raw('utxo.amount::text as amount'),
        this.knex.raw('max_height - transactions.block_height + 1 as confirmations'),
      )
      .orderBy('ids.address', 'asc')
      .orderBy('utxo.amount', 'desc');

    return Utxo.fromRows(rows);
  }

  getBalancesInfo = async (page: number, limit: number, order: string): Promise<PaginatedResultSet<AddressBalance>> => {
    const fromRank = (page - 1) * limit;

    const subquery = this.knex('pg_class')
      .select(this.knex.raw('reltuples::bigint'))
      .whereRaw(`relname='address_balances'`)
      .limit(1)
      .as('total_count')

    const rows = await this.knex('address_balances')
      .select('balance', 'address')
      .select(this.knex(subquery).as('total_count'))
      .orderBy('balance', order)
      .leftJoin('addresses', 'addresses.id', 'address_id')
      .limit(limit)
      .offset(fromRank);

    const [row] = rows;

    return new PaginatedResultSet(rows, page, limit, row?.total_count ?? -1);
  }

  getAddressesActivity = async (start: Date, end: Date, page: number, limit: number, order: string): Promise<PaginatedResultSet<Address>> => {
    const fromRank = (page - 1) * limit;
    const msPerDay = 86400000;
    const fmtDay = (d: Date) => d.toISOString().slice(0, 10);

    // Window boundary math (plain dates, no queries yet). Short windows (≤3d)
    // run fully live; longer ones are stitched from the coarsest source able
    // to serve each stretch, keeping the partial edge days live so results
    // stay exact to the timestamp at any interval:
    //
    //   start ─live─ midnight ─daily─ Monday ─weekly─ Monday ─daily─ midnight ─live─ end
    //
    const isShortWindow = end.getTime() - start.getTime() <= ADDRESSES_ACTIVITY_LOW_PRECISION_AFTER;

    const startNextDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1));
    const endDayStart = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    const startsAtMidnight = startNextDay.getTime() - start.getTime() === msPerDay;

    // First whole-day boundary; whatever lies before it is served live.
    const dayLo = startsAtMidnight ? start : startNextDay;

    // Whole ISO weeks inside [dayLo, endDayStart): first Monday at or after
    // dayLo, last Monday at or before endDayStart (date_trunc('week') weeks
    // start on Monday; getUTCDay() is 0=Sun..6=Sat). Days outside that span
    // stay on the daily table.
    const weekLo = new Date(dayLo.getTime() + ((8 - dayLo.getUTCDay()) % 7) * msPerDay);
    const weekHi = new Date(endDayStart.getTime() - ((endDayStart.getUTCDay() + 6) % 7) * msPerDay);
    const useWeekly = !isShortWindow
      && end.getTime() - start.getTime() > ADDRESSES_ACTIVITY_WEEKLY_AFTER
      && weekLo < weekHi;

    // Timestamp slices computed live from the tx tables, and [lo, hi) day
    // ranges served by the daily rollup. The -1ms keeps the start slice
    // exclusive of the midnight the day buckets own, so nothing is counted
    // twice; the end slice [endDayStart, end] overlaps nothing because the
    // bucket of end's own day is never in the interior.
    const liveWindows: Array<{ from: Date; to: Date }> = [];
    const dayWindows: Array<{ from: Date; to: Date }> = [];

    if (isShortWindow) {
      liveWindows.push({ from: start, to: end });
    } else {
      if (!startsAtMidnight) liveWindows.push({ from: start, to: new Date(startNextDay.getTime() - 1) });
      if (end.getTime() > endDayStart.getTime()) liveWindows.push({ from: endDayStart, to: end });

      if (useWeekly) {
        if (dayLo < weekLo) dayWindows.push({ from: dayLo, to: weekLo });
        if (weekHi < endDayStart) dayWindows.push({ from: weekHi, to: endDayStart });
      } else if (dayLo < endDayStart) {
        dayWindows.push({ from: dayLo, to: endDayStart });
      }
    }

    // Subqueries — every part returns the same (address_id, tx_count) shape,
    // so any mix of them can be UNION ALL'ed and summed per address.
    const parts: Knex.QueryBuilder[] = [];

    for (const { from, to } of liveWindows) {
      // Resolve the slice to literal block heights first: concrete bounds let
      // the planner pick index nested-loops into the huge tx tables.
      const heightRanges = await this.knex('blocks')
        .whereBetween('timestamp', [from.toISOString(), to.toISOString()])
        .select(
          this.knex.raw('min(height) as height_from'),
          this.knex.raw('max(height) as height_to'),
        );

      const [heights] = heightRanges as any[];

      if (heights?.height_from == null) {
        continue; // no blocks inside this slice
      }

      const windowTxs = this.knex('transactions')
        .whereBetween('block_height', [heights.height_from, heights.height_to])
        .select('id as tx_id');

      // UNION dedups (address_id, tx_id) pairs, so an address counts a
      // transaction once even when it appears on both the input and output
      // side. Derived tables (not CTEs) so both live slices can sit in one
      // statement without name collisions.
      const addressTxs = this.knex('tx_outputs')
        .join(windowTxs.clone().as('window_txs'), 'window_txs.tx_id', 'tx_outputs.tx_id')
        .whereNotNull('tx_outputs.address_id')
        .select('tx_outputs.address_id', 'tx_outputs.tx_id')
        .union(
          this.knex('tx_inputs')
            .join(windowTxs.clone().as('window_txs'), 'window_txs.tx_id', 'tx_inputs.tx_id')
            .whereNotNull('tx_inputs.address_id')
            .select('tx_inputs.address_id', 'tx_inputs.tx_id'),
        );

      parts.push(
        this.knex(addressTxs.as('address_txs'))
          .select('address_id')
          .count('* as tx_count')
          .groupBy('address_id'),
      );
    }

    for (const { from, to } of dayWindows) {
      parts.push(
        this.knex('address_activity')
          .where('day', '>=', fmtDay(from))
          .andWhere('day', '<', fmtDay(to))
          .andWhere('tx_count', '>', ADDRESSES_ACTIVITY_DAILY_MIN_TX_COUNT)
          .select('address_id', 'tx_count'),
      );
    }

    if (useWeekly) {
      parts.push(
        this.knex('address_activity_weekly')
          .where('week', '>=', fmtDay(weekLo))
          .andWhere('week', '<', fmtDay(weekHi))
          .andWhere('tx_count', '>', ADDRESSES_ACTIVITY_WEEKLY_MIN_TX_COUNT)
          .select('address_id', 'tx_count'),
      );
    }

    if (parts.length === 0) {
      return new PaginatedResultSet([], page, limit, -1);
    }


    // Union from an empty base builder: hanging the unions off parts[0] would
    // render that part's GROUP BY after the union list (knex places the base
    // query's trailing clauses last), which is invalid SQL.
    const activity = this.knex.queryBuilder().unionAll(parts, true);

    const ranked = this.knex('activity')
      .select('address_id')
      .sum('tx_count as tx_count')
      .groupBy('address_id');

    // Paginate over the narrow (address_id, tx_count) ranking first and only
    // then join addresses, so the join and the final sort touch `limit` rows
    // instead of the whole ranking (which can exceed a million addresses).
    // The tie-break is address_id, not address, for the same reason. Keeping
    // total_count as a scalar subquery instead of count(*) OVER () lets the
    // pagination sort run as an in-memory top-N heapsort rather than a full
    // sort feeding a window aggregate.
    const rankedPage = this.knex('ranked')
      .select('address_id', 'tx_count')
      .orderBy('tx_count', order)
      .orderBy('address_id', 'asc')
      .limit(limit)
      .offset(fromRank);

    const rows = await this.knex('ranked_page')
      .with('activity', activity)
      .with('ranked', ranked)
      .with('ranked_page', rankedPage)
      .join('addresses', 'addresses.id', 'ranked_page.address_id')
      .select('addresses.address')
      .select(this.knex.raw('ranked_page.tx_count::text as tx_count'))
      .select(this.knex('ranked').count('*').as('total_count'))
      .orderBy('ranked_page.tx_count', order)
      .orderBy('ranked_page.address_id', 'asc');

    const [row] = rows;

    return new PaginatedResultSet(
      rows.map((r: any) => Address.fromRow(r)),
      page,
      limit,
      row?.total_count ?? -1,
    );
  }

  getAddressesSeries = async (start: Date, end: Date, interval: string, intervalInMs: number): Promise<SeriesData[]> => {
    const startSql = `'${new Date(start.getTime() + intervalInMs).toISOString()}'::timestamptz`;
    const endSql = `'${new Date(end.getTime()).toISOString()}'::timestamptz`;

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

    const rows = await this.knex
      .with('ranges', ranges)
      .select('date_from')
      .select(this.knex.raw('COALESCE(SUM(chain_stats_hourly.new_addresses), 0) AS new_addresses'))
      .from('ranges')
      .leftJoin('chain_stats_hourly', function () {
        this.on('chain_stats_hourly.hour', '>=', 'ranges.date_from')
          .andOn('chain_stats_hourly.hour', '<', 'ranges.date_to');
      })
      .groupBy('date_from')
      .orderBy('date_from', 'asc');

    const [{before}] = await this.knex('chain_stats_hourly')
      .where('hour', '<', start.toISOString())
      .select(this.knex.raw('COALESCE(SUM(new_addresses), 0) AS before')) as any[];

    let total = Number(before);

    return rows.map((row: any) => {
      total += Number(row.new_addresses);

      return new SeriesData(new Date(row.date_from), {
        newAddresses: Number(row.new_addresses),
        totalAddresses: total,
      });
    });
  }
}