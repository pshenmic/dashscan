import { lean, iso, pageLimitOrder, SAFE_TEXT, TEXT_ERROR } from './guards';

const projectPeer = (p: any) => p == null ? null : ({
  address: p.address,
  host: p.host,
  port: p.port,
  available: p.available,
  protocol_version: p.protocolVersion,
  user_agent: p.userAgent,
  start_height: p.startHeight,
  last_seen: iso(p.lastSeen),
  ...(p.geo?.countryCode ? { country: p.geo.countryCode } : {}),
});

const projectUserAgent = (u: any) => u == null ? null : ({
  user_agent: u.userAgent,
  count: u.count,
});

const KINDS = ['peers', 'user_agents', 'countries'];

export const peers = {
  description: 'Network peers from the crawler\'s latest round (live Redis state, not the indexer). kind peers: geo-enriched peer list, filters.available (boolean), filters.country (2-letter code), filters.ip. kind user_agents: distinct user agents ranked by how many peers run them. kind countries: peer share per country as top 11 + "Other" (pie-ready, <=12 slices) with total_peers/total_countries — chart it as pie. Paginated.',
  properties: {
    kind: { type: 'string', enum: KINDS },
    filters: { type: 'object' },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
    order: { type: 'string', enum: ['asc', 'desc'] },
  },
  required: ['kind'],
  deps: ['peersDAO'],
  dataAccess: true,

  handler: async ({ peersDAO }: any, { kind, filters = {}, page, limit, order }: any) => {
    if (typeof kind !== 'string' || !KINDS.includes(kind)) {
      throw new Error(`kind must be one of: ${KINDS.join(', ')}`);
    }

    const [p, l, o] = pageLimitOrder({ page, limit, order });

    if (kind === 'countries') {
      return lean(await peersDAO.getCountryDistribution());
    }

    if (kind === 'user_agents') {
      return lean(await peersDAO.getUserAgents(p, l, o), projectUserAgent);
    }

    const { available, country, ip } = filters;
    if (available != null && typeof available !== 'boolean') {
      throw new Error('filters.available must be a boolean');
    }
    for (const [field, value] of Object.entries({ country, ip })) {
      if (value != null && (typeof value !== 'string' || !SAFE_TEXT.test(value))) {
        throw new Error(`filters.${field} ${TEXT_ERROR}`);
      }
    }

    return lean(await peersDAO.getPeers(p, l, o, available, country, undefined, ip), projectPeer);
  },
};
