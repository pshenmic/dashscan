import { FastifyInstance } from 'fastify';
import { SSERouteOptions } from '@fastify/sse';
import BlocksController from './controllers/BlocksController';
import TransactionsController from './controllers/TransactionsController';
import AddressesController from './controllers/AddressesController';
import MasternodesController from './controllers/MasternodesController';
import MarketController from './controllers/MarketController';
import SearchController from './controllers/SearchController';
import GovernanceController from "./controllers/GovernanceController";
import PeersController from "./controllers/PeersController";
import MainController from './controllers/MainController';
import XpubController from './controllers/XpubController';
import AssistantController from './controllers/AssistantController';

interface RoutesOptions {
  fastify: FastifyInstance;
  mainController: MainController;
  blocksController: BlocksController;
  transactionsController: TransactionsController;
  addressesController: AddressesController;
  masternodesController: MasternodesController;
  marketController: MarketController;
  searchController: SearchController;
  governanceController: GovernanceController;
  peersController: PeersController;
  xpubController: XpubController;
  assistantController: AssistantController;
}

interface RouteDefinition {
  path: string;
  method: string;
  handler: any;
  schema?: any;
  sse?: SSERouteOptions;
  config?: any;
}

export default function Routes({ fastify, mainController, blocksController, transactionsController, addressesController, masternodesController, marketController, searchController, governanceController, peersController, xpubController, assistantController }: RoutesOptions): void {

  const routes: RouteDefinition[] = [
    {
      path: '/status',
      method: 'GET',
      handler: mainController.getStatus,
    },
    {
      path: '/blocks',
      method: 'get',
      handler: blocksController.getBlocks,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      },
    },
    {
      path: '/blocks/transactions/chart',
      method: 'get',
      handler: blocksController.getTxCountStats,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/block/:hash',
      method: 'get',
      handler: blocksController.getBlockByHash,
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
        },
      },
    },
    {
      path: '/blocks/:height/reward',
      method: 'get',
      handler: blocksController.getBlockReward,
      schema: {
        params: {
          type: 'object',
          properties: {
            height: { type: 'integer', minimum: 0 },
          },
          required: ['height'],
        },
      },
    },
    {
      path: '/transactions',
      method: 'get',
      handler: transactionsController.getTransactions,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      },
    },
    {
      path: '/transaction/broadcast',
      method: 'post',
      handler: transactionsController.broadcastTransaction,
      schema: {
        body: { $ref: 'transactionHex#' },
      },
    },
    {
      path: '/transactions/stats',
      method: 'get',
      handler: transactionsController.getTransactionStats,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/transactions/assetlocks/stats',
      method: 'get',
      handler: transactionsController.getAssetLockStats,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/transactions/chart',
      method: 'get',
      handler: transactionsController.getTransactionCountSeries,
      schema: {
        querystring: {
          allOf: [
            { $ref: 'timeInterval#' },
            {
              type: 'object',
              properties: {
                running_total: { type: 'boolean' },
              },
            },
          ],
        },
      },
    },
    {
      path: '/transactions/height/:height',
      method: 'get',
      handler: transactionsController.getTransactionsByBlockHeight,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
        params: {
          type: 'object',
          properties: {
            height: {
              type: ['integer'],
              minimum: 1,
            },
          },
        },
      },
    },
    {
      path: '/transaction/:hash',
      method: 'get',
      handler: transactionsController.getTransactionByHash,
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
        },
      },
    },
    {
      path: '/events/isdLock/:hash',
      method: 'get',
      handler: transactionsController.streamInstantLock,
      sse: 'only',
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
          required: ['hash'],
        },
      },
    },
    {
      path: '/addresses',
      method: 'get',
      handler: addressesController.getAddresses,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      },
    },
    {
      path: '/masternodes',
      method: 'get',
      handler: masternodesController.getMasternodes,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      },
    },
    {
      path: '/masternodes/stats',
      method: 'get',
      handler: masternodesController.getMasternodeStats,
    },
    {
      path: '/masternode/:proTxHash/transactions',
      method: 'get',
      handler: transactionsController.getMasternodeTransactions,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
        params: {
          type: 'object',
          properties: {
            proTxHash: { $ref: 'hash#' },
          },
          required: ['proTxHash'],
        },
      },
    },
    {
      path: '/masternode/:proTxHash/votes',
      method: 'get',
      handler: governanceController.getMasternodeVotes,
      schema: {
        params: {
          type: 'object',
          properties: {
            proTxHash: { $ref: 'hash#' },
          },
          required: ['proTxHash'],
        },
      },
    },
    {
      path: '/price/:currency',
      method: 'get',
      handler: marketController.getPrice,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/price/:currency/chart',
      method: 'get',
      handler: marketController.getHistoricalPrices,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/marketcap/:currency',
      method: 'get',
      handler: marketController.getMarketCap,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/marketcap/:currency/chart',
      method: 'get',
      handler: marketController.getHistoricalMarketCaps,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/volume/:currency',
      method: 'get',
      handler: marketController.getVolume,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/volume/:currency/chart',
      method: 'get',
      handler: marketController.getHistoricalVolumes,
      schema: {
        params: {
          type: 'object',
          properties: {
            currency: { type: 'string', enum: ['usd', 'btc'] },
          },
          required: ['currency'],
        },
      },
    },
    {
      path: '/supply',
      method: 'get',
      handler: mainController.getTotalSupply,
    },
    {
      path: '/search',
      method: 'get',
      handler: searchController.search,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            query: { 
              type: 'string', 
              minLength: 1,
              pattern: '^[0-9A-Za-z]+$',
            },
          },
          required: ['query'],
        },
      },
    },
    {
      path: '/assistant',
      method: 'post',
      handler: assistantController.assistant,
      config: {
        rateLimit: {
          max: 12,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: {
          type: 'object',
          required: ['query'],
          properties: {
            query: { type: 'string', minLength: 1, maxLength: 1000 },
            // Client-side dialogue history: final user/assistant turns only,
            // the browser owns storage and TTL expiry.
            history: {
              type: 'array',
              maxItems: 20,
              items: {
                type: 'object',
                required: ['role', 'content'],
                additionalProperties: false,
                properties: {
                  role: { type: 'string', enum: ['user', 'assistant'] },
                  content: { type: 'string', minLength: 1, maxLength: 4000 },
                },
              },
            },
          },
        },
      },
    },
    {
      path: '/governance/proposal/:hash',
      method: 'get',
      handler: governanceController.getProposalByHash,
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
          required: ['hash'],
        },
      },
    },
    {
      path: '/governance/proposal/:hash/vote',
      method: 'post',
      handler: governanceController.castVote,
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
          required: ['hash'],
        },
        body: { $ref: 'governanceVoteBody#' },
      },
    },
    {
      path: '/governance/proposal/:hash/votes/chart',
      method: 'get',
      handler: governanceController.getProposalVoteSeries,
      schema: {
        params: {
          type: 'object',
          properties: {
            hash: { $ref: 'hash#' },
          },
          required: ['hash'],
        },
        querystring: {
          allOf: [
            { $ref: 'timeInterval#' },
            {
              type: 'object',
              properties: {
                running_total: { type: 'boolean' },
              },
            },
          ],
        },
      },
    },
    {
      path: '/governance/proposals',
      method: 'get',
      handler: governanceController.getProposals,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            proposalType: {
              type: ['string', 'null'],
              enum: ['valid', 'funding', 'delete', 'endorsed', 'all'],
            },
            order: {
              type: ['string', 'null'],
              enum: ['asc', 'desc'],
            },
            order_by: {
              type: ['string', 'null'],
              enum: ['creation_time', 'name', 'votes', 'payment_amount'],
            },
          },
        },
      },
    },
    {
      path: '/transactions/mempool',
      method: 'get',
      handler: transactionsController.getPendingTransactions
    },
    {
      path: '/address/:address',
      method: 'get',
      handler: addressesController.getAddress,
      schema: {
        params: {
          type: 'object',
          properties: {
            address: { $ref: 'address#' },
          }
        }
      }
    },
    {
      path: '/address/:address/transactions',
      method: 'get',
      handler: transactionsController.getAddressTransactions,
      schema: {
        params: {
          type: 'object',
          properties: {
            address: { $ref: 'address#' },
          },
        },
        querystring: { $ref: 'paginationOptions#' },
      }
    },
    {
      path: '/address/:address/payouts',
      method: 'get',
      handler: addressesController.getAddressPayouts,
      schema: {
        params: {
          type: 'object',
          properties: {
            address: { $ref: 'address#' },
          },
        },
        querystring: { $ref: 'paginationOptions#' },
      }
    },
    {
      path: '/address/:address/balance/chart',
      method: 'get',
      handler: addressesController.getAddressBalanceSeries,
      schema: {
        params: {
          type: 'object',
          properties: {
            address: { $ref: 'address#' },
          },
        },
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/address/:address/utxo',
      method: 'get',
      handler: addressesController.getAddressUtxo,
      schema: {
        params: {
          type: 'object',
          properties: {
            address: { $ref: 'address#' },
          },
        },
        querystring: { $ref: 'paginationOptions#' },
      }
    },
    {
      path: '/addresses/info',
      method: 'get',
      handler: addressesController.getAddressesInfo,
      schema: {
        querystring: { $ref: 'addressList#' },
      }
    },
    {
      path: '/addresses/payouts',
      method: 'get',
      handler: addressesController.getAddressesPayouts,
      schema: {
        querystring: { $ref: 'addressList#' },
      }
    },
    {
      path: '/addresses/utxo',
      method: 'get',
      handler: addressesController.getAddressesUtxo,
      schema: {
        querystring: { $ref: 'addressList#' },
      }
    },
    {
      path: '/addresses/chart',
      method: 'get',
      handler: addressesController.getAddressesSeries,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      }
    },
    {
      path: '/addresses/rich-list',
      method: 'get',
      handler: addressesController.getBalancesInfo,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      }
    },
    {
      path: '/addresses/activity',
      method: 'get',
      handler: addressesController.getAddressesActivity,
      schema: {
        querystring: {
          allOf: [{ $ref: 'timeInterval#' }, { $ref: 'paginationOptions#' }],
        },
      }
    },
    {
      path: '/governance/proposals/stats',
      method: 'get',
      handler: governanceController.getProposalStats,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/governance/budget',
      method: 'get',
      handler: governanceController.getBudgetInfo,
    },
    {
      path: '/chain/deployments',
      method: 'get',
      handler: mainController.getDeployments,
    },
    {
      path: '/chain/stats',
      method: 'get',
      handler: mainController.getChainStats,
    },
    {
      path: '/chain/stats/chart',
      method: 'get',
      handler: mainController.getChainStatsSeries,
      schema: {
        querystring: { $ref: 'timeInterval#' },
      },
    },
    {
      path: '/peers',
      method: 'get',
      handler: peersController.getPeers,
      schema: {
        querystring: {
          allOf: [
            { $ref: 'paginationOptions#' },
            { $ref: 'peersOptions#' },
          ],
        },
      },
    },
    {
      path: '/peers/user-agents',
      method: 'get',
      handler: peersController.getPeerUserAgents,
      schema: {
        querystring: { $ref: 'paginationOptions#' },
      },
    },
    {
      path: '/xpub',
      method: 'post',
      handler: xpubController.getXpub,
      schema: { body: { $ref: 'xpubBody#' } },
    },
    {
      path: '/xpub/addresses',
      method: 'post',
      handler: xpubController.getXpubAddresses,
      schema: { body: { $ref: 'xpubBody#' } },
    },
    {
      path: '/xpub/utxo',
      method: 'post',
      handler: xpubController.getXpubUtxo,
      schema: { body: { $ref: 'xpubBody#' } },
    },
    {
      path: '/xpub/transactions',
      method: 'post',
      handler: xpubController.getXpubTransactions,
      schema: { body: { $ref: 'xpubBody#' } },
    }
  ];

  routes.forEach((route) =>
    (fastify as any)[route.method.toLowerCase()](
      route.path,
      { schema: route.schema ?? null, sse: route.sse, config: route.config },
      route.handler,
    ),
  );
}
