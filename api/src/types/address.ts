export interface AddressInfoObject {
  address?: string;
  balance?: string;
  txCount?: number;
}

export interface AddressInfoRow {
  address?: string;
  balance?: string;
  tx_count?: string;
}

export interface PayoutRow {
  address_id: number;
  txid: string;
  amount: string;
  timestamp: Date;
}

export interface PayoutSummaryRow {
  address_id: number;
  payout_count: string;
  total_amount: string;
}
