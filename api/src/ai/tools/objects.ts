import { AI_SEARCH_MAX_ROWS, ADDRESS_RE, HEX64_RE, NETWORK } from '../../constants';
import { TransactionType } from '../../enums/TransactionType';
import { duffsToDash } from '../../utils';

// Model-supplied keys and filters must not include LIKE wildcards, quotes or
// spaces. Underscore is allowed: these filters are exact matches, never LIKE.
const SAFE_TEXT = /^[A-Za-z0-9._-]{0,100}$/;
const TEXT_ERROR = 'must be at most 100 chars of letters, digits, dot, dash or underscore';

const iso = (d: any) => d instanceof Date ? d.toISOString() : (d ?? null);

const projectBlock = (b: any) => b == null ? null : ({
  height: b.height,
  hash: b.hash,
  timestamp: iso(b.timestamp),
  tx_count: b.txCount,
  size: b.size,
  difficulty: b.difficulty,
  superblock: b.superblock,
  confirmations: b.confirmations,
  fees: b.fees,
  fees_dash: b.fees != null ? duffsToDash(b.fees) : null,
  credit_pool_balance: b.creditPoolBalance,
  credit_pool_balance_dash: b.creditPoolBalance != null ? duffsToDash(b.creditPoolBalance) : null,
});

// Inputs, outputs and extra payloads stay out of list rows: they are huge and
// not needed for comparisons. A single lookup keeps the same lean shape.
const projectTx = (t: any) => t == null ? null : ({
  hash: t.hash,
  type: t.type,
  block_height: t.blockHeight,
  block_hash: t.blockHash,
  timestamp: iso(t.timestamp),
  confirmations: t.confirmations,
  amount: t.amount,
  amount_dash: t.amount != null ? duffsToDash(t.amount) : null,
  coinjoin: t.coinjoin,
  multisig: t.multisig,
  size: t.size,
  chain_locked: t.chainLocked,
});

const projectAddress = (a: any) => a == null ? null : ({
  address: a.address,
  tx_count: a.txCount,
  first_seen_block: a.firstSeenBlock,
  last_seen_block: a.lastSeenBlock,
  ...(a.received != null ? { received: a.received, received_dash: duffsToDash(a.received) } : {}),
  ...(a.sent != null ? { sent: a.sent, sent_dash: duffsToDash(a.sent) } : {}),
  ...(a.balance != null ? { balance: a.balance, balance_dash: duffsToDash(a.balance) } : {}),
});

// Indexed balances are raw duffs; the model must read DASH, not convert.
const projectBalance = (r: any) => r == null ? null : ({
  address: r.address,
  balance: r.balance,
  balance_dash: duffsToDash(r.balance),
});

const projectMasternode = (m: any) => m == null ? null : ({
  pro_tx_hash: m.proTxHash,
  payee: m.payee,
  status: m.status,
  type: m.type,
  pos_penalty_score: m.posPenaltyScore,
  consecutive_payments: m.consecutivePayments,
  last_paid_block: m.lastPaidBlock,
  last_paid_time: iso(m.lastPaidTime),
  owner_address: m.ownerAddress,
  voting_address: m.votingAddress,
  collateral_address: m.collateralAddress,
  platform_node_id: m.platformNodeId,
  ...(m.geoIpInfo?.countryCode ? { country: m.geoIpInfo.countryCode } : {}),
});

const lean = (result: any, project?: (row: any) => any) => {
  const map = (row: any) => project && row != null ? project(row) : row;

  if (result?.resultSet) {
    // The DAOs report -1 for an empty page; 0 reads honestly to the model.
    return { total_count: Math.max(0, result.pagination.total), rows: result.resultSet.map(map) };
  }

  if (Array.isArray(result)) {
    return result.map(map);
  }

  return map(result);
};

// Bound the offset scan. Deep pages must narrow filters instead.
const MAX_OFFSET = 1000;

const pageLimitOrder = ({ page = 1, limit = 20, order = 'desc' }: any): [number, number, string] => {
  const cappedLimit = Math.min(Math.max(Number(limit) || 20, 1), AI_SEARCH_MAX_ROWS);

  return [
    Math.min(Math.max(Number(page) || 1, 1), Math.max(1, Math.floor(MAX_OFFSET / cappedLimit))),
    cappedLimit,
    order === 'asc' ? 'asc' : 'desc',
  ];
};

const TX_TYPE_NAMES = Object.keys(TransactionType).filter(key => isNaN(Number(key)));

const parseTxType = (type: any): TransactionType => {
  if (typeof type !== 'string' || !Object.hasOwn(TransactionType, type)) {
    throw new Error(`filters.type must be one of: ${TX_TYPE_NAMES.join(', ')}`);
  }

  return TransactionType[type as keyof typeof TransactionType];
};

const parsePeriod = ({ start, end }: any = {}) => {
  const from = new Date(start ?? Date.now() - 30 * 86400000);
  const to = new Date(end ?? Date.now());

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    throw new Error('period.start/period.end must be ISO timestamps, e.g. 2026-11-18T00:00:00Z');
  }

  if (from >= to) {
    throw new Error('period.start must be before period.end');
  }

  return [from, to];
};

