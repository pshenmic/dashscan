export const NETWORK: "testnet" | "mainnet" = process.env.NETWORK as "testnet" | "mainnet";
// 30 minutes
export const UTXO_INFO_LIFE_TIME = 1000 * 60 * 30;
// 5 minutes
export const PROTX_OUTPOINT_MAP_LIFE_TIME = 1000 * 60 * 5;

export const CONCENTRATION_DECIMALS = 12;

export const SUPERBLOCK_INTERVALS = {
  mainnet: 16616,
  testnet: 24,
  devnet: 24,
  regtest: 20
}

export const GEOIP_DB_PATH = process.env.GEOIP_DB_PATH ?? 'geoip/dbip-city-ipv4.mmdb'

// --- AI assistant (documentation only) ---
export const DOCS_INDEX_PATH = process.env.DOCS_INDEX_PATH ?? 'docs-index/index.json'
export const DOCS_WEB_URL = 'https://docs.dash.org/en'
// Any OpenAI-compatible API, both key and endpoint come from env
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY
export const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL
export const AI_SEARCH_MODEL = process.env.AI_SEARCH_MODEL ?? 'qwen3.7-plus'
export const AI_SEARCH_MAX_ROUNDS = 12
export const AI_SEARCH_FORCE_ANSWER_ROUND = 10
export const AI_SEARCH_MAX_TOKENS = 4096
export const AI_SEARCH_MAX_ROWS = 100
export const AI_SEARCH_SQL_TIMEOUT_MS = 2000
// EXPLAIN pre-check caps: an indexed lookup costs ~100-1000, a rollup
// aggregate over a month ~1-5k, a full scan of a huge table ~1e6+.
export const AI_SEARCH_MAX_PLAN_COST = 75000
export const AI_SEARCH_MAX_PLAN_ROWS = 1000000
// Tools reuse the controllers' Redis cache so repeated questions don't re-run
// heavy DAO queries. Short enough to keep current-state answers fresh.
export const AI_SEARCH_CACHE_LIFE_TIME = 60000

// GeoIP lookups are synchronous mmdb reads. The masternode country filter runs
// one per masternode, so hand the event loop back every this many lookups.
export const GEOIP_LOOKUP_YIELD_EVERY = 500

// 3d
export const ADDRESSES_ACTIVITY_LOW_PRECISION_AFTER = 259200000
// 8d
export const ADDRESSES_ACTIVITY_WEEKLY_AFTER = 691200000

export const ADDRESSES_ACTIVITY_WEEKLY_MIN_TX_COUNT = 10
export const ADDRESSES_ACTIVITY_DAILY_MIN_TX_COUNT = 2

export const SCRIPT_TYPE_MULTISIG = 'multisig'
export const PUBKEY_PUSH_OPCODES = [33, 65]

export const REDIS_VOTES_KEY_PART = 'dao:votes:'

export const REDIS_AVAILABLE_KEY = 'peers:available';
export const REDIS_UNAVAILABLE_KEY = 'peers:unavailable';

// Dash reuses Bitcoin's extended-key version bytes: xprv/xpub on mainnet,
// tprv/tpub on testnet. Checking them rejects a key from the wrong network,
// which would otherwise derive addresses that can never match this index.
export const XPUB_VERSIONS = {
  mainnet: { private: 0x0488ade4, public: 0x0488b21e },
  testnet: { private: 0x04358394, public: 0x043587cf },
};

// BIP44 fixes this level to two values: 0 external (receive), 1 internal
// (change). Named branches, not chains, because `chain` means the blockchain
// everywhere else here.
export const XPUB_BRANCHES = [0, 1];
export const XPUB_DEFAULT_GAP_LIMIT = 20;
// Safety valve, not DoS protection: an unused key stops after gap_limit
// derivations regardless, so this only ever binds on real wallets. Reaching it
// truncates the scan, which the response reports as complete: false.
export const XPUB_MAX_ADDRESSES_PER_BRANCH = 5000;
// Ceiling on addresses derived per round trip, once the scan has found enough
// wallet to be worth batching. Independent of gap_limit, which would otherwise
// make a 5000-address wallet take 250 sequential queries at gap 20.
export const XPUB_DERIVATION_BATCH_SIZE = 100;
// Derivation is synchronous secp256k1; yield to the event loop every this many
// addresses so a cold scan of a large wallet cannot stall every other endpoint.
export const XPUB_DERIVATION_YIELD_EVERY = 25;
// 1h
export const XPUB_CACHE_LIFE_TIME = 1000 * 60 * 60;
// Bump whenever a change makes entries unreadable by the instances already
// running, so a rolling deploy rescans instead of misreading them.
export const XPUB_CACHE_VERSION = 2;

// 1h
export const MARKET_CACHE_LIFE_TIME = 1000 * 60 * 60;
// 24h.
export const MARKET_STALE_LIFE_TIME = 1000 * 60 * 60 * 24;

export const MARKET_REQUEST_TIMEOUT = 4000;
// 1m. How long a failed upstream is remembered. Without it every request pays
// the full timeout again for as long as the upstream stays down.
export const MARKET_FAILURE_LIFE_TIME = 1000 * 60;

export const HEX64_RE = /^[0-9a-fA-F]{64}$/;
export const INTEGER_RE = /^\d+$/;
// Dash P2PKH: mainnet X, testnet y — P2SH: mainnet 7, testnet 8
export const ADDRESS_RE = {
  mainnet: /^[X7][1-9A-HJ-NP-Za-km-z]{25,33}$/,
  testnet: /^[y8][1-9A-HJ-NP-Za-km-z]{25,33}$/
}