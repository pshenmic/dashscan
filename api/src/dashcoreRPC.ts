import RpcClient from '@dashevo/dashd-rpc/promise';
import ServiceNotAvailableError from './errors/ServiceNotAvailableError';
import GovernanceVoteError from './errors/GovernanceVoteError';
import TransactionBroadcastError from './errors/TransactionBroadcastError';

export interface UtxoInfoRPC {
  height: number;
  bestblock: string;
  txouts: number;
  bogosize: number;
  hash_serialized_2: string;
  total_amount: number;
  transactions: number;
  disk_size: number;
}

export interface BlockStatsRPC {
  height: number;
  subsidy: number;
  totalfee: number;
}

export interface MasternodePaymentsRPC {
  height: number;
  blockhash: string;
  amount: number;
  masternodes: {
    proTxHash: string;
    amount: number;
    payees: { address: string; script: string; amount: number }[];
  }[];
}

export interface DeploymentRPC {
  type: string;
  active: boolean;
  height?: number;
  bip9?: {
    status: string;
    since: number;
    ehf_height?: number;
  };
}

export interface DeploymentInfoRPC {
  hash: string;
  height: number;
  deployments: Record<string, DeploymentRPC>;
}

export interface BlockchainInfoRPC {
  chain: string;
  blocks: number;
  headers: number;
  bestblockhash: string;
  difficulty: number;
  mediantime: number;
  verificationprogress: number;
  initialblockdownload: boolean;
  chainwork: string;
  size_on_disk: number;
  pruned: boolean;
  pruneheight?: number;
  automatic_pruning?: boolean;
  prune_target_size?: number;
  softforks: any;
  warnings: string;
}


export interface TransactionRPC {
  in_active_chain?: boolean;
  txid: string;
  size: number;
  version: number;
  type: number;
  locktime: number;
  vin: {
    txid?: string;
    vout?: number;
    scriptSig?: {
      asm: string;
      hex: string;
    };
    coinbase?: string;
    value?: number;
    valueSat?: number;
    addresses?: string[];
    sequence: number;
  }[];
  vout: {
    value: number;
    valueSat: number;
    n: number;
    scriptPubKey: {
      asm: string;
      desc: string;
      hex: string;
      type?:
        | "pubkey"
        | "pubkeyhash"
        | "scripthash"
        | "multisig"
        | "nulldata"
        | "nonstandard";
    };
    address?: string;
  }[];
  extraPayloadSize?: number;
  extraPayload?: string;
  hex: string;
  blockhash?: string;
  height?: number;
  confirmations?: number;
  time?: number;
  blocktime?: number;
  instantlock: boolean;
  instantlock_internal: boolean;
  chainlock: boolean;
}

export type GovernanceObjectSignal = "valid" | "funding" | "delete" | "endorsed" | "all";
type GovernanceObjectType = "proposals" | "triggers" | "all";

export interface GovernanceObjectDetails {
  DataHex: string;
  DataString: string;
  Hash: string;
  CollateralHash: string;
  ObjectType: 1 | 2 | 3;
  CreationTime: number;
  SigningMasternode?: string;
  AbsoluteYesCount: number;
  YesCount: number;
  NoCount: number;
  AbstainCount: number;
  fLocalValidity: boolean;
  IsValidReason: string;
  fCachedValid: boolean;
  fCachedFunding: boolean;
  fCachedDelete: boolean;
  fCachedEndorsed: boolean;
}

type GovernanceObjectsResult = Record<string, GovernanceObjectDetails>;

export interface ProTxEntry {
  proTxHash: string;
  collateralHash: string;
  collateralIndex: number;
  type?: string;
  state?: Record<string, any>;
}

export interface GovernanceInfoRPC {
  governanceminquorum: number;
  proposalfee: number;
  superblockcycle: number;
  superblockmaturitywindow: number;
  lastsuperblock: number;
  nextsuperblock: number;
  fundingthreshold: number;
  governancebudget: number;
}

export class DashCoreRPC {
  rpc: RpcClient

  constructor() {
    const config = {
      protocol: 'http',
      host: process.env.CORE_RPC_HOST,
      port: Number(process.env.CORE_RPC_PORT),
      user: process.env.CORE_RPC_USER,
      pass: process.env.CORE_RPC_PASSWORD,
      timeout: Number(process.env.CORE_RPC_TIMEOUT) || 300000,
    };

    this.rpc = new RpcClient(config);
  }

  async callMethod(method: string, args: any[], onError: (e: any) => any = () => {}): Promise<any> {
    try {
      const { result } = await this.rpc[method](...args);
      return result;
    } catch (e: any) {
      const handlerResponse = await onError(e);

      if (handlerResponse) {
        return handlerResponse;
      }

      console.error(`Dash Core RPC request error (${method}, ${args})`, e);
      throw new ServiceNotAvailableError(e.code);
    }
  }

  async getBlock(hash: string, format: number = 1): Promise<any> {
    return this.callMethod('getblock', [hash, format]);
  }

