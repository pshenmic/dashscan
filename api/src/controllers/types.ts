import {TransactionType} from "../enums/TransactionType";

export interface PaginatedQuery {
  page?: number;
  limit?: number;
  order?: string
  order_by?: string
  superblock?: boolean
  transaction_type?: keyof typeof TransactionType
  coinjoin?: boolean
  multisig?: boolean
  block_height?: number
  status?: string
  type?: string
  last_paid_before?: string
  has_penalty?: boolean
  owner_address?: string
  voting_address?: string
  collateral_address?: string
  pub_key_operator?: string
  country?: string
  available?: boolean
  user_agent?: string
  ip?: string
}

export interface XpubBody {
  xpub: string
  gap_limit?: number
  page?: number
  limit?: number
  cursor?: string
}

export interface GovernanceVoteBody {
  collateralTxId: string
  collateralIndex: number
  outcome: 'yes' | 'no' | 'abstain'
  time: number
  signature: string
}