const LIST_KINDS: Record<string, (deps: any, filters: any, pagination: [number, number, string]) => Promise<any>> = {
  blocks: ({ blocksDAO }, { superblock }, p) => blocksDAO.getBlocks(...p, superblock),
  transactions: ({ transactionsDAO }, { type, coinjoin, multisig, block_height: blockHeight }, p) => transactionsDAO.getTransactions(
    ...p, type != null ? parseTxType(type) : undefined, coinjoin, multisig, blockHeight
  ),
  addresses: ({ addressesDAO }, filters, p) => addressesDAO.getAddresses(...p),
  rich_list: ({ addressesDAO }, filters, p) => addressesDAO.getBalancesInfo(...p),
  active_addresses: ({ addressesDAO }, { period }, p) => {
    const [from, to] = parsePeriod(period);
    return addressesDAO.getAddressesActivity(from, to, ...p);
  },
  masternodes: ({ masternodesDAO }, { status, type }, p) => masternodesDAO.getMasternodes(...p, status, type),
  mempool: ({ transactionsDAO }, filters, p) => transactionsDAO.getPendingTransactions(...p),
};

const LIST_PROJECT: Record<string, (row: any) => any> = {
  blocks: projectBlock,
  transactions: projectTx,
  addresses: projectAddress,
  rich_list: projectBalance,
  active_addresses: projectAddress,
  masternodes: projectMasternode,
  mempool: projectTx,
};

export const listObjects = {
  description: 'Paginated list of explorer objects. kinds: blocks (filters.superblock), transactions (filters.type/coinjoin/multisig/block_height), addresses, rich_list (top balances), active_addresses (filters.period, most active first), masternodes (filters.status/type), mempool. Returns total_count and lean rows with ready *_dash values.',
  properties: {
    kind: { type: 'string', enum: Object.keys(LIST_KINDS) },
    filters: { type: 'object' },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: AI_SEARCH_MAX_ROWS },
    order: { type: 'string', enum: ['asc', 'desc'] },
  },
  required: ['kind'],
  deps: ['blocksDAO', 'transactionsDAO', 'addressesDAO', 'masternodesDAO'],
  dataAccess: true,

  handler: async (deps: any, { kind, filters = {}, page, limit, order }: any) => {
    if (typeof kind !== 'string' || !Object.hasOwn(LIST_KINDS, kind)) {
      throw new Error(`kind must be one of: ${Object.keys(LIST_KINDS).join(', ')}`);
    }

    for (const [field, value] of Object.entries(filters)) {
      if (typeof value === 'string' && !SAFE_TEXT.test(value)) {
        throw new Error(`filters.${field} ${TEXT_ERROR}`);
      }
    }

    for (const field of ['coinjoin', 'multisig', 'superblock']) {
      if (filters[field] != null && typeof filters[field] !== 'boolean') {
        throw new Error(`filters.${field} must be a boolean`);
      }
    }

    if (filters.block_height != null && (!Number.isInteger(filters.block_height) || filters.block_height < 0)) {
      throw new Error('filters.block_height must be a non-negative integer');
    }

    const result = await LIST_KINDS[kind](deps, filters, pageLimitOrder({ page, limit, order }));

    return lean(result, LIST_PROJECT[kind]);
  },
};

const LOOKUP_KINDS: Record<string, (deps: any, key: string) => Promise<any>> = {
  block: async ({ blocksDAO, searchDAO }, key) => {
    const block = /^\d+$/.test(key)
      ? (await searchDAO.search(key)).block
      : await blocksDAO.getBlockByHash(key.toLowerCase());

    return lean(block, projectBlock);
  },
  transaction: async ({ transactionsDAO }, key) => lean(await transactionsDAO.getTransactionByHash(key.toLowerCase()), projectTx),
  address: async ({ addressesDAO }, key) => lean(await addressesDAO.getAddress(key), projectAddress),
  masternode: async ({ searchDAO }, key) => lean((await searchDAO.search(key.toLowerCase())).masternode, projectMasternode),
};

export const lookupObject = {
  description: 'One object by key: block (height or 64-char hex hash), transaction (hash), address (Dash address of the indexed network), masternode (proTxHash). Returns null when not found.',
  properties: {
    kind: { type: 'string', enum: Object.keys(LOOKUP_KINDS) },
    key: { type: 'string' },
  },
  required: ['kind', 'key'],
  deps: ['blocksDAO', 'transactionsDAO', 'addressesDAO', 'searchDAO'],
  dataAccess: true,

  handler: async (deps: any, { kind, key }: any) => {
    if (typeof key !== 'string' || key === '' || !SAFE_TEXT.test(key)) {
      throw new Error(`key ${TEXT_ERROR}`);
    }

    if (typeof kind !== 'string' || !Object.hasOwn(LOOKUP_KINDS, kind)) {
      throw new Error(`kind must be one of: ${Object.keys(LOOKUP_KINDS).join(', ')}`);
    }

    if (kind === 'block' && !/^\d+$/.test(key) && !HEX64_RE.test(key)) {
      throw new Error('block key must be a height (integer) or a 64-char hex hash');
    }
    if ((kind === 'transaction' || kind === 'masternode') && !HEX64_RE.test(key)) {
      throw new Error('key must be a 64-char hex hash');
    }
    if (kind === 'address' && !ADDRESS_RE[NETWORK].test(key)) {
      throw new Error(`key must be a valid ${NETWORK} address`);
    }

    return LOOKUP_KINDS[kind](deps, key);
  },
};
