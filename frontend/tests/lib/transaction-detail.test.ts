import { describe, expect, it } from "vitest";
import {
  flowTarget,
  linkedFragment,
  outputStatus,
  outputSummary,
} from "@/themes/dash/lib/transaction-detail";

const output = {
  number: 0,
  value: 46231323,
  address: null,
  scriptPubKeyASM: "OP_RETURN",
  spentTxId: null,
};

describe("transaction output status", () => {
  it("counts outputs separately from distinct spending transactions", () => {
    const regular = { ...output, scriptPubKeyASM: "OP_DUP" };
    const spent = { ...regular, spentTxId: "tx", spentHeight: 42 };
    const summary = outputSummary([
      spent,
      { ...spent, number: 1, value: 1 },
      { ...regular, spentTxId: "pending", spentHeight: null },
      regular,
      output,
      { ...regular, spentTxId: undefined },
    ]);
    expect(summary.nextTransactions).toBe(2);
    expect(summary.total).toBe(5 * regular.value + 1);
    expect(summary.groups.spent).toEqual({ count: 2, amount: 46231324 });
    expect(summary.groups.pending.amount).toBe(regular.value);
    expect(summary.groups.unspent.amount).toBe(regular.value);
    expect(summary.groups.unspendable.amount).toBe(output.value);
    expect(summary.groups.unknown.amount).toBe(regular.value);
    expect(outputSummary([]).groups.spent).toEqual({ count: 0, amount: 0 });
  });

  it("keeps invalid or overflowing amounts out of unrelated groups", () => {
    for (const value of [-1, Number.MAX_SAFE_INTEGER]) {
      const summary = outputSummary([
        { ...output, value },
        output,
        { ...output, scriptPubKeyASM: "OP_DUP" },
      ]);
      expect(summary.total).toBeNull();
      expect(summary.groups.unspendable.amount).toBeNull();
      expect(summary.groups.unspent.amount).toBe(output.value);
    }
  });

  it("distinguishes Platform rewards from other OP_RETURN outputs", () => {
    expect(outputStatus(output, true)).toBe("platform");
    expect(outputStatus(output, false)).toBe("unspendable");
    expect(outputStatus({ ...output, value: 0 }, true)).toBe("unspendable");
    expect(
      outputStatus({ ...output, scriptPubKeyASM: "OP_RETURN abcd" }, true),
    ).toBe("unspendable");
  });

  it("distinguishes an unspent output from missing spend data", () => {
    const regular = { ...output, scriptPubKeyASM: "OP_DUP OP_HASH160" };
    expect(outputStatus(regular, false)).toBe("unspent");
    expect(outputStatus({ ...regular, spentTxId: undefined }, false)).toBe(
      "unknown",
    );
  });

  it("only labels a recorded spend with null height as pending", () => {
    const spent = { ...output, scriptPubKeyASM: "OP_DUP", spentTxId: "tx" };
    expect(outputStatus({ ...spent, spentHeight: null }, false)).toBe("pending");
    expect(outputStatus({ ...spent, spentHeight: 42 }, false)).toBe("spent");
    expect(outputStatus(spent, false)).toBe("spent");
  });
});

describe("transaction flow links", () => {
  it("keeps index zero in both directions and omits invalid indices", () => {
    expect(linkedFragment(true, 0)).toBe("output-0");
    expect(linkedFragment(false, 0)).toBe("input-0");
    expect(linkedFragment(false, null)).toBeUndefined();
    expect(linkedFragment(true, -1)).toBeUndefined();
  });

  it("prioritizes an exact row over the address context", () => {
    expect(flowTarget("input-10", "address")).toEqual({ id: "input-10" });
    expect(flowTarget("output-0", "address")).toEqual({ id: "output-0" });
    expect(flowTarget("io-tx", "address")).toEqual({ address: "address" });
    expect(flowTarget("", "address")).toEqual({ address: "address" });
  });
});
