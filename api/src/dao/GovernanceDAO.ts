import {Knex} from 'knex';
import Redis from 'ioredis';
import {DashCoreRPC, GovernanceInfoRPC, GovernanceObjectSignal} from "../dashcoreRPC";
import {GovernanceObject} from "../models/GovernanceObject";
import {ProposalVote} from "../models/ProposalVote";
import SeriesData from "../models/SeriesData";
import ProposalStats from "../models/ProposalStats";
import MasternodesDAO from "./MasternodesDAO";
import {Cache} from "../cache";
import {PROTX_OUTPOINT_MAP_LIFE_TIME, REDIS_VOTES_KEY_PART} from "../constants";

export default class GovernanceDAO {
  knex: Knex;
  redis: Redis;
  dashCoreRPC: DashCoreRPC;
  masternodesDAO: MasternodesDAO;
  cache: Cache;

  constructor(knex: Knex, redis: Redis, dashCoreRPC: DashCoreRPC, masternodesDAO: MasternodesDAO, cache: Cache) {
    this.knex = knex
    this.redis = redis
    this.dashCoreRPC = dashCoreRPC
    this.masternodesDAO = masternodesDAO
    this.cache = cache
  }

  // Builds (and caches) both outpoint maps from a single protx list:
  //   hashMap:   outpoint → proTxHash
  //   weightMap: outpoint → governance vote weight (Evo/HPMN = 4, Regular = 1)
  // Evo masternodes carry 4 votes, so the weighted sum matches the node's
  // gobject tally; raw vote records would undercount.
  private getProtxOutpoint = async (): Promise<{ hashMap: Record<string, string>; weightMap: Record<string, number> }> => {
    const cached = await this.cache.get<{ hashMap: Record<string, string>; weightMap: Record<string, number> }>('protxOutpoint')

    if (cached != null) {
      return cached
    }

    const list = await this.dashCoreRPC.getProTxList()

    if (list.length === 0) {
      throw new Error('protx list returned empty; not caching outpoint map')
    }

    const hashMap: Record<string, string> = {}
    const weightMap: Record<string, number> = {}

    list.forEach(entry => {
      const outpoint = `${entry.collateralHash}-${entry.collateralIndex}`
      hashMap[outpoint] = entry.proTxHash
      weightMap[outpoint] = entry.type === 'Evo' ? 4 : 1
    })

    const result = { hashMap, weightMap }

    await this.cache.set('protxOutpoint', result, PROTX_OUTPOINT_MAP_LIFE_TIME)

    return result
  }

  private getProtxOutpointMap = async (): Promise<Record<string, string>> => {
    return (await this.getProtxOutpoint()).hashMap
  }

  getProposals = async (
    proposalType?: GovernanceObjectSignal,
    orderBy?: string,
    order: string = 'asc',
  ): Promise<GovernanceObject[]> => {
    const [response, masternodeStats, governanceInfo] = await Promise.all([
      this.dashCoreRPC.getGovernanceObjects(proposalType, 'proposals'),
      this.masternodesDAO.getMasternodeStats(),
      this.dashCoreRPC.getGovernanceInfo(),
    ])

    const totalBudget = await this.dashCoreRPC.getSuperblockBudget(governanceInfo.nextsuperblock)

    const requiredProposalVotes = masternodeStats.requiredProposalVotes ?? 0

    const keys = Object.keys(response)

    const proposals = keys.map(key => {
      const proposal = GovernanceObject.fromObject({...response[key]})

      proposal.enoughVotes = (proposal.absoluteYesCount ?? 0) >= requiredProposalVotes
      proposal.enoughFunds = false

      return proposal
    });

    [...proposals]
      .sort((a, b) => (b.absoluteYesCount ?? 0) - (a.absoluteYesCount ?? 0))
      .reduce((running, proposal) => {
        const amount = proposal.paymentAmount ?? 0

        if (running + amount > totalBudget) {
          return running
        }

        proposal.enoughFunds = true

        return running + amount
      }, 0)

    if (orderBy == null) {
      return proposals
    }

    const direction = order === 'desc' ? -1 : 1

    const compareNumbers = (a: number, b: number): number => (a - b) * direction
    const compareStrings = (a: string, b: string): number => a.localeCompare(b) * direction

    return proposals.sort((a, b) => {
      switch (orderBy) {
        case 'creation_time':
          return compareNumbers(a.creationTime?.getTime() ?? 0, b.creationTime?.getTime() ?? 0)
        case 'name':
          return compareStrings(a.name ?? '', b.name ?? '')
        case 'votes':
          return compareNumbers(
            (a.yesCount ?? 0) - (a.noCount ?? 0),
            (b.yesCount ?? 0) - (b.noCount ?? 0),
          )
        case 'payment_amount':
          return compareNumbers(a.paymentAmount ?? 0, b.paymentAmount ?? 0)
        default:
          return 0
      }
    })
  }

