import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runExplorerTool } from '../src/ai/tools';

const mustNotCall = async () => { throw new Error('must not be called'); };

const emptyPage = { resultSet: [], pagination: { total: 0 } };

describe('explorer tool guards', () => {
  it('should reject non-string tool names and prototype keys before dispatch', async () => {
    await assert.rejects(runExplorerTool({}, ['activity_series'] as any, {}), /unknown explorer tool/);
    await assert.rejects(runExplorerTool({}, 'constructor', {}), /unknown explorer tool/);
  });

  it('should read each activity metric from the field returned by its DAO and convert units', async () => {
    const series = async () => [{
      timestamp: new Date('2026-01-01T00:00:00Z'),
      data: { count: 5, newAddresses: 7, avg: 2.5, hashRate: '2000000000000', fees: 150000000, balance: '100000000' },
    }];
    const service = {
      transactionsDAO: { getTransactionCountSeries: series },
      addressesDAO: { getAddressesSeries: series, getAddressBalanceSeries: series },
      blocksDAO: { getTxCountStats: series, getChainStatsSeries: series },
    };

    const tx = await runExplorerTool(service, 'activity_series', { metric: 'transactions' });
    assert.equal(tx.rows[0].value, 5);
    assert.equal(tx.rows[0].timestamp, '2026-01-01T00:00:00.000Z');

    const addresses = await runExplorerTool(service, 'activity_series', { metric: 'new_addresses' });
    assert.equal(addresses.rows[0].value, 7);

    // H/s strings exceed the safe integer range; the tool serves TH/s.
    const hashRate = await runExplorerTool(service, 'activity_series', { metric: 'hash_rate' });
    assert.equal(hashRate.unit, 'TH/s');
    assert.equal(hashRate.rows[0].value, 2);

    const fees = await runExplorerTool(service, 'activity_series', { metric: 'fees' });
    assert.equal(fees.rows[0].value_dash, 1.5);
  });

  it('should cap series buckets and reject inverted periods and wrong enums', async () => {
    const wide = { start: '2020-01-01T00:00:00Z', end: '2026-01-01T00:00:00Z' };

    await assert.rejects(runExplorerTool({}, 'activity_series', { metric: 'transactions', granularity: 'hour', period: wide }), /at most 100 buckets/);
    await assert.rejects(runExplorerTool({}, 'activity_series', { metric: 'transactions', period: { start: '2026-01-02T00:00:00Z', end: '2026-01-01T00:00:00Z' } }), /before period.end/);
    await assert.rejects(runExplorerTool({}, 'activity_series', { metric: 'constructor' }), /metric must be one of/);
    await assert.rejects(runExplorerTool({}, 'activity_series', { metric: 'transactions', granularity: 'constructor' }), /granularity must be one of/);
  });

  it('should require a valid network address for the balance series', async () => {
    const service: any = { addressesDAO: { getAddressBalanceSeries: mustNotCall }, blocksDAO: {}, transactionsDAO: {} };

    await assert.rejects(runExplorerTool(service, 'activity_series', { metric: 'address_balance' }), /address must be a valid/);
    await assert.rejects(runExplorerTool(service, 'activity_series', { metric: 'address_balance', address: 'XmainnetAddressOnTestnet1111111111111' }), /address must be a valid/);

    let calledWith: any;
    service.addressesDAO.getAddressBalanceSeries = async (...args: any[]) => { calledWith = args; return []; };
    await runExplorerTool(service, 'activity_series', { metric: 'address_balance', address: 'yM9p6V5qJXwRnKcEaTfHbDsUvGxZjNkQw' });
    assert.equal(calledWith[0], 'yM9p6V5qJXwRnKcEaTfHbDsUvGxZjNkQw');
  });

  it('should convert chain stats units and project the composed shape', async () => {
    const service = {
      transactionsDAO: {
        getTransactionStats: async () => ({ total: 100, special: 10, coinjoin: 5, multisig: 3, normal: 90, fees: 100000000, averageFee: 1000, coinjoinAmount: 500000000 }),
        getAssetLockStats: async () => ({ assetLock: { count: 2, amount: '100000000' }, assetUnlock: { count: 1, amount: '50000000' } }),
      },
      blocksDAO: {
        getChainStats: async () => ({ latestHeight: 42, blockTime: 150000, transactionsPerSecond: 1.5, mempoolSize: 7, hashRate: '1000000000000', latestSuperblockHeight: 40, nextSuperblockHeight: 64 }),
      },
      masternodesDAO: {
        getMasternodeStats: async () => ({ total: 100, regular: 90, evo: 10, regularEnabled: 85, evoEnabled: 9, requiredProposalVotes: 13 }),
      },
    };

    const stats = await runExplorerTool(service, 'chain_stats', {});

    assert.equal(stats.transactions.fees_dash, 1);
    assert.equal(stats.transactions.coinjoin_amount_dash, 5);
    assert.equal(stats.asset_locks.lock_amount_dash, 1);
    assert.equal(stats.chain.hash_rate_ths, 1);
    assert.equal(stats.chain.latest_height, 42);
    assert.equal(stats.masternodes.total, 100);
  });

  it('should clamp deep pages and oversized limits to bound the offset scan', async () => {
    let args: any;
    const service = { blocksDAO: { getBlocks: async (...a: any[]) => { args = a; return emptyPage; } } };

    await runExplorerTool(service, 'list_objects', { kind: 'blocks', page: 999999, limit: 100 });
    assert.equal(args[0], 10); // page x limit <= 1000

    await runExplorerTool(service, 'list_objects', { kind: 'blocks', limit: 5000 });
    assert.equal(args[1], 100);
  });

  it('should reject unsafe filters, wrong enums and prototype kinds before touching the DAO', async () => {
    const service = {
      blocksDAO: { getBlocks: mustNotCall },
      transactionsDAO: { getTransactions: mustNotCall },
      addressesDAO: { getAddresses: mustNotCall, getBalancesInfo: mustNotCall, getAddressesActivity: mustNotCall },
      masternodesDAO: { getMasternodes: mustNotCall },
    };

    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'constructor' }), /kind must be one of/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { type: 'CLASSIC%' } }), /filters.type/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { type: "x'; DROP TABLE blocks;--" } }), /filters.type/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { type: 'NOT_A_TYPE' } }), /filters.type must be one of/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { coinjoin: 'yes' } }), /boolean/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { block_height: -1 } }), /non-negative/);
  });

  it('should map transaction type names to the enum and project lean rows', async () => {
    let args: any;
    const service = {
      transactionsDAO: {
        getTransactions: async (...a: any[]) => {
          args = a;
          return {
            resultSet: [{ hash: 'a'.repeat(64), type: 'CLASSIC', blockHeight: 1, amount: '150000000', vIn: [{}], vOut: [{}], extraPayload: { big: true } }],
            pagination: { total: 1 },
          };
        },
      },
    };

    const result = await runExplorerTool(service, 'list_objects', { kind: 'transactions', filters: { type: 'ASSET_LOCK' } });

    assert.equal(args[3], 8); // TransactionType.ASSET_LOCK
    assert.equal(result.total_count, 1);
    assert.equal(result.rows[0].amount_dash, 1.5);
    assert.equal(result.rows[0].vIn, undefined);
    assert.equal(result.rows[0].extraPayload, undefined);
  });

  it('should validate lookup keys per kind with actionable errors', async () => {
    await assert.rejects(runExplorerTool({}, 'lookup_object', { kind: 'transaction', key: 'not a hash' }), /key must be/);
    await assert.rejects(runExplorerTool({}, 'lookup_object', { kind: 'transaction', key: 'abc' }), /64-char hex/);
    await assert.rejects(runExplorerTool({}, 'lookup_object', { kind: 'block', key: 'abc' }), /height.*64-char hex/);
    await assert.rejects(runExplorerTool({}, 'lookup_object', { kind: 'address', key: 'XmainnetAddressOnTestnet1111111111111' }), /valid .* address/);
    await assert.rejects(runExplorerTool({}, 'lookup_object', { kind: 'constructor', key: 'abc' }), /kind must be one of/);
  });

  it('should pass a not-found lookup through as null, not a projection crash', async () => {
    const service = { transactionsDAO: { getTransactionByHash: async () => null } };

    assert.equal(await runExplorerTool(service, 'lookup_object', { kind: 'transaction', key: 'a'.repeat(64) }), null);
  });

  it('should resolve a block by height through the search DAO', async () => {
    const service = {
      searchDAO: { search: async (key: string) => ({ block: { height: Number(key), hash: 'b'.repeat(64), txCount: 3 } }) },
      blocksDAO: { getBlockByHash: mustNotCall },
    };

    const block = await runExplorerTool(service, 'lookup_object', { kind: 'block', key: '42' });

    assert.equal(block.height, 42);
    assert.equal(block.tx_count, 3);
  });

  it('should require the indexed key for the heavy list kinds', async () => {
    const service = {
      transactionsDAO: { getTransactionsByBlockHeight: mustNotCall, getAddressTransactions: mustNotCall, getMasternodeTransactions: mustNotCall },
      addressesDAO: { getAddressUtxo: mustNotCall, getAddressPayouts: mustNotCall },
    };

    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'block_transactions' }), /filters.block_height/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'address_transactions', filters: { address: 'bad' } }), /filters.address/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'address_utxo', filters: {} }), /filters.address/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'address_payouts', filters: { address: 'XmainnetOnTestnet111111111111111111' } }), /filters.address/);
    await assert.rejects(runExplorerTool(service, 'list_objects', { kind: 'masternode_transactions', filters: { pro_tx_hash: 'abc' } }), /filters.pro_tx_hash/);
  });

  it('should project UTXOs and payouts with ready DASH values', async () => {
    const address = 'yM9p6V5qJXwRnKcEaTfHbDsUvGxZjNkQw';
    const service = {
      addressesDAO: {
        getAddressUtxo: async () => ({
          resultSet: [{ prevTxHash: 'c'.repeat(64), vOutIndex: 0, amount: '250000000', blockHeight: 10, scriptPubKeyHex: '76a914...' }],
          pagination: { total: 1 },
        }),
        getAddressPayouts: async () => ({
          resultSet: [{ txid: 'd'.repeat(64), amount: '100000000', timestamp: new Date('2026-01-01T00:00:00Z') }],
          pagination: { total: 1 },
        }),
      },
    };

    const utxo = await runExplorerTool(service, 'list_objects', { kind: 'address_utxo', filters: { address } });
    assert.equal(utxo.rows[0].amount_dash, 2.5);
    assert.equal(utxo.rows[0].scriptPubKeyHex, undefined);

    const payouts = await runExplorerTool(service, 'list_objects', { kind: 'address_payouts', filters: { address } });
    assert.equal(payouts.rows[0].amount_dash, 1);
    assert.equal(payouts.rows[0].timestamp, '2026-01-01T00:00:00.000Z');
  });

  it('should list peers and user agents with validated filters and lean rows', async () => {
    const service = {
      peersDAO: {
        getPeers: async () => ({
          resultSet: [{ address: '1.2.3.4:9999', host: '1.2.3.4', port: 9999, available: true, protocolVersion: 70230, userAgent: '/Dash:24.0.0/', startHeight: 100, lastSeen: new Date('2026-01-01T00:00:00Z'), geo: { countryCode: 'US' } }],
          pagination: { total: 1 },
        }),
        getUserAgents: async () => ({ resultSet: [{ userAgent: '/Dash:24.0.0/', count: 5 }], pagination: { total: 1 } }),
      },
    };

    const peers = await runExplorerTool(service, 'peers', { kind: 'peers' });
    assert.equal(peers.rows[0].host, '1.2.3.4');
    assert.equal(peers.rows[0].country, 'US');
    assert.equal(peers.rows[0].last_seen, '2026-01-01T00:00:00.000Z');

    const agents = await runExplorerTool(service, 'peers', { kind: 'user_agents' });
    assert.equal(agents.rows[0].count, 5);

    await assert.rejects(runExplorerTool(service, 'peers', { kind: 'constructor' }), /kind must be one of/);
    await assert.rejects(runExplorerTool(service, 'peers', { kind: 'peers', filters: { available: 'yes' } }), /boolean/);
    await assert.rejects(runExplorerTool(service, 'peers', { kind: 'peers', filters: { country: 'US%' } }), /filters.country/);
  });

  it('should aggregate peer country distribution into a pie-ready top + Other', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ country: `C${i}`, count: 20 - i }));
    const service = {
      peersDAO: { getCountryDistribution: async () => ({ total_peers: 210, total_countries: 20, rows: [...rows.slice(0, 11), { country: 'Other', count: 45 }] }) },
    };

    const result = await runExplorerTool(service, 'peers', { kind: 'countries' });

    assert.equal(result.total_countries, 20);
    assert.equal(result.rows.length, 12); // top 11 + Other, fits the pie limit
    assert.equal(result.rows[11].country, 'Other');
    // create_chart reads the rows array from the payload.
    assert.equal(result.rows[0].country, 'C0');
  });

  it('should query governance with validated keys and project DASH amounts', async () => {
    const hash = 'a'.repeat(64);
    const service = {
      governanceDAO: {
        getProposals: async () => [{ hash, name: 'Test', paymentAmount: 10.5, absoluteYesCount: 100, yesCount: 120, noCount: 20, abstainCount: 5, enoughVotes: true, enoughFunds: false, creationTime: new Date('2026-01-01T00:00:00Z') }],
        getProposalByHash: async () => ({ hash, name: 'Test', paymentAmount: 10.5, votes: [{ outpoint: 'x', time: new Date('2026-01-01T00:00:00Z'), outcome: 'yes', signal: 'funding', proTxHash: hash }], payouts: [] }),
        getBudgetInfo: async () => 123.45,
      },
    };

    const proposals = await runExplorerTool(service, 'governance', { kind: 'proposals' });
    assert.equal(proposals[0].payment_amount_dash, 10.5);
    assert.equal(proposals[0].creation_time, '2026-01-01T00:00:00.000Z');

    const proposal = await runExplorerTool(service, 'governance', { kind: 'proposal', filters: { hash } });
    assert.equal(proposal.votes.length, 1);
    assert.equal(proposal.votes[0].outcome, 'yes');

    const budget = await runExplorerTool(service, 'governance', { kind: 'budget', filters: { height: 100 } });
    assert.equal(budget.budget_dash, 123.45);

    await assert.rejects(runExplorerTool(service, 'governance', { kind: 'proposal', filters: { hash: 'bad' } }), /64-char hex/);
    await assert.rejects(runExplorerTool(service, 'governance', { kind: 'budget', filters: { height: -1 } }), /filters.height/);
    await assert.rejects(runExplorerTool(service, 'governance', { kind: 'proposals', filters: { orderBy: 'bad' } }), /orderBy/);
    await assert.rejects(runExplorerTool(service, 'governance', { kind: 'constructor' }), /kind must be one of/);
  });
});
