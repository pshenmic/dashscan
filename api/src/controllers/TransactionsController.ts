import { FastifyRequest, FastifyReply } from 'fastify';
import { Knex } from 'knex';
import TransactionsDAO from '../dao/TransactionsDAO';
import {PaginatedQuery} from "./types";
import {calculateInterval, iso8601duration} from "../utils";
import Intervals from "../enums/Intervals";
import {TransactionType} from "../enums/TransactionType";
import {DashCoreRPC} from "../dashcoreRPC";
import InstantLockService from "../services/InstantLockService";

export default class TransactionsController {
  private transactionsDAO: TransactionsDAO;
  private dashCoreRPC: DashCoreRPC;
  private instantLockService: InstantLockService;

  constructor(knex: Knex, dashCoreRPC: DashCoreRPC, instantLockService: InstantLockService) {
    this.transactionsDAO = new TransactionsDAO(knex);
    this.dashCoreRPC = dashCoreRPC;
    this.instantLockService = instantLockService;
  }

  getTransactions = async (request: FastifyRequest<{ Querystring: PaginatedQuery }>, response: FastifyReply): Promise<void> => {
    const {
      page = 1, limit = 10, order = 'asc',
      coinjoin,
      multisig,
      transaction_type: transactionType,
      block_height: blockHeight } = request.query;

    const transactions = await this.transactionsDAO.getTransactions(page, limit, order, TransactionType[transactionType], coinjoin, multisig, blockHeight);

    return response.send(transactions);
  };

  getTransactionByHash = async (request: FastifyRequest<{ Params: { hash: string } }>, response: FastifyReply): Promise<void> => {
    const { hash } = request.params;

    const transaction = await this.transactionsDAO.getTransactionByHash(hash);

    if (!transaction) {
      return response.status(404).send({error: 'Transaction not found'});
    }

    return response.send(transaction);
  };

  broadcastTransaction = async (request: FastifyRequest<{ Body: { hex: string } }>, response: FastifyReply): Promise<void> => {
    const txid = await this.dashCoreRPC.sendRawTransaction(request.body.hex);

    return response.send({txid});
  };

  streamInstantLock = async (request: FastifyRequest<{ Params: { hash: string } }>, response: FastifyReply): Promise<void> => {
    const { hash } = request.params;
    const raw = response.raw;

    response.hijack();
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.write('retry: 3000\n\n');

    let closed = false;
    let unsubscribe: () => void;
    let heartbeat: NodeJS.Timeout;
    let timeout: NodeJS.Timeout;

    const close = (): void => {
      if (closed) {
        return;
      }

      closed = true;
      clearInterval(heartbeat);
      clearTimeout(timeout);
      unsubscribe();
      raw.end();
    };

    const send = (instantLock: string): void => {
      if (closed) {
        return;
      }

      raw.write(`event: islock\ndata: ${JSON.stringify({txid: hash, instantLock})}\n\n`);
      close();
    };

    // Subscribe before the RPC check so a lock arriving in between is not lost.
    unsubscribe = this.instantLockService.subscribe(hash, send);

    heartbeat = setInterval(() => {
      if (!closed) {
        raw.write(': ping\n\n');
      }
    }, 15000);

    timeout = setTimeout(() => {
      if (closed) {
        return;
      }

      raw.write('event: timeout\ndata: {}\n\n');
      close();
    }, 60000);

    request.raw.on('close', close);

    try {
      const locks = await this.dashCoreRPC.getIsLocks([hash]);
      const instantLock = locks.find(lock => lock.txid === hash)?.hex;

      if (instantLock != null) {
        send(instantLock);
      }
    } catch (e) {
      request.log.warn({err: e}, 'instant lock RPC check failed');
    }
  };

  getTransactionsByBlockHeight = async (request: FastifyRequest<{ Querystring: PaginatedQuery; Params: { height?: number } }>, response: FastifyReply): Promise<void> => {
    const { page = 1, limit = 10, order = 'asc' } = request.query;
    const { height = 1 } = request.params;

    if (!height || height < 1) {
      return response.status(400).send({error: 'Invalid height'});
    }

    const transactions = await this.transactionsDAO.getTransactionsByBlockHeight(height, page, limit, order);

    return response.send(transactions);
  };