  getMasternodeVotes = async (proTxHash: string): Promise<ProposalVote[]> => {
    const [outpointMap, objects] = await Promise.all([
      this.getProtxOutpointMap(),
      this.dashCoreRPC.getGovernanceObjects('all', 'proposals'),
    ])

    const targetOutpoint = Object.entries(outpointMap).find(([, hash]) => hash === proTxHash)?.[0]

    if (targetOutpoint == null) {
      return []
    }

    const proposalHashes = Object.values(objects).map(o => o.Hash)

    const perProposal = await Promise.all(
      proposalHashes.map(async proposalHash => {
        const rawVotes = await this.dashCoreRPC.getGovernanceObjectVotes(proposalHash)

        return Object.values(rawVotes)
          .map(value => ProposalVote.fromRaw(value))
          .filter((vote): vote is ProposalVote => vote != null)
          .filter(vote => vote.outpoint === targetOutpoint)
          .map(vote => {
            vote.proTxHash = proTxHash
            vote.proposalHash = proposalHash
            return vote
          })
      }),
    )

    return perProposal.flat()
  }

  getProposalByHash = async (hash: string): Promise<GovernanceObject | null> => {
    const [raw, masternodeStats, rawVotes, outpointMap] = await Promise.all([
      this.dashCoreRPC.getGovernanceObject(hash),
      this.masternodesDAO.getMasternodeStats(),
      this.dashCoreRPC.getGovernanceObjectVotes(hash),
      this.getProtxOutpointMap(),
    ])

    if (raw == null) {
      return null
    }

    const proposal = GovernanceObject.fromObject(raw)

    if (proposal.absoluteYesCount == null && proposal.fundingResult != null) {
      proposal.absoluteYesCount = proposal.fundingResult.absoluteYesCount
      proposal.yesCount = proposal.fundingResult.yesCount
      proposal.noCount = proposal.fundingResult.noCount
      proposal.abstainCount = proposal.fundingResult.abstainCount
    }

    const requiredProposalVotes = masternodeStats.requiredProposalVotes ?? 0

    proposal.enoughVotes = (proposal.absoluteYesCount ?? 0) >= requiredProposalVotes

    proposal.votes = Object.values(rawVotes)
      .map(value => ProposalVote.fromRaw(value))
      .filter((vote): vote is ProposalVote => vote != null)
      .map(vote => {
        vote.proTxHash = outpointMap[vote.outpoint] ?? null
        return vote
      })

    const {paymentAddress, paymentAmount, creationTime} = proposal

    const paymentQuery = this.knex('address_payouts as p')
      .join('transactions as t', 't.id', 'p.tx_id')
      .join('blocks as b', 'b.height', 'p.block_height')
      .where('p.address_id', this.knex('addresses').select('id').where('address', paymentAddress))
      .where('p.amount', Math.round(paymentAmount * 100000000))
      .where('b.superblock', true)
      .where('b.timestamp', '>=', creationTime)
      .distinctOn('p.block_height')
      .orderBy('p.block_height', 'asc')
      .select('p.block_height as height', 'b.timestamp', 'p.amount as value', 't.hash as txid')

    proposal.payouts = paymentAddress != null && paymentAmount != null && creationTime != null
      ? (await paymentQuery).map(({height, timestamp, value, txid}) => ({
        height,
        timestamp,
        amount: Number(value) / 100000000,
        txid,
      }))
      : []

    return proposal
  }

