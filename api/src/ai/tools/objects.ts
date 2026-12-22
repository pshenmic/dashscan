import { ADDRESS_RE, HEX64_RE, NETWORK } from '../../constants';
import { TransactionType } from '../../enums/TransactionType';
import { duffsToDash } from '../../utils';
import { SAFE_TEXT, TEXT_ERROR, iso, lean, pageLimitOrder, parsePeriod } from './guards';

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

const projectUtxo = (u: any) => u == null ? null : ({
  prev_tx_hash: u.prevTxHash,
  vout_index: u.vOutIndex,
  amount: u.amount,
  amount_dash: u.amount != null ? duffsToDash(u.amount) : null,
  block_height: u.blockHeight,
  confirmations: u.confirmations,
  timestamp: iso(u.timestamp),
});

const projectPayout = (p: any) => p == null ? null : ({
  txid: p.txid,
  amount: p.amount,
  amount_dash: p.amount != null ? duffsToDash(p.amount) : null,
  timestamp: iso(p.timestamp),
});

const TX_TYPE_NAMES = Object.keys(TransactionType).filter(key => isNaN(Number(key)));

// Match the explorer's display names to the filter names accepted by list_objects.
const TX_TYPE_LABELS: Record<keyof typeof TransactionType, string> = {
  CLASSIC: 'Normal',
  PROVIDER_REGISTRATION: 'ProRegTx',
  PROVIDER_UPDATE_SERVICE: 'ProUpServTx',
  PROVIDER_UPDATE_REGISTRAR: 'ProUpRegTx',
  PROVIDER_UPDATE_REVOCATION: 'ProUpRevTx',
  COINBASE: 'Coinbase',
  QUORUM_COMMITMENT: 'Quorum Commitment',
  MASTERNODE_HARD_FORK_SIGNAL: 'MNHF Signal',
  ASSET_LOCK: 'Asset Lock',
  ASSET_UNLOCK: 'Asset Unlock',
  PROVIDER_DISSOLVE: 'ProDisTx',
  PROVIDER_UPDATE_SHARE: 'ProUpShareTx',
  PROVIDER_UPDATE_SHARED_REGISTRAR: 'ProUpSharedRegTx',
};
const TX_TYPE_FILTERS = Object.entries(TX_TYPE_LABELS)
  .map(([name, label]) => `${label} → ${name} (${TransactionType[name as keyof typeof TransactionType]})`)
  .join('\n');

const parseTxType = (type: any): TransactionType => {
  if (typeof type !== 'string' || !Object.hasOwn(TransactionType, type)) {
    throw new Error(`filters.type must be one of: ${TX_TYPE_NAMES.join(', ')}`);
  }

  return TransactionType[type as keyof typeof TransactionType];
};

const requireAddress = (filters: any): string => {
  if (typeof filters.address !== 'string' || !ADDRESS_RE[NETWORK].test(filters.address)) {
    throw new Error(`this kind requires filters.address: a valid ${NETWORK} address`);
  }

  return filters.address;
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
  block_transactions: ({ transactionsDAO }, { block_height: blockHeight }, p) => {
    if (!Number.isInteger(blockHeight) || blockHeight < 0) {
      throw new Error('block_transactions requires filters.block_height (a non-negative integer)');
    }
    return transactionsDAO.getTransactionsByBlockHeight(blockHeight, ...p);
  },
  address_transactions: ({ transactionsDAO }, filters, p) => transactionsDAO.getAddressTransactions(requireAddress(filters), ...p),
  masternode_transactions: ({ transactionsDAO }, { pro_tx_hash: proTxHash }, p) => {
    if (typeof proTxHash !== 'string' || !HEX64_RE.test(proTxHash)) {
      throw new Error('masternode_transactions requires filters.pro_tx_hash (a 64-char hex hash)');
    }
    return transactionsDAO.getMasternodeTransactions(proTxHash.toLowerCase(), ...p);
  },
  address_utxo: ({ addressesDAO }, filters, p) => addressesDAO.getAddressUtxo(requireAddress(filters), ...p),
  address_payouts: ({ addressesDAO }, filters, p) => addressesDAO.getAddressPayouts(requireAddress(filters), ...p),
};

const LIST_PROJECT: Record<string, (row: any) => any> = {
  blocks: projectBlock,
  transactions: projectTx,
  addresses: projectAddress,
  rich_list: projectBalance,
  active_addresses: projectAddress,
  masternodes: projectMasternode,
  mempool: projectTx,
  block_transactions: projectTx,
  address_transactions: projectTx,
  masternode_transactions: projectTx,
  address_utxo: projectUtxo,
  address_payouts: projectPayout,
};

export const listObjects = {
  description: 'Paginated list of explorer objects. kinds: blocks (filters.superblock), transactions (filters.type/coinjoin/multisig/block_height), addresses, rich_list (top balances), active_addresses (filters.period, most active first), masternodes (filters.status/type), mempool, block_transactions (filters.block_height required), address_transactions (filters.address required), masternode_transactions (filters.pro_tx_hash required), address_utxo (filters.address required), address_payouts (filters.address required). Returns total_count and lean rows with ready *_dash values.',
  properties: {
    kind: { type: 'string', enum: Object.keys(LIST_KINDS) },
    filters: {
      type: 'object',
      description: `For transactions, match the full abbreviated name (especially the final qualifier). Use the enum name after the arrow as filters.type.\n${TX_TYPE_FILTERS}`,
    },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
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
