import type {
  ApiBlock,
  ApiChainStats,
  ApiGovernanceBudget,
  ApiGovernanceObject,
} from "@/lib/api/types";
import { DUFFS_PER_DASH } from "@/lib/format";

export function forecastOutsideBudget(
  proposals: ApiGovernanceObject[],
  budget: ApiGovernanceBudget | undefined,
  nextTime: number,
) {
  if (
    !budget ||
    budget.requiredVotes == null ||
    budget.enoughVotesAndFundsCount == null ||
    budget.enoughVotesAndFundsTotal == null ||
    budget.enoughVotesCount <= budget.enoughVotesAndFundsCount ||
    !Number.isFinite(nextTime)
  )
    return;
  const threshold = budget.requiredVotes;
  const candidates = proposals
    .filter(
      (proposal) =>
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
  const skipped: string[] = [];
  for (const [index, proposal] of candidates.entries()) {
    if (
      !proposal.hash ||
      proposal.paymentAmount == null ||
      proposal.paymentAmount < 0
    )
      return;
    const amount = Math.round(proposal.paymentAmount * DUFFS_PER_DASH);
    if (allocated + amount <= limit) allocated += amount;
    else {
      if (
        candidates[index - 1]?.absoluteYesCount === proposal.absoluteYesCount ||
        candidates[index + 1]?.absoluteYesCount === proposal.absoluteYesCount
      )
        return;
      skipped.push(proposal.hash);
    }
  }
  if (
    allocated ===
      Math.round(budget.enoughVotesAndFundsTotal * DUFFS_PER_DASH) &&
    candidates.length - skipped.length === budget.enoughVotesAndFundsCount
  )
    return skipped;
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
