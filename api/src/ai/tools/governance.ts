import { AI_SEARCH_MAX_ROWS } from '../../constants';
import { iso, lean, parsePeriod, seriesWindow, requireHex, PERIOD_ARG, GRANULARITY_ARG } from './guards';

const KINDS = ['proposals', 'proposal', 'masternode_votes', 'vote_series', 'proposal_stats', 'budget', 'governance_info'];
const ORDER_BY = ['creation_time', 'name', 'votes', 'payment_amount'];

// paymentAmount is already DASH (the RPC value), unlike the duff columns elsewhere.
const projectProposal = (p: any) => p == null ? null : ({
  hash: p.hash,
  name: p.name,
  url: p.url,
  payment_address: p.paymentAddress,
  payment_amount_dash: p.paymentAmount,
  type: p.type,
  creation_time: iso(p.creationTime),
  start_epoch: p.startEpoch,
  end_epoch: p.endEpoch,
  absolute_yes_count: p.absoluteYesCount,
  yes_count: p.yesCount,
  no_count: p.noCount,
  abstain_count: p.abstainCount,
  enough_votes: p.enoughVotes,
  enough_funds: p.enoughFunds,
});

const projectVote = (v: any) => v == null ? null : ({
  pro_tx_hash: v.proTxHash,
  proposal_hash: v.proposalHash,
  outpoint: v.outpoint,
  time: iso(v.time),
  outcome: v.outcome,
  signal: v.signal,
});

export const governance = {
  description: 'Dash governance (DAO). kind proposals: list (filters.orderBy creation_time/name/votes/payment_amount, order); proposal: one by filters.hash with votes and payouts; masternode_votes: votes cast by filters.pro_tx_hash; vote_series: yes/no/abstain over time for filters.hash (period + granularity); proposal_stats: active proposal counts for a period; budget: superblock budget for filters.height; governance_info: current governance state.',
  properties: {
    kind: { type: 'string', enum: KINDS },
    filters: { type: 'object' },
    period: PERIOD_ARG,
    granularity: GRANULARITY_ARG,
    order: { type: 'string', enum: ['asc', 'desc'] },
  },
  required: ['kind'],
  deps: ['governanceDAO'],
  dataAccess: true,

  handler: async ({ governanceDAO }: any, args: any) => {
    const { kind, filters = {} } = args;

    switch (kind) {
      case 'proposals': {
        const orderBy = filters.orderBy ?? 'votes';
        if (!ORDER_BY.includes(orderBy)) {
          throw new Error(`filters.orderBy must be one of: ${ORDER_BY.join(', ')}`);
        }
        const order = args.order === 'asc' ? 'asc' : 'desc';
        const proposals = await governanceDAO.getProposals(undefined, orderBy, order);
        return proposals.slice(0, AI_SEARCH_MAX_ROWS).map(projectProposal);
      }
      case 'proposal': {
        const proposal = await governanceDAO.getProposalByHash(requireHex(filters.hash, 'filters.hash'));
        if (proposal == null) {
          return null;
        }
        return {
          ...projectProposal(proposal),
          votes: (proposal.votes ?? []).slice(0, AI_SEARCH_MAX_ROWS).map(projectVote),
          payouts: proposal.payouts ?? [],
        };
      }
      case 'masternode_votes': {
        const votes = await governanceDAO.getMasternodeVotes(requireHex(filters.pro_tx_hash, 'filters.pro_tx_hash'));
        return votes.slice(0, AI_SEARCH_MAX_ROWS).map(projectVote);
      }
      case 'vote_series': {
        const hash = requireHex(filters.hash, 'filters.hash');
        const [from, to, , ms] = seriesWindow(args.period, args.granularity);
        const rows = await governanceDAO.getProposalVoteSeries(hash, from, to, ms, false);
        return { rows: rows.map((r: any) => ({ timestamp: iso(r.timestamp), ...r.data })) };
      }
      case 'proposal_stats': {
        const [from, to] = parsePeriod(args.period);
        return lean(await governanceDAO.getProposalStats(from, to));
      }
      case 'budget': {
        const height = filters.height;
        if (!Number.isInteger(height) || height < 0) {
          throw new Error('budget requires filters.height (a non-negative integer superblock height)');
        }
        return { superblock_height: height, budget_dash: await governanceDAO.getBudgetInfo(height) };
      }
      case 'governance_info':
        return governanceDAO.getGovernanceInfo();
      default:
        throw new Error(`kind must be one of: ${KINDS.join(', ')}`);
    }
  },
};
