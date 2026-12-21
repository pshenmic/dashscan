import Fastify, { FastifyInstance, FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import metricsPlugin from 'fastify-metrics';
import {DashCoreRPC} from "./dashcoreRPC";
import { Knex } from 'knex';
import Redis from 'ioredis';
import { getKnex, getRedis } from './utils';
import cors from '@fastify/cors';
import compress from '@fastify/compress';
import sse from '@fastify/sse';
import rateLimit from '@fastify/rate-limit';
import zlib from 'zlib';
import schemas from './schemas';
import Routes from './routes';
import ServiceNotAvailableError from './errors/ServiceNotAvailableError';
import InvalidXpubError from './errors/InvalidXpubError';
import InvalidCursorError from './errors/InvalidCursorError';
import MarketDataUnavailableError from './errors/MarketDataUnavailableError';
import GovernanceVoteError from './errors/GovernanceVoteError';
import TransactionBroadcastError from './errors/TransactionBroadcastError';
import BlocksController from './controllers/BlocksController';
import TransactionsController from './controllers/TransactionsController';
import AddressesController from './controllers/AddressesController';
import MasternodesController from './controllers/MasternodesController';
import MarketController from './controllers/MarketController';
import GovernanceController from "./controllers/GovernanceController";
import PeersController from "./controllers/PeersController";
import MarketService from './services/MarketService';
import GeoIPService from './services/GeoIPService';
import InstantLockService from './services/InstantLockService';
import SearchController from './controllers/SearchController';
import MainController from './controllers/MainController';
import XpubController from './controllers/XpubController';
import AssistantController from './controllers/AssistantController';
import AssistantService from './ai/AssistantService';
import DocsService from './services/DocsService';
import {Cache} from "./cache";
import {UTXO_INFO_LIFE_TIME} from "./constants";

function errorHandler(err: FastifyError, req: FastifyRequest, reply: FastifyReply): void {
  if (err instanceof ServiceNotAvailableError) {
    reply.status(503).send({ error: 'Dashcore backend is not available' });
    return;
  }

  if (err instanceof MarketDataUnavailableError) {
    reply.status(503).send({ error: err.message });
    return;
  }

  if (
    err instanceof InvalidXpubError ||
    err instanceof InvalidCursorError ||
    err instanceof GovernanceVoteError ||
    err instanceof TransactionBroadcastError
  ) {
    reply.status(400).send({ error: err.message });
    return;
  }

  // Schema validation failures carry statusCode 400; without this they 500.
  if (err.statusCode != null && err.statusCode >= 400 && err.statusCode < 500) {
    reply.status(err.statusCode).send({ error: err.message });
    return;
  }

  console.error(err);
  reply.status(500);
  reply.send({ error: err.message });
}

let knex: Knex;
let redis: Redis;
let fastify: FastifyInstance;
let instantLockService: InstantLockService;

export const start = async (): Promise<FastifyInstance> => {
  // haproxy appends the client IP to X-Forwarded-For; trust only that hop
  // so per-IP limits key on the real client, not the proxy
  fastify = Fastify({forceCloseConnections: true, trustProxy: 1});

  await fastify.register(cors, {
    // put your options here
  });

  // per-route limits only: routes opt in via config.rateLimit
  await fastify.register(rateLimit, { global: false });

  await fastify.register(compress, {
    encodings: ['br', 'gzip', 'deflate'],
    brotliOptions: { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
  });

  await fastify.register(sse, {
    heartbeatInterval: 15000,
  });

  await fastify.register(metricsPlugin, {
    endpoint: '/metrics',
  });

  schemas.forEach((schema) => fastify.addSchema(schema));

  knex = getKnex();

  await knex.raw('select 1')

  redis = getRedis();

  instantLockService = new InstantLockService(redis);
  await instantLockService.start();

  const dashcoreRPC = new DashCoreRPC();

  const cache = new Cache(redis)

  const geoIPService = new GeoIPService();
  const marketService = new MarketService(cache);

  const preCacheUtxoInfo = await dashcoreRPC.getUtxoInfo()

  await cache.set("utxoInfo", preCacheUtxoInfo, UTXO_INFO_LIFE_TIME)

  const mainController = new MainController(dashcoreRPC, cache, knex);
  const blocksController = new BlocksController(knex, dashcoreRPC);
  const transactionsController = new TransactionsController(knex, dashcoreRPC, instantLockService);
  const addressesController = new AddressesController(knex, dashcoreRPC, cache);
  const masternodesController = new MasternodesController(knex, geoIPService);
  const marketController = new MarketController(marketService);
  const searchController = new SearchController(knex);
  const governanceController = new GovernanceController(knex, redis, dashcoreRPC, geoIPService, cache);
  const peersController = new PeersController(redis, geoIPService);
  const xpubController = new XpubController(knex, cache);
  const assistantController = new AssistantController(new AssistantService(new DocsService()));

  Routes({
    fastify,
    mainController,
    blocksController,
    transactionsController,
    addressesController,
    masternodesController,
    marketController,
    searchController,
    governanceController,
    peersController,
    xpubController,
    assistantController,
  });

  fastify.setErrorHandler(errorHandler);

  await fastify.ready();

  return fastify;
};

export const stop = async (): Promise<void> => {
  console.log('Server stopped');

  await fastify.close();
  await instantLockService?.stop();
  await knex.destroy();
  redis.disconnect();
};

export const listen = async (server: FastifyInstance): Promise<void> => {
  server.listen({
    host: '0.0.0.0',
    port: Number(process.env.PORT ?? 3005),
    listenTextResolver: (address: string) => {
      const msg = `Dash Core Explorer API listening on ${address}`;
      console.log(msg);
      return msg;
    },
  });
};