  getProposalVoteSeries = async (
    proposalHash: string,
    start: Date,
    end: Date,
    intervalInMs: number,
    runningTotal: boolean,
  ): Promise<SeriesData[]> => {
    const startMs = start.getTime();
    const endMs = end.getTime();
    const stepMs = intervalInMs;

    // Fixed-step buckets [from, to]; mirrors the previous
    // generate_series(start + step, end, step) with date_from = previous date_to.
    const buckets: { from: number; yes: number; no: number; abstain: number }[] = [];

    if (stepMs > 0) {
      for (let to = startMs + stepMs; to <= endMs; to += stepMs) {
        buckets.push({from: to - stepMs, yes: 0, no: 0, abstain: 0});
      }
    }

    const [rawVotes, { weightMap }] = await Promise.all([
      this.redis.hvals(`${REDIS_VOTES_KEY_PART}${proposalHash}`),
      this.getProtxOutpoint(),
    ]);

    // Votes cast before the window seed the running total so a windowed
    // runningTotal series ends at the all-time tally (matching the proposal's
    // vote counts) instead of only summing votes inside the window.
    let yesBase = 0;
    let noBase = 0;
    let abstainBase = 0;

    for (const raw of rawVotes) {
      const vote = ProposalVote.fromRaw(raw);

      // Only funding-signal votes feed the series, matching the old `signal LIKE 'funding%'`.
      if (vote == null || !vote.signal.startsWith('funding')) {
        continue;
      }

      // Bucket by vote_time > date_from AND <= date_to.
      const index = Math.ceil((vote.time.getTime() - startMs) / stepMs) - 1;

      // After the window — ignore entirely.
      if (index >= buckets.length) {
        continue;
      }

      const weight = weightMap[vote.outpoint] ?? 1;

      // Before the window — feeds the running-total baseline only.
      if (index < 0) {
        if (vote.outcome === 'yes') yesBase += weight;
        else if (vote.outcome === 'no') noBase += weight;
        else if (vote.outcome === 'abstain') abstainBase += weight;
        continue;
      }

      const bucket = buckets[index];

      if (vote.outcome === 'yes') bucket.yes += weight;
      else if (vote.outcome === 'no') bucket.no += weight;
      else if (vote.outcome === 'abstain') bucket.abstain += weight;
    }

    let yesTotal = yesBase;
    let noTotal = noBase;
    let abstainTotal = abstainBase;

    return buckets.map(bucket => {
      if (runningTotal) {
        yesTotal += bucket.yes;
        noTotal += bucket.no;
        abstainTotal += bucket.abstain;

        return new SeriesData(new Date(bucket.from), {yes: yesTotal, no: noTotal, abstain: abstainTotal});
      }

      return new SeriesData(new Date(bucket.from), {yes: bucket.yes, no: bucket.no, abstain: bucket.abstain});
    });
  }

  getProposalStats = async (start: Date, end: Date): Promise<ProposalStats> => {
    const response = await this.dashCoreRPC.getGovernanceObjects('all', 'proposals')
    const proposals = Object.values(response).map(obj => GovernanceObject.fromObject(obj))

    const activeAt = (time: number): number => proposals.filter(p =>
      (p.creationTime?.getTime() ?? Infinity) <= time * 1000 &&
      (p.startEpoch ?? Infinity) <= time &&
      time < (p.endEpoch ?? 0)
    ).length

    return new ProposalStats(activeAt(Math.floor(end.getTime() / 1000)), activeAt(Math.floor(start.getTime() / 1000)))
  }

  getBudgetInfo = async (superblockHeight: number): Promise<number> => {
    return this.dashCoreRPC.getSuperblockBudget(superblockHeight)
  }

  getGovernanceInfo = async (): Promise<GovernanceInfoRPC> => {
    return this.dashCoreRPC.getGovernanceInfo()
  }
}