import { describe, expect, it } from "vitest";
import {
  flowTarget,
  linkedFragment,
  outputStatus,
} from "@/themes/dash/lib/transaction-detail";

const output = {
  number: 0,
  value: 46231323,
  address: null,
  scriptPubKeyASM: "OP_RETURN",
  spentTxId: null,
};

describe("transaction output status", () => {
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
