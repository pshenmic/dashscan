import { ADDRESS_RE, NETWORK } from '../../constants';
import { duffsToDash } from '../../utils';
import BlocksDAO from '../../dao/BlocksDAO';
import TransactionsDAO from '../../dao/TransactionsDAO';
import AddressesDAO from '../../dao/AddressesDAO';
import MasternodesDAO from '../../dao/MasternodesDAO';
import SeriesData from '../../models/SeriesData';
import { PERIOD_ARG, GRANULARITY_ARG, parsePeriod, seriesWindow } from './guards';

interface SeriesMetric {
  dao: 'blocksDAO' | 'transactionsDAO' | 'addressesDAO';
  method: string;
  field: string;
  unit: string;
  dash?: boolean;
  ths?: boolean;
  address?: boolean;
  extra?: any[];
}

const SERIES_METRICS: Record<string, SeriesMetric> = {
  transactions: { dao: 'transactionsDAO', method: 'getTransactionCountSeries', field: 'count', unit: 'count', extra: [false] },
  new_addresses: { dao: 'addressesDAO', method: 'getAddressesSeries', field: 'newAddresses', unit: 'count' },
  total_addresses: { dao: 'addressesDAO', method: 'getAddressesSeries', field: 'totalAddresses', unit: 'count' },
  avg_tx_per_block: { dao: 'blocksDAO', method: 'getTxCountStats', field: 'avg', unit: 'count' },
  // H/s strings exceed the safe integer range on mainnet; serve TH/s instead.
  hash_rate: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'hashRate', unit: 'TH/s', ths: true },
  difficulty: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'difficulty', unit: 'difficulty' },
  fees: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'fees', unit: 'duffs', dash: true },
  coinjoin_amount: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'coinjoinAmount', unit: 'duffs', dash: true },
  masternodes: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'masternodes', unit: 'count' },
  evonodes: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'evonodes', unit: 'count' },
  peers: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'peers', unit: 'count' },
  utxo_count: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'utxoCount', unit: 'count' },
  credit_pool_balance: { dao: 'blocksDAO', method: 'getChainStatsSeries', field: 'creditPoolBalance', unit: 'duffs', dash: true },
  address_balance: { dao: 'addressesDAO', method: 'getAddressBalanceSeries', field: 'balance', unit: 'duffs', dash: true, address: true },
};

export const activitySeries = {
  description: 'Only for trends over time. Returns one row per time bucket, never per category. Metrics: transaction count, new/total addresses, average transactions per block, hash rate (TH/s), difficulty, fees, CoinJoin amount, masternode/evo node/peer counts, UTXO count, credit pool balance, or one address balance (metric address_balance requires address). Monetary rows carry ready value_dash.',
  properties: {
    metric: { type: 'string', enum: Object.keys(SERIES_METRICS) },
    granularity: GRANULARITY_ARG,
    period: PERIOD_ARG,
    address: { type: 'string', description: 'required for metric address_balance: a Dash address of the indexed network' },
  },
  required: ['metric'],
  deps: ['blocksDAO', 'transactionsDAO', 'addressesDAO'],
  dataAccess: true,

  handler: async (deps: any, { metric, granularity, period, address }: any) => {
    if (typeof metric !== 'string' || !Object.hasOwn(SERIES_METRICS, metric)) {
      throw new Error(`metric must be one of: ${Object.keys(SERIES_METRICS).join(', ')}`);
    }

    const { dao, method, field, unit, dash, ths, address: needsAddress, extra } = SERIES_METRICS[metric];
    const [from, to, interval, ms] = seriesWindow(period, granularity);

    let rows: SeriesData[];
    if (needsAddress) {
      if (typeof address !== 'string' || !ADDRESS_RE[NETWORK].test(address)) {
        throw new Error(`address must be a valid ${NETWORK} address for metric address_balance`);
      }
      rows = await deps.addressesDAO.getAddressBalanceSeries(address, from, to, interval, ms);
    } else {
      rows = await deps[dao][method](from, to, interval, ms, ...(extra ?? []));
    }

    return {
      unit,
      rows: rows.map(r => {
        const raw = r.data?.[field];
        const value = raw == null ? null
          : ths ? Number((Number(raw) / 1e12).toFixed(6))
          : Number(raw);

        return {
          timestamp: r.timestamp instanceof Date ? r.timestamp.toISOString() : r.timestamp,
          value,
          ...(dash && raw != null ? { value_dash: duffsToDash(raw) } : {}),
        };
      }),
    };
  },
};

export const chainStats = {
  description: 'Summary fields only. Cannot supply category rows for a chart. Period totals (default last 30 days), collected fees and CoinJoin amount (duffs and ready *_dash), asset lock/unlock counts and amounts, plus current chain state (latest height, block time, mempool size, hash rate in TH/s, superblock heights) and masternode counts. Transaction categories overlap: they are subsets of total, not a partition.',
  properties: { period: PERIOD_ARG },
  deps: ['blocksDAO', 'transactionsDAO', 'masternodesDAO'],
  dataAccess: true,

  handler: async ({ blocksDAO, transactionsDAO, masternodesDAO }: { blocksDAO: BlocksDAO; transactionsDAO: TransactionsDAO; masternodesDAO: MasternodesDAO }, { period }: any) => {
    const [from, to] = parsePeriod(period);
    const [transactions, assets, chain, masternodes] = await Promise.all([
      transactionsDAO.getTransactionStats(from, to),
      transactionsDAO.getAssetLockStats(from, to),
      // Same sample windows as the /chain/stats endpoint.
      blocksDAO.getChainStats(120, 20),
      masternodesDAO.getMasternodeStats(),
    ]);

    return {
      period: { start: from.toISOString(), end: to.toISOString() },
      transactions: transactions == null ? null : {
        total: transactions.total,
        special: transactions.special,
        coinjoin: transactions.coinjoin,
        multisig: transactions.multisig,
        normal: transactions.normal,
        fees: transactions.fees,
        fees_dash: duffsToDash(transactions.fees),
        average_fee: transactions.averageFee,
        average_fee_dash: duffsToDash(transactions.averageFee),
        coinjoin_amount: transactions.coinjoinAmount,
        coinjoin_amount_dash: duffsToDash(transactions.coinjoinAmount),
      },
      asset_locks: {
        lock_count: assets.assetLock.count,
        lock_amount: assets.assetLock.amount,
        lock_amount_dash: duffsToDash(assets.assetLock.amount),
        unlock_count: assets.assetUnlock.count,
        unlock_amount: assets.assetUnlock.amount,
        unlock_amount_dash: duffsToDash(assets.assetUnlock.amount),
      },
      chain: {
        latest_height: chain.latestHeight,
        block_time_ms: chain.blockTime,
        transactions_per_second: chain.transactionsPerSecond,
        mempool_size: chain.mempoolSize,
        hash_rate_ths: chain.hashRate != null ? Number((Number(chain.hashRate) / 1e12).toFixed(6)) : null,
        latest_superblock_height: chain.latestSuperblockHeight,
        next_superblock_height: chain.nextSuperblockHeight,
      },
      masternodes: {
        total: masternodes.total,
        regular: masternodes.regular,
        evo: masternodes.evo,
        regular_enabled: masternodes.regularEnabled,
        evo_enabled: masternodes.evoEnabled,
        required_proposal_votes: masternodes.requiredProposalVotes,
      },
    };
  },
};