  async getTransactionByHash(hash: string, json: number = 1): Promise<TransactionRPC> {
    return this.callMethod('getRawTransaction', [hash, json]);
  }

  async sendRawTransaction(hex: string): Promise<string> {
    return this.callMethod('sendRawTransaction', [hex], (e) => {
      // Transport errors are Error instances; JSON-RPC rejections are plain objects.
      if (e instanceof Error) {
        return;
      }

      throw new TransactionBroadcastError(e.message);
    });
  }

  async getMasternodes(): Promise<any> {
    return this.callMethod('masternode', ['list', 'json', 'ENABLED']);
  }

  async getGovernanceObjects(signal: GovernanceObjectSignal = "all", type: GovernanceObjectType = "all"): Promise<GovernanceObjectsResult> {
    return this.callMethod('gobject', ['list', signal, type]);
  }

  async getGovernanceObject(hash: string): Promise<GovernanceObjectDetails | null> {
    return this.callMethod('gobject', ['get', hash], () => null);
  }

  async getGovernanceObjectVotes(hash: string): Promise<Record<string, string>> {
    return this.callMethod('gobject', ['getcurrentvotes', hash], () => ({}));
  }

  private async rawRpc(method: string, params: unknown[]): Promise<any> {
    const auth = Buffer.from(`${process.env.CORE_RPC_USER}:${process.env.CORE_RPC_PASSWORD}`).toString('base64');

    let response: Response;

    try {
      response = await fetch(`http://${process.env.CORE_RPC_HOST}:${process.env.CORE_RPC_PORT}/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({method, params, id: 'dashscan'}),
        signal: AbortSignal.timeout(Number(process.env.CORE_RPC_TIMEOUT) || 300000),
      });
    } catch (e) {
      console.error(`Dash Core RPC request error (${method})`, e);
      throw new ServiceNotAvailableError(0);
    }

    const body: { result?: any; error?: { message: string } } | null =
      await response.json().catch(() => null);

    // Core answers JSON-RPC errors with HTTP 500, so parse the body first.
    if (body?.error != null) {
      throw new Error(body.error.message);
    }

    if (!response.ok || body == null) {
      console.error(`Dash Core RPC request error (${method}): HTTP ${response.status}`);
      throw new ServiceNotAvailableError(response.status);
    }

    return body.result;
  }

  // voteraw is missing from dashd-rpc, so call it directly; Core verifies the signature.
  async voteraw(
    collateralTxId: string,
    collateralIndex: number,
    governanceHash: string,
    outcome: 'yes' | 'no' | 'abstain',
    time: number,
    signatureBase64: string,
  ): Promise<string> {
    try {
      return await this.rawRpc('voteraw', [
        collateralTxId,
        collateralIndex,
        governanceHash,
        'funding',
        outcome,
        time,
        signatureBase64,
      ]);
    } catch (e) {
      if (e instanceof ServiceNotAvailableError) {
        throw e;
      }

      throw new GovernanceVoteError(e.message);
    }
  }

  // getislocks is also missing from dashd-rpc; it returns {txid, hex} entries.
  async getIsLocks(txids: string[]): Promise<{ txid: string; hex: string }[]> {
    return this.rawRpc('getislocks', [txids]);
  }

  async getProTxList(): Promise<ProTxEntry[]> {
    // No empty-array fallback: a transient failure must throw rather than
    // resolve to [], otherwise callers cache an empty protx→outpoint map.
    return this.callMethod('protx', ['list', 'registered', true]);
  }

  async getSuperblockBudget(superblockHeight: number): Promise<number> {
    return this.callMethod('getsuperblockbudget', [superblockHeight]);
  }

  async getGovernanceInfo(): Promise<GovernanceInfoRPC> {
    return this.callMethod('getgovernanceinfo', []);
  }

  async getMemPoolTransactionHashes(): Promise<string[]> {
    return this.callMethod('getrawmempool', []);
  }

  async getBlockCount(): Promise<number> {
    return this.callMethod('getBlockCount', []);
  }

  async getChainInfo(): Promise<BlockchainInfoRPC> {
    return this.callMethod('getblockchaininfo', []);
  }

  async getBlockStats(height: number): Promise<BlockStatsRPC> {
    return this.callMethod('getblockstats', [height, ['height', 'subsidy', 'totalfee']]);
  }

  async getBlockHash(height: number): Promise<string> {
    return this.callMethod('getblockhash', [height]);
  }

  async getDeploymentInfo(): Promise<DeploymentInfoRPC> {
    return this.callMethod('getDeploymentInfo', []);
  }

  async getMasternodePayments(blockHash: string): Promise<MasternodePaymentsRPC[]> {
    return this.callMethod('masternode', ['payments', blockHash]);
  }

  async getUtxoInfo(): Promise<UtxoInfoRPC> {
    return this.callMethod('gettxoutsetinfo', []);
  }
}
