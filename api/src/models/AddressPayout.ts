import {PayoutRow, PayoutSummaryRow} from "../types/address";

export class Payout {
  txid: string;
  amount: string;
  timestamp: Date;

  constructor(txid: string, amount: string, timestamp: Date) {
    this.txid = txid;
    this.amount = amount;
    this.timestamp = timestamp;
  }

  static fromRow({txid, amount, timestamp}: Pick<PayoutRow, "txid" | "amount" | "timestamp">): Payout {
    return new Payout(txid, amount, timestamp);
  }
}

export class PayoutSummary {
  payoutCount: number;
  totalAmount: string;
  lastPayout: Payout | null;

  constructor(payoutCount: number, totalAmount: string, lastPayout: Payout | null) {
    this.payoutCount = payoutCount;
    this.totalAmount = totalAmount;
    this.lastPayout = lastPayout;
  }
}

export default class AddressPayout {
  address: string;
  payouts: Payout[];
  summary: PayoutSummary;

  constructor(address: string, payouts: Payout[], summary: PayoutSummary) {
    this.address = address;
    this.payouts = payouts;
    this.summary = summary;
  }

  static fromRows(address: string, rows: PayoutRow[], summaryRow?: PayoutSummaryRow): AddressPayout {
    const payouts = rows.map(Payout.fromRow);

    return new AddressPayout(
      address,
      payouts,
      new PayoutSummary(
        Number(summaryRow?.payout_count ?? 0),
        summaryRow?.total_amount ?? "0",
        payouts[0] ?? null,
      ),
    );
  }
}
