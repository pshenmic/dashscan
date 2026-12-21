import knex, { Knex } from 'knex';
import Redis from 'ioredis';
import Intervals from './enums/Intervals'
import {Network, Script, utils as sdkUtils} from 'dash-core-sdk';
import {NETWORK, PUBKEY_PUSH_OPCODES, UTXO_INFO_LIFE_TIME} from './constants';
import {DashCoreRPC, UtxoInfoRPC} from "./dashcoreRPC";
import {Cache} from "./cache";

export const getKnex = (): Knex => {
  return knex({
    client: 'pg',
    connection: process.env.DATABASE_URL,
  });
};

export const getRedis = (): Redis => {
  return new Redis(process.env.REDIS_URL as string);
};

// Bare multisig lists every key inline, and the indexer resolves no address for
// it, so each key's address is derived here from its pubkey push.
export const multisigAddresses = (scriptPubKey: string): string[] => {
  const {parsedScriptChunks} = Script.fromHex(scriptPubKey);

  return parsedScriptChunks
    .filter((chunk) => PUBKEY_PUSH_OPCODES.includes(chunk.opcode) && chunk.data != null)
    .map((chunk) => sdkUtils.publicKeyHashToAddress(
      sdkUtils.SHA256RIPEMD160(new Uint8Array(chunk.data as ArrayBuffer)),
      NETWORK === 'mainnet' ? Network.Mainnet : Network.Testnet,
    ));
}

// https://github.com/wking/milliseconds-to-iso-8601-duration
export const iso8601duration = function (milliseconds: number | string): string {
  if (milliseconds === 0) {
    return 'P0D'
  }

  let offset = Math.floor(<number>milliseconds)
  let days = 0

  if (offset < 0) {
    days = Math.floor(offset % 86400000)
    offset -= 86400000 * days
  }

  milliseconds = offset % 1000

  offset = Math.floor(offset / 1000)

  const seconds = offset % 60
  offset = Math.floor(offset / 60)

  const minutes = offset % 60
  offset = Math.floor(offset / 60)

  const hours = offset % 24

  days += Math.floor(offset / 24)

  const parts = ['P']

  if (days) {
    parts.push(days + 'D')
  }

  if (hours || minutes || seconds || milliseconds) {
    parts.push('T')
    if (hours) {
      parts.push(hours + 'H')
    }
    if (minutes) {
      parts.push(minutes + 'M')
    }
    if (seconds || milliseconds) {
      parts.push(seconds.toString())
      if (milliseconds) {
        milliseconds = milliseconds.toString()
        while (milliseconds.length < 3) {
          milliseconds = '0' + milliseconds
        }
        parts.push('.' + milliseconds)
      }
      parts.push('S')
    }
  }
  return parts.join('')
}


// Duffs are the Core chain unit (1 DASH = 100000000 duffs); keep duff precision.
export const duffsToDash = (duffs: any): number => Number((Number(duffs ?? 0) / 1e8).toFixed(8))


// Calculating period and calculate the period
// and find the interval with less than 2 periods
// and take the previous interval
export const calculateInterval = (start, end) => {
  const intervalsInRFC = Object.keys(Intervals)

  const startTimestamp = start.getTime()
  const endTimestamp = end.getTime()

  const period = endTimestamp - startTimestamp

  return intervalsInRFC.reduce((previousValue, currentValue, currentIndex, array) => {
    const parts = period / Intervals[currentValue]

    if (parts < 4 && currentIndex > 0) {
      array.splice(intervalsInRFC.length)

      return previousValue
    } else if (parts <= 12 && currentIndex === 0) {
      array.splice(intervalsInRFC.length)

      return currentValue
    }

    return currentValue
  })
}

export const getUtxoInfo = async (dashcoreRPC: DashCoreRPC, cache: Cache): Promise<UtxoInfoRPC> => {
  let utxoInfo = await cache.get<UtxoInfoRPC>('utxoInfo');

  if (utxoInfo==null) {
    utxoInfo = await dashcoreRPC.getUtxoInfo();
    await cache.set('utxoInfo', utxoInfo, UTXO_INFO_LIFE_TIME)
  }

  return utxoInfo
}