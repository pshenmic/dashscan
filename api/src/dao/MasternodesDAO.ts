import {Knex} from 'knex';
import Masternode from '../models/Masternode';
import PaginatedResultSet from '../models/PaginatedResultSet';
import GeoIPService, {GeoIpInfo} from "../services/GeoIPService";
import MasternodeStats, {MasternodeStatsRow} from "../models/MasternodeStats";
import {GEOIP_LOOKUP_YIELD_EVERY} from "../constants";

export interface MasternodeKeysFilter {
  ownerAddresses?: string[];
  votingAddresses?: string[];
  collateralAddresses?: string[];
  pubKeyOperators?: string[];
}

export default class MasternodesDAO {
  private knex: Knex;
  private geoIPService: GeoIPService;

  constructor(knex: Knex, geoIPService: GeoIPService) {
    this.knex = knex;
    this.geoIPService = geoIPService;
  }

  // A country filter runs one synchronous GeoIP lookup per masternode. Yield
  // periodically so scanning the whole set cannot stall every other endpoint.
  private proTxHashesInCountry = async (
    ipRows: { pro_tx_hash: string; address: string }[],
    country: string,
  ): Promise<string[]> => {
    const matches: string[] = [];
    let sinceYield = 0;

    for (const row of ipRows) {
      if (row.address !== '[::]:0') {
        const [ip] = row.address.split(':');

        if (this.geoIPService.lookup(ip)?.countryCode === country) {
          matches.push(row.pro_tx_hash);
        }
      }

      if (++sinceYield >= GEOIP_LOOKUP_YIELD_EVERY) {
        sinceYield = 0;
        await new Promise((resolve) => setImmediate(resolve));
      }
    }

    return matches;
  };

  getMasternodes = async (
    page: number | undefined,
    limit: number | undefined,
    order: string,
    status?: string,
    type?: string,
    lastPaidBefore?: number,
    hasPenalty?: boolean,
    country?: string,
    keys: MasternodeKeysFilter = {},
  ): Promise<PaginatedResultSet<Masternode>> => {
    const effectivePage = page ?? 1;
    const effectiveLimit = limit ?? 10;
    const fromRank = (effectivePage - 1) * effectiveLimit;

    let proTxHashFilter: string[] | null = null;

    // getting ip location if specified country filter (faster than call and then filter
    if (country != null) {
      const ipRows = await this.knex('masternodes').select('pro_tx_hash', 'address');

      proTxHashFilter = await this.proTxHashesInCountry(ipRows, country);

      if (proTxHashFilter.length === 0) {
        return new PaginatedResultSet([], effectivePage, effectiveLimit, 0);
      }
    }

    const pageQuery = this.knex('masternodes')
      .select(
        'masternodes.pro_tx_hash',
        'address',
        'payee',
        'status',
        'type',
        'pos_penalty_score',
        'consecutive_payments',
        'last_paid_time',
        'last_paid_block',
        'owner_address',
        'voting_address',
        'collateral_address',
        'pub_key_operator',
        'outpoint',
        'platform_node_id',
        'platform_p2p_port',
        'platform_http_port',
        'created_at',
        'updated_at',
      )
      .select(this.knex.raw('count(*) over() as total_count'))
      .modify((builder) => {
        if (status != null) builder.where('status', status);
        if (type != null) builder.whereRaw('LOWER(type) = ?', [type.toLowerCase()]);
        if (lastPaidBefore != null) builder.where('last_paid_time', '>', lastPaidBefore);
        if (hasPenalty != null) builder.where('pos_penalty_score', hasPenalty ? '>' : '=', 0);
        if (proTxHashFilter != null) builder.whereIn('masternodes.pro_tx_hash', proTxHashFilter);

        const keyFilters = [
          ['voting_address', keys.votingAddresses],
          ['collateral_address', keys.collateralAddresses],
          ['pub_key_operator', keys.pubKeyOperators],
        ].filter((filter): filter is [string, string[]] => filter[1] != null);

        const ownerAddresses = keys.ownerAddresses;

        if (ownerAddresses != null || keyFilters.length > 0) {
          builder.where((inner) => {
            if (ownerAddresses != null) {
              inner.orWhereRaw(
                "string_to_array(REPLACE(masternodes.owner_address, ' ', ''), ',') && ?::text[]",
                [ownerAddresses],
              );
            }

            keyFilters.forEach(([column, values]) => inner.orWhereIn(column, values));
          });
        }
      })
      .orderBy('last_paid_block', order)
      .modify((builder) => {
        if (limit!=null || page!=null) builder.limit(effectiveLimit).offset(fromRank);
      });

    const rows = await this.knex
      .from(pageQuery.as('masternodes'))
      .select('masternodes.*')
      .select(this.knex.raw(
        `COALESCE((
           SELECT json_agg(json_build_object(
             'ownerAddress', owner_address,
             'amountDuffs', amount_duffs,
             'refundAddress', refund_address,
             'rewardAddress', reward_address
           ))
           FROM masternode_shares
           WHERE masternode_shares.pro_tx_hash = masternodes.pro_tx_hash
         ), '[]'::json) as shares`
      ));

    const [row] = rows;

    const resultSet = rows.map(row => {
      const masternode = Masternode.fromRow(row)

      let geoIpInfo: GeoIpInfo | undefined = undefined

      if (masternode.address != null && masternode.address !== '[::]:0') {
        const [ip] = masternode.address.split(':')

        // second lookup fast because we use cache
        geoIpInfo = this.geoIPService.lookup(ip)
      }

      return Masternode.fromObject({
        ...masternode,
        geoIpInfo
      })
    })

    return new PaginatedResultSet(
      resultSet,
      effectivePage,
      limit!=null ? effectiveLimit : Number(row?.total_count ?? rows.length),
      row?.total_count ?? 0
    );
  };

  getMasternodeStats = async (): Promise<MasternodeStats> => {
    const row = await this.knex('masternodes')
      .count('* as masternodes_total_count')
      .select(
        this.knex.raw(`count(*) filter (where type = ?) as regular_masternodes_count`, ['Regular']),
        this.knex.raw(`count(*) filter (where type = ?) as evo_masternodes_count`, ['Evo']),
        this.knex.raw(`count(*) filter (where type = ? and status = ?) as regular_enabled_masternodes`, ['Regular', 'ENABLED']),
        this.knex.raw(`count(*) filter (where type = ? and status = ?) as evo_enabled_masternodes`, ['Evo', 'ENABLED']),
      )
      .first<MasternodeStatsRow>()

    return MasternodeStats.fromRow(row)
  }
}