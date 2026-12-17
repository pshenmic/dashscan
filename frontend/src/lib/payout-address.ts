import bs58check from "bs58check";
import type { Network } from "@/lib/store";

const prefixes = {
  mainnet: { p2pkh: 76, p2sh: 16 },
  testnet: { p2pkh: 140, p2sh: 19 },
};

export function payoutAddress(script: string, network: Network) {
  const asm = script.trim().replace(/\s+/g, " ");
  const pubkey =
    /^OP_DUP OP_HASH160 OP_PUSHBYTES_20 ([a-f0-9]{40}) OP_EQUALVERIFY OP_CHECKSIG$/i.exec(
      asm,
    );
  const hash =
    pubkey?.[1] ??
    /^OP_HASH160 OP_PUSHBYTES_20 ([a-f0-9]{40}) OP_EQUAL$/i.exec(asm)?.[1];
  if (!hash) return null;

  const bytes = new Uint8Array(21);
  bytes[0] = prefixes[network][pubkey ? "p2pkh" : "p2sh"];
  for (let offset = 0; offset < hash.length; offset += 2) {
    bytes[1 + offset / 2] = Number.parseInt(hash.slice(offset, offset + 2), 16);
  }
  return bs58check.encode(bytes);
}
