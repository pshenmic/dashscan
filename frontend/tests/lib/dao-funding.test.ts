import { expect, it } from "vitest";
import type { ApiGovernanceBudget, ApiGovernanceObject } from "@/lib/api/types";
import { projectedFunding } from "@/themes/dash/lib/dao-metrics";

const nextTime = Date.UTC(2026, 11, 20);
const proposal = {
  hash: "proposal",
  objectType: "Proposal",
  startEpoch: Date.UTC(2026, 11, 1) / 1000,
  endEpoch: Date.UTC(2027, 0, 1) / 1000,
  enoughVotes: true,
  enoughFunds: true,
  absoluteYesCount: 400,
  paymentAmount: 10,
} as ApiGovernanceObject;
const budget = {
  totalBudget: 50,
  requiredVotes: 338,
  enoughVotesCount: 1,
  enoughVotesAndFundsCount: 1,
  enoughVotesAndFundsTotal: 10,
} as ApiGovernanceBudget;

it("excludes proposals expiring on or before the next payout", () => {
  for (const endEpoch of [Date.UTC(2026, 11, 16) / 1000, nextTime / 1000]) {
    const expiring = { ...proposal, endEpoch };
    expect(projectedFunding(expiring, nextTime, budget, [expiring])).toBe(false);
  }
});

it("only confirms a forecast that matches the budget projection", () => {
  expect(projectedFunding(proposal, nextTime, budget, [proposal])).toBe(true);
  expect(projectedFunding(proposal, nextTime, { ...budget, enoughVotesAndFundsTotal: 0 }, [proposal])).toBeNull();
  expect(projectedFunding(proposal, Number.NaN, budget, [proposal])).toBeNull();
});
