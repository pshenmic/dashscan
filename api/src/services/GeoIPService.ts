import {readFileSync} from 'fs';
import {resolve} from 'path';
import {GEOIP_DB_PATH} from "../constants";
import {CityResponse, CountryResponse, Reader} from "mmdb-lib";
import {Cache as mmdbCacheType} from "mmdb-lib/lib/types";

export interface GeoIpInfo {
  ipv4: string;
  countryCode: string;
  city: string;
  latitude: number;
  longitude: number;
}

export default class GeoIPService {
  private reader: Reader<CountryResponse>

  // mmdb-lib memoizes decoded nodes through this synchronously, many times per
  // lookup, so it cannot live in Redis.
  private nodeCache = new Map<string | number, any>();

  constructor() {
    const cacheDialect: mmdbCacheType = {
      get: (key) => this.nodeCache.get(key),
      set: (key, value) => this.nodeCache.set(key, value),
    };

    const data = readFileSync(resolve(GEOIP_DB_PATH));

    this.reader = new Reader<CityResponse>(data, {cache: cacheDialect})
  }

  lookup = (ipv4: string): GeoIpInfo | null => {
    if(!ipv4) {
      throw new Error('you must specify a valid IP address');
    }

    // incorrect typings in mmdb-lib. Using any
    const response = this.reader.get(ipv4) as any

    // mmdb returns null for addresses not in the DB (private, reserved, not yet mapped)
    if (response == null) {
      return null;
    }

    return {
      ipv4,
      countryCode: response.country_code ?? null,
      city: response.city ?? null,
      latitude: response.latitude ?? null,
      longitude: response.longitude ?? null,
    }
  };
}