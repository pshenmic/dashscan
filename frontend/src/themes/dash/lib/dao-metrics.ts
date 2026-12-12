import type {
  ApiBlock,
  ApiChainStats,
  ApiGovernanceBudget,
  ApiGovernanceObject,
} from "@/lib/api/types";
import { DUFFS_PER_DASH } from "@/lib/format";

export function forecastFunding(
  proposals: ApiGovernanceObject[],
  budget: ApiGovernanceBudget | undefined,
  nextTime: number,
) {
  if (
    !budget ||
    budget.requiredVotes == null ||
    budget.enoughVotesAndFundsCount == null ||
    budget.enoughVotesAndFundsTotal == null ||
    !Number.isFinite(nextTime)
  )
    return;
  const threshold = budget.requiredVotes;
  const candidates = proposals
    .filter(
      (proposal) =>
        proposal.objectType === "Proposal" &&
        proposal.startEpoch != null &&
        proposal.startEpoch * 1000 <= nextTime &&
        proposal.endEpoch != null &&
        proposal.endEpoch * 1000 > nextTime &&
        proposal.absoluteYesCount != null &&
        proposal.absoluteYesCount >= threshold,
    )
    .sort(
      (first, second) =>
        Number(second.absoluteYesCount) - Number(first.absoluteYesCount),
    );
  if (candidates.length !== budget.enoughVotesCount) return;

  const limit = Math.round(budget.totalBudget * DUFFS_PER_DASH);
  let allocated = 0;
  const funding = new Map<string, boolean>();
  let funded = 0;
  for (const [index, proposal] of candidates.entries()) {
    if (
      !proposal.hash ||
      proposal.paymentAmount == null ||
      proposal.paymentAmount < 0
    )
      return;
    const amount = Math.round(proposal.paymentAmount * DUFFS_PER_DASH);
    const fits = allocated + amount <= limit;
    if (fits) {
      allocated += amount;
      funded++;
    } else {
      if (
        candidates[index - 1]?.absoluteYesCount === proposal.absoluteYesCount ||
        candidates[index + 1]?.absoluteYesCount === proposal.absoluteYesCount
      )
        return;
    }
    funding.set(proposal.hash, fits);
  }
  if (
    allocated ===
      Math.round(budget.enoughVotesAndFundsTotal * DUFFS_PER_DASH) &&
    funded === budget.enoughVotesAndFundsCount
  )
    return funding;
}

export function nextPayoutTime(latest?: ApiBlock, previous?: ApiBlock) {
  const last = Date.parse(latest?.timestamp ?? "");
  const prior = Date.parse(previous?.timestamp ?? "");
  return last > prior ? last + (last - prior) : Number.NaN;
}

export function projectedFunding(
  proposal: ApiGovernanceObject,
  nextTime: number,
  budget: ApiGovernanceBudget | undefined,
  ranking: ApiGovernanceObject[] | undefined,
) {
  if (
    !Number.isFinite(nextTime) ||
    proposal.startEpoch == null ||
    proposal.endEpoch == null
  )
    return null;
  if (
    nextTime < proposal.startEpoch * 1000 ||
    nextTime >= proposal.endEpoch * 1000
  )
    return false;
  if (
    budget?.requiredVotes != null &&
    proposal.absoluteYesCount != null &&
    proposal.absoluteYesCount < budget.requiredVotes
  )
    return false;
  if (!ranking || !proposal.hash) return null;
  return forecastFunding(ranking, budget, nextTime)?.get(proposal.hash) ?? null;
}

export function activeProposals(
  proposals: ApiGovernanceObject[] | undefined,
  now: number,
) {
  return (proposals ?? [])
    .filter(
      (proposal) =>
        proposal.objectType === "Proposal" &&
        proposal.hash &&
        proposal.startEpoch != null &&
        proposal.endEpoch != null &&
        proposal.startEpoch * 1000 <= now &&
        proposal.endEpoch * 1000 > now,
    )
    .sort((first, second) => {
      const firstVotes = first.absoluteYesCount;
      const secondVotes = second.absoluteYesCount;
      if (firstVotes == null) return secondVotes == null ? 0 : 1;
      if (secondVotes == null) return -1;
      return secondVotes - firstVotes;
    });
}

export function budgetAllocation(budget: ApiGovernanceBudget | undefined) {
  const total = budget?.totalBudget;
  const allocated = budget?.enoughVotesAndFundsTotal;
  if (
    total == null ||
    allocated == null ||
    !Number.isFinite(total) ||
    !Number.isFinite(allocated) ||
    total < 0 ||
    allocated < 0 ||
    allocated > total
  )
    return null;
  return {
    allocated,
    remaining: total - allocated,
    percent: total > 0 ? (allocated / total) * 100 : null,
  };
}

export function daoTiming(
  chain: ApiChainStats | undefined,
  latest: ApiBlock | undefined,
  deadline: string | null | undefined,
  now: number,
) {
  const deadlineTime = deadline ? Date.parse(deadline) : Number.NaN;
  const votingDeadline = Number.isFinite(deadlineTime) ? deadlineTime : null;
  const result = {
    votingDeadline,
    votingProgress: null as number | null,
    nextAt: null as number | null,
    blockProgress: null as number | null,
  };
  const previousHeight = chain?.latestSuperblockHeight;
  const nextHeight = chain?.nextSuperblockHeight;
  const blockTime = chain?.blockTime;
  if (
    !latest ||
    previousHeight == null ||
    nextHeight == null ||
    blockTime == null ||
    !Number.isFinite(previousHeight) ||
    !Number.isFinite(nextHeight) ||
    !Number.isFinite(latest.height) ||
    !Number.isFinite(blockTime) ||
    blockTime <= 0 ||
    nextHeight <= previousHeight ||
    latest.height < previousHeight ||
    latest.height >= nextHeight
  )
    return result;
  const timestamp = Date.parse(latest.timestamp);
  if (!Number.isFinite(timestamp)) return result;
  const cycleStart = timestamp - (latest.height - previousHeight) * blockTime;
  return {
    votingDeadline,
    votingProgress:
      votingDeadline != null && votingDeadline > cycleStart
        ? Math.max(
            0,
            Math.min(
              100,
              ((now - cycleStart) / (votingDeadline - cycleStart)) * 100,
            ),
          )
        : null,
    nextAt: timestamp + (nextHeight - latest.height) * blockTime,
    blockProgress:
      ((latest.height - previousHeight) / (nextHeight - previousHeight)) * 100,
  };
}