  getPendingTransactions = async (request: FastifyRequest<{ Querystring: PaginatedQuery }>, response: FastifyReply): Promise<void> => {
    const { page = 1, limit = 10, order = 'asc' } = request.query;
    
    const transactions = await this.transactionsDAO.getPendingTransactions(page, limit, order);

    return response.send(transactions)
  }

  getTransactionCountSeries = async (
    request: FastifyRequest<{
      Querystring: { timestamp_start: string; timestamp_end: string; intervals_count: number; running_total: boolean }
    }>,
    response: FastifyReply
  ): Promise<void> => {
    const {
      timestamp_start: start = new Date(new Date().getTime() - 3600000).toISOString(),
      timestamp_end: end = new Date().toISOString(),
      intervals_count: intervalsCount,
      running_total: runningTotal = false,
    } = request.query;

    if (new Date(start).getTime() > new Date(end).getTime()) {
      return response.status(400).send({ error: 'start timestamp cannot be more than end timestamp' });
    }

    const intervalInMs =
      Math.ceil(
        (new Date(end).getTime() - new Date(start).getTime()) / Number(intervalsCount ?? NaN) / 1000
      ) * 1000;

    const interval = intervalsCount
      ? iso8601duration(intervalInMs)
      : calculateInterval(new Date(start), new Date(end));

    const series = await this.transactionsDAO.getTransactionCountSeries(
      new Date(start),
      new Date(end),
      interval,
      isNaN(intervalInMs) ? Intervals[interval] : intervalInMs,
      runningTotal,
    );

    return response.send(series);
  }

  getTransactionStats = async (
    request: FastifyRequest<{ Querystring: { timestamp_start: string; timestamp_end: string } }>,
    response: FastifyReply
  ): Promise<void> => {
    const {
      timestamp_start: start = new Date(new Date().getTime() - 86400000).toISOString(),
      timestamp_end: end = new Date().toISOString(),
    } = request.query;

    if (new Date(start).getTime() > new Date(end).getTime()) {
      return response.status(400).send({ error: 'start timestamp cannot be more than end timestamp' });
    }

    const stats = await this.transactionsDAO.getTransactionStats(new Date(start), new Date(end));

    if (stats == null) {
      return response.status(500).send({ error: "No indexed transactions" });
    }

    return response.send(stats);
  }

  getAssetLockStats = async (
    request: FastifyRequest<{ Querystring: { timestamp_start: string; timestamp_end: string } }>,
    response: FastifyReply
  ): Promise<void> => {
    const {
      timestamp_start: start = new Date(new Date().getTime() - 86400000).toISOString(),
      timestamp_end: end = new Date().toISOString(),
    } = request.query;

    if (new Date(start).getTime() > new Date(end).getTime()) {
      return response.status(400).send({ error: 'start timestamp cannot be more than end timestamp' });
    }

    const stats = await this.transactionsDAO.getAssetLockStats(new Date(start), new Date(end));

    return response.send(stats);
  }

  getAddressTransactions = async (request: FastifyRequest<{ Params: {address: string}, Querystring: PaginatedQuery }>, response: FastifyReply): Promise<void> => {
    const { page = 1, limit = 10, order = 'asc', transaction_type: transactionType } = request.query;
    const { address } = request.params;

    const transactions = await this.transactionsDAO.getAddressTransactions(
      address,
      page,
      limit,
      order,
      transactionType != null ? TransactionType[transactionType] : undefined,
    );

    return response.send(transactions)
  }

  getMasternodeTransactions = async (request: FastifyRequest<{ Params: { proTxHash: string }, Querystring: PaginatedQuery }>, response: FastifyReply): Promise<void> => {
    const { proTxHash } = request.params;
    const { page = 1, limit = 10, order = 'asc' } = request.query;

    const transactions = await this.transactionsDAO.getMasternodeTransactions(proTxHash, page, limit, order);

    return response.send(transactions);
  }
}
