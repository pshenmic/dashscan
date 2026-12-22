# Dashscan API Documentation

Base URL: `http://<host>:<port>`

Responses over 1 KB are compressed with brotli, gzip or deflate when the request sends a matching `Accept-Encoding` header; otherwise they are returned uncompressed.

---

## Common Structures

### Pagination Query Parameters

All list endpoints accept the following query parameters:

| Parameter | Type    | Default | Constraints          | Description            |
|-----------|---------|---------|----------------------|------------------------|
| `page`    | integer | `1`     | minimum: 1           | Page number            |
| `limit`   | integer | `10`    | minimum: 0, max: 100 | Results per page       |
| `order`   | string  | `"asc"` | `"asc"` or `"desc"`  | Sort order             |

### Paginated Response

All list endpoints return this wrapper:

```json
{
  "resultSet": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42
  }
}
```

> `total` is `-1` when the result set is empty.

### Cursor Response

Endpoints whose result set is too expensive to offset into page by cursor instead
of `page`, and return this wrapper:

```json
{
  "resultSet": [...],
  "pagination": {
    "limit": 25,
    "nextCursor": "9cdf16d29c57f363427e622967720890acb6e0afa12685985763fe7fb628d17a"
  }
}
```

Pass `nextCursor` back as the `cursor` body field to fetch the next page.
`nextCursor` is `null` on the last page. There is no `total` and no page number —
the cursor is the only position marker.

### Extended Public Keys

Four endpoints resolve a BIP44 **account-level** extended public key
(`m/44'/5'/account'`) to the addresses a wallet actually uses, so a client does
not have to derive addresses, discover which are used, and merge per-address
results itself.

The key must match the node's network: `xpub…` on mainnet, `tpub…` on testnet.
A key from the other network is rejected — it would derive addresses that can
never appear in this index.

Only the two BIP44 branches are scanned: `0` external (receive addresses handed
out to payers) and `1` internal (change). A chain-level key resolves only its own
branch and is not supported.

#### Gap limit

`gap_limit` is a **stopping rule, not a limit on the number of addresses**. The
scan walks each branch until it sees that many *consecutive unused* addresses,
and the counter resets on every used one. A wallet with 5,000 consecutively used
addresses is fully resolved at the default `gap_limit` of 20; the limit only
matters when usage has holes:

| Usage pattern                       | `gap_limit=20` resolves     |
|-------------------------------------|-----------------------------|
| indexes 0–499 used                  | all 500, plus 20 lookahead  |
| indexes 0, 1, 2 used, then 150 used | 0–2 only; index 150 is missed |

For the second case you would need `gap_limit=148`. An address is considered used
once it has appeared on chain, so an address that has only ever received an
unconfirmed payment does not extend the scan.

**Ceiling.** Each branch is scanned to at most 5,000 addresses
(`XPUB_MAX_ADDRESSES_PER_BRANCH`). A wallet larger than that is silently
truncated, and every figure derived from it — balance, `txCount`, the UTXO set,
the transaction list — is a lower bound. `usedAddressCount` reaching exactly
5,000 on a branch is the signal.

#### Privacy

An extended public key discloses every past and future address of a wallet and
cannot be rotated. These endpoints are `POST` with the key in the request body
precisely so it never reaches a request path — paths are recorded by reverse
proxies, `Referer` headers and browser history, none of which apply to a body.
The API stores only a SHA-256 digest of the key as its cache key, never the key
itself.

### Transaction Extra Payload
Extra payload may vary depending on special transaction type:
- `CLASSIC` (No extraPayload, null)
- `PROVIDER_REGISTRATION` (ProRegTX)
- `PROVIDER_UPDATE_SERVICE` (ProUpServTx)
- `PROVIDER_UPDATE_REGISTRAR` (ProUpRegTx)
- `PROVIDER_UPDATE_REVOCATION` (ProUpRevTx)
- `COINBASE` (CbTx)
- `QUORUM_COMMITMENT` (QcTx)
- `MASTERNODE_HARD_FORK_SIGNAL` (MnHfTx)
- `ASSET_LOCK` (AssetLockTx)
- `ASSET_UNLOCK` (AssetUnlockTx)
- `PROVIDER_DISSOLVE` (ProDisTx)
- `PROVIDER_UPDATE_SHARE` (ProUpShareTx)
- `PROVIDER_UPDATE_SHARED_REGISTRAR` (ProUpSharedRegTx)

If a payload can't be decoded, `extraPayload` is `{"raw": "<hex>"}`.

#### ProRegTX
| Field              | Type     |
|--------------------|----------|
| version            | number   |
| type               | number   |
| mode               | number   |
| collateralOutpoint | OutPoint |
| ipAddress          | string   |
| port               | number   |
| keyIdOwner         | string   |
| keyIdVoting        | string   |
| pubKeyOperator     | string   |
| operatorReward     | number   |
| scriptPayout       | string   |
| inputsHash         | string   |
| platformNodeID     | string   |
| platformP2PPort    | number   |
| platformHTTPPort   | number   |
| payloadSig         | string   |
| netInfo            | ExtNetInfo (v3+) |
| payouts            | PayoutShare[] (v3+) |
| shares             | CollateralShare[] (v3+) |
| joinSigs           | string[] (v3+) |
| earlyPeriodBlocks  | number (v3+) |
| earlyPenalty       | string (v3+) |

#### ProUpServTx
| Field                | Type   |
|----------------------|--------|
| version              | number |
| type                 | number |
| proTxHash            | string |
| ipAddress            | string |
| port                 | number |
| scriptOperatorPayout | string |
| inputsHash           | string |
| platformNodeID       | string |
| platformP2PPort      | number |
| platformHTTPPort     | number |
| payloadSig           | string |
| netInfo              | ExtNetInfo (v3+) |

#### ProUpRegTx
| Field          | Type   |
|----------------|--------|
| version        | number |
| proTxHash      | string |
| mode           | number |
| keyIdVoting    | string |
| pubKeyOperator | string |
| scriptPayout   | string |
| inputsHash     | string |
| payloadSig     | string |
| payouts        | PayoutShare[] (v3+) |

#### ProUpRevTx
| Field      | Type   |
|------------|--------|
| version    | number |
| proTxHash  | string |
| reason     | number |
| inputsHash | string |
| payloadSig | string |

#### CbTx
| Field             | Type           |
|-------------------|----------------|
| version           | number         |
| height            | number         |
| merkleRootMNList  | string         |
| merkleRootQuorums | string \| null |
| bestCLHeightDiff  | string \| null |
| bestCLSignature   | string \| null |
| creditPoolBalance | string \| null |
| merkleRootAssetUnlocks | string \| null |

#### QcTx
| Field      | Type     |
|------------|----------|
| version    | number   |
| height     | number   |
| commitment | QfCommit |

#### MnHfTxJSON
| Field      | Type       |
|------------|------------|
| version    | number     |
| commitment | MnHfSignal |

#### AssetLockTx
| Field   | Type     |
|---------|----------|
| version | number   |
| count   | number   |
| outputs | Output[] |

#### AssetUnlockTx
| Field           | Type   |
|-----------------|--------|
| version         | number |
| index           | string |
| fee             | number |
| requestedHeight | number |
| quorumHash      | string |
| quorumSig       | string |

#### ProDisTx
| Field      | Type     |
|------------|----------|
| version    | number   |
| proTxHash  | string   |
| actorIndex | number   |
| sigs       | string[] |

#### ProUpShareTx
| Field        | Type   |
|--------------|--------|
| version      | number |
| proTxHash    | string |
| shareIndex   | number |
| scriptReward | string |
| inputsHash   | string |
| payloadSig   | string |

#### ProUpSharedRegTx
| Field          | Type     |
|----------------|----------|
| version        | number   |
| proTxHash      | string   |
| pubKeyOperator | string   |
| keyIdVoting    | string   |
| inputsHash     | string   |
| sigs           | string[] |

#### ExtNetInfo
| Field   | Type                                    |
|---------|-----------------------------------------|
| version | number                                  |
| entries | Record<string, NetInfoEntry[]> (keys: `core_p2p`, `platform_p2p`, `platform_https`) |

#### NetInfoEntry
| Field   | Type           |
|---------|----------------|
| type    | number         |
| network | number \| null |
| address | string \| null |
| port    | number \| null |

#### PayoutShare
| Field        | Type   |
|--------------|--------|
| scriptPayout | string |
| reward       | number |

#### CollateralShare
| Field        | Type   |
|--------------|--------|
| amount       | string |
| scriptRefund | string |
| scriptReward | string |
| keyIdOwner   | string |


#### OutPoint
| Field | Type   |
|-------|--------|
| txId  | string |
| vOut  | number |

#### QfCommit
| Field           | Type           |
|-----------------|----------------|
| version         | number         |
| llmqType        | number         |
| quorumHash      | string         |
| quorumIndex     | number \| null |
| signers         | string         |
| validMembers    | string         |
| quorumPublicKey | string         |
| quorumVvecHash  | string         |
| quorumSig       | string         |
| sig             | string         |

#### MnHfSignal
| Field      | Type   |
|------------|--------|
| versionBit | number |
| quorumHash | string |
| sig        | string |

#### Output
| Field    | Type   |
|----------|--------|
| satoshis | string |
| script   | string |


---

## Endpoints

### GET /status

Health check endpoint.

**Response `200`**

```json
{
  "status": "ok"
}
```

---

### GET /blocks

Returns a paginated list of blocks.

**Query Parameters:** [Pagination](#pagination-query-parameters)

| Parameter    | Type              | Default | Description                                                                 |
|--------------|-------------------|---------|-----------------------------------------------------------------------------|
| `superblock` | boolean \| null   | `null`  | When set, returns only blocks with this `superblock` flag value             |

**Response `200`**

```json
{
  "resultSet": [
    {
      "height": 100000,
      "hash": "000000000000abcd1234...",
      "version": 536870912,
      "timestamp": "2023-01-01T00:00:00.000Z",
      "txCount": 5,
      "size": 1234,
      "creditPoolBalance": 500000,
      "difficulty": 123456.789,
      "merkleRoot": "abcdef1234...",
      "previousBlockHash": "000000000000efgh5678...",
      "nonce": 987654321,
      "confirmations": 42,
      "superblock": false,
      "fees": 22650
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 100000
  }
}
```

#### Block Object

| Field               | Type    | Description                                                  |
|---------------------|---------|--------------------------------------------------------------|
| `height`            | number  | Block height                                                 |
| `hash`              | string  | Block hash (64-char hex)                                     |
| `version`           | number  | Block version                                                |
| `timestamp`         | string  | ISO 8601 timestamp                                           |
| `txCount`           | number  | Number of transactions in the block                          |
| `size`              | number  | Block size in bytes                                          |
| `creditPoolBalance` | number  | Credit pool balance at this block                            |
| `difficulty`        | number  | Mining difficulty                                            |
| `merkleRoot`        | string  | Merkle root hash                                             |
| `previousBlockHash` | string  | Hash of the previous block                                   |
| `nonce`             | number  | Mining nonce                                                 |
| `confirmations`     | number  | Number of confirmations (`tip height - block height + 1`)    |
| `superblock`        | boolean | Whether this block is a governance superblock                |
| `fees`              | number  | Fees in duffs, excluding subsidy; `null` if unknown          |

---

### GET /blocks/transactions/chart

Returns a time series of the average transaction count per block over a configurable time range.

**Query Parameters**

| Parameter         | Type   | Default               | Constraints          | Description                                              |
|-------------------|--------|-----------------------|----------------------|----------------------------------------------------------|
| `timestamp_start` | string | 1 hour ago (ISO 8601) |                      | Start of the time range                                  |
| `timestamp_end`   | string | now (ISO 8601)        |                      | End of the time range                                    |
| `intervals_count` | number | auto                  | minimum: 2, max: 100 | Number of buckets. When omitted, chosen automatically via `calculateInterval` |

**Response `200`**

```json
[
  {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "data": { "avg": 12.34 }
  },
  {
    "timestamp": "2024-01-02T00:00:00.000Z",
    "data": { "avg": 9.87 }
  }
]
```

| Field      | Type           | Description                                                          |
|------------|----------------|----------------------------------------------------------------------|
| `timestamp`  | string       | ISO 8601 start of the bucket                                         |
| `data.avg`   | number\|null | Average `tx_count` across all blocks in the bucket. `null` if no blocks fell in the bucket |

**Response `400`**

```json
{ "message": "start timestamp cannot be more than end timestamp" }
```

---

### GET /block/:hash

Returns a single block by its hash.

**Path Parameters**

| Parameter | Type   | Constraints                    | Description      |
|-----------|--------|--------------------------------|------------------|
| `hash`    | string | 64-char alphanumeric           | Block hash       |

**Response `200`** — [Block Object](#block-object)

```json
{
  "height": 100000,
  "hash": "000000000000abcd1234...",
  "version": 536870912,
  "timestamp": "2023-01-01T00:00:00.000Z",
  "txCount": 5,
  "size": 1234,
  "creditPoolBalance": 500000,
  "difficulty": 123456.789,
  "merkleRoot": "abcdef1234...",
  "previousBlockHash": "000000000000efgh5678...",
  "nonce": 987654321,
  "confirmations": 42,
  "superblock": false,
  "fees": 22650
}
```

**Response `404`**

```json
{
  "error": "Block not found"
}
```

---

### GET /blocks/:height/reward

Returns how a block's coinbase was paid out. Subsidy and fees come from Dash Core `getblockstats`, the masternode payment from `masternode payments`.

**Path Parameters**

| Parameter | Type   | Constraints  | Description  |
|-----------|--------|--------------|--------------|
| `height`  | number | minimum: 0   | Block height |

**Response `200`**

```json
{
  "height": 1580496,
  "subsidy": 238104286,
  "fees": 93981,
  "miner": 59549567,
  "masternode": 178648700,
  "platform": 66966830,
  "treasury": 500000000
}
```

| Field        | Type   | Description                                                                              |
|--------------|--------|------------------------------------------------------------------------------------------|
| `height`     | number | Block height                                                                             |
| `subsidy`    | number | Block subsidy in duffs                                                                   |
| `fees`       | number | Transaction fees in the block, in duffs                                                  |
| `miner`      | number | Paid to the miner: `subsidy + fees − masternode`                                         |
| `masternode` | number | Paid to the masternode, including `platform`                                             |
| `platform`   | number | Part of the masternode payment that goes to the Platform credit pool                     |
| `treasury`   | number | Superblock payouts: coinbase total `− subsidy − fees`, never negative. `0` otherwise     |

**Response `404`**

```json
{
  "error": "Block not found"
}
```

---

### GET /transactions

Returns a paginated list of transactions. Include pending transactions

**Query Parameters:** [Pagination](#pagination-query-parameters), plus optional filters:

| Parameter          | Type    | Constraints                                  | Description                                                                |
|--------------------|---------|----------------------------------------------|----------------------------------------------------------------------------|
| `transaction_type` | string  | one of the [transaction type](#transaction-types) names (e.g. `CLASSIC`, `COINBASE`) | Filter by transaction type                                                 |
| `coinjoin`         | boolean |                                              | Filter to (`true`) or exclude (`false`) CoinJoin-pattern transactions      |
| `multisig`         | boolean |                                              | Filter to (`true`) or exclude (`false`) transactions with multisig outputs |
| `block_height`     | integer | minimum: 1                                   | Filter to transactions in a specific block height                          |

**Response `200`**

```json
{
  "resultSet": [
    {
      "hash": "abcdef1234...",
      "type": "CLASSIC",
      "blockHeight": 100000,
      "blockHash": "000000000000abcd1234...",
      "amount": "100000000",
      "version": 3,
      "vIn": [
        {
          "prevTxHash": "prevtxhash...",
          "vOutIndex": 0,
          "sequence": null,
          "scriptSigASM": null,
          "amount": "100000",
          "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw"
        }
      ],
      "vOut": [
        {
          "value": "100000000",
          "number": 0,
          "scriptPubKeyASM": "OP_DUP OP_HASH160 ...",
          "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw"
        }
      ],
      "confirmations": 10,
      "instantLock": "0102375e39652fee756b492762510aea4087d57b486a89f2f78f52c840f02079052f000000007652da0e18a07bcde5a2205ff041dd0b14b4b7a81b2e0ccaf5118dfe79e56aba00000000f274ca0dd6640a9236dc987e5f09db412ed2bc37806ae90bc6f34f9fd36a7a28da45b260ae37978f3a8fb973c48418a92f41e1e2b77a9d720400000000000000abc1c3d6ddaccf322f655f59979d037badc840328b0da023f70d9d1adea046f9b4486c929ff0c15f2c9036d757ca44ae168e315ba07c19269d7b44c2bf722b811aa9ab0c978198ef3637d4b20e3e316e3459ed3d75dbbafd4966a4d571d32a0a",
      "chainLocked": true,
      "coinjoin": false,
      "multisig": false,
      "extraPayload": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 500
  }
}
```

---

### GET /transaction/:hash

Returns a single transaction by its hash.

**Path Parameters**

| Parameter | Type   | Constraints                    | Description          |
|-----------|--------|--------------------------------|----------------------|
| `hash`    | string | 64-char alphanumeric           | Transaction hash     |

**Response `200`** — [Transaction Object](#transaction-object)

```json
{
  "hash": "abcdef1234...",
  "type": "CLASSIC",
  "blockHeight": 100000,
  "blockHash": "000000000000abcd1234...",
  "timestamp": "2023-01-01T00:00:00.000Z",
  "amount": "100000000",
  "version": 3,
  "size": 226,
  "vIn": [
    {
      "prevTxHash": "prevtxhash...",
      "vOutIndex": 0,
      "sequence": null,
      "scriptSigASM": null,
      "amount": "100000",
      "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw"
    }
  ],
  "vOut": [
    {
      "value": "100000000",
      "number": 0,
      "scriptPubKeyASM": "OP_DUP OP_HASH160 ...",
      "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw"
    }
  ],
  "confirmations": 10,
  "instantLock": "0102375e39652fee756b...d571d32a0a",
  "chainLocked": true,
  "coinjoin": false,
  "multisig": false,
  "extraPayload": null
}
```

**Response `404`** — `"Transaction not found"`

#### Transaction Object

| Field            | Type           | Description                                                                                  |
|------------------|----------------|----------------------------------------------------------------------------------------------|
| `hash`           | string         | Transaction hash (64-char hex)                                                               |
| `type`           | string \| null | [Transaction type](#transaction-types) name (e.g. `CLASSIC`, `COINBASE`)                     |
| `blockHeight`    | number \| null | Height of the block containing this transaction                                              |
| `blockHash`      | string \| null | Hash of the block containing this transaction                                                |
| `timestamp`      | string \| null | ISO 8601 block timestamp, or `null` for pending transactions                                 |
| `amount`         | string \| null | Total output value in duffs (sum of all outputs, including change), `null` if unavailable               |
| `version`        | number \| null | Transaction version                                                                          |
| `size`           | number \| null | Transaction size in bytes                                                                    |
| `vIn`            | VIn[]          | Array of transaction inputs, in on-chain input order                                         |
| `vOut`           | VOut[]         | Array of transaction outputs, in on-chain output order                                        |
| `confirmations`  | number \| null | Number of confirmations                                                                      |
| `instantLock`    | string \| null | Raw InstantSend lock hex (ISLOCK), or `null` if not IS-locked                                |
| `chainLocked`    | boolean        | Whether the transaction's block has a ChainLock                                              |
| `coinjoin`       | boolean        | Whether this transaction matches the CoinJoin (mixing) pattern                               |
| `multisig`       | boolean        | Whether this transaction has any multisig outputs (bare multisig or P2SH-wrapped multisig)   |

#### Transaction Types

DIP-2 special-transaction type values. The numeric value is returned in the `type` field of the [Transaction Object](#transaction-object); the string name is what the `transaction_type` query filter on `GET /transactions` accepts.

| Value | Name                          | Description                       |
|-------|-------------------------------|-----------------------------------|
| `0`   | `CLASSIC`                     | Standard transaction              |
| `1`   | `PROVIDER_REGISTRATION`       | Masternode registration           |
| `2`   | `PROVIDER_UPDATE_SERVICE`     | Masternode service update         |
| `3`   | `PROVIDER_UPDATE_REGISTRAR`   | Masternode registrar update       |
| `4`   | `PROVIDER_UPDATE_REVOCATION`  | Masternode revocation             |
| `5`   | `COINBASE`                    | Coinbase transaction              |
| `6`   | `QUORUM_COMMITMENT`           | LLMQ commitment                   |
| `7`   | `MASTERNODE_HARD_FORK_SIGNAL` | Masternode hard-fork signal       |
| `8`   | `ASSET_LOCK`                  | Asset lock (Platform credit)      |
| `9`   | `ASSET_UNLOCK`                | Asset unlock (Platform withdraw)  |
| `10`  | `PROVIDER_DISSOLVE`           | Shared masternode dissolve        |
| `11`  | `PROVIDER_UPDATE_SHARE`       | Shared masternode share update    |
| `12`  | `PROVIDER_UPDATE_SHARED_REGISTRAR` | Shared masternode registrar update |

#### VIn Object

| Field          | Type           | Description                               |
|----------------|----------------|-------------------------------------------|
| `prevTxHash`   | string \| null | Hash of the previous transaction          |
| `vOutIndex`    | number \| null | Output index in the previous tx           |
| `address`      | string \| null | Sender address, or `null` if unresolvable |
| `sequence`     | number \| null | Sequence number                           |
| `scriptSigASM` | string \| null | Input script in ASM format                |

#### VOut Object

| Field              | Type             | Description                                                                                     |
|--------------------|------------------|-------------------------------------------------------------------------------------------------|
| `value`            | string \| null   | Output value in duffs                                                                           |
| `number`           | number \| null   | Output index within the transaction                                                             |
| `scriptPubKeyASM`  | string \| null   | Output script in ASM format. Display form — disassembly is not byte-reversible                   |
| `scriptPubKeyHex`  | string \| null   | Raw output script hex, exactly as it appears on chain. Use this to sign                          |
| `scriptPubKeyType` | string \| null   | `pubkeyhash`, `scripthash`, `multisig`, `nulldata` or `nonstandard`                              |
| `address`          | string \| null   | Recipient address, or `null` if unresolvable. First entry of `addresses` for bare multisig       |
| `addresses`        | string[] \| null | Every address the output pays. One entry except for bare multisig, which lists each key's address |
| `spentTxId`        | string \| null   | Hash of the transaction that spent this output, or `null` if unspent                            |
| `spentIndex`       | number \| null   | Input index within the spending transaction                                                     |
| `spentHeight`      | number \| null   | Height of the block that spent it; `null` when the spend is still in the mempool                |

`addresses` is derived from the script for bare multisig, where the indexer resolves
no single address. When an output has both a mempool and a confirmed spend, the
confirmed one is reported.

---

### POST /transaction/broadcast

Broadcasts a signed raw transaction to the Dash network via Dash Core `sendrawtransaction`. The API never sees private keys: the transaction signature is the authorization. Core validates the transaction and its fee before relaying.

**Body**

| Field | Type   | Description                        |
|-------|--------|------------------------------------|
| `hex` | string | Signed raw transaction, hex-encoded |

**Response `200`**

```json
{ "txid": "abcdef1234..." }
```

**Response `400`** — malformed body, or Core rejected the transaction (decode error, missing or already-spent inputs, mempool conflict, fee outside Core's accepted range, etc.).

**Response `503`** — the API's Dash Core node is unavailable.

---

### GET /events/isdLock/:hash

Server-Sent Events stream that emits the InstantSend lock for one transaction as soon as the indexer receives it. Intended for services that need an InstantSend asset lock proof with minimal delay.

The response is `text/event-stream`:

```
event: islock
data: {"txid":"...","instantLock":"..."}
```

`instantLock` is the raw ISLOCK hex. The stream closes after sending it.

- `event: timeout` with `data: {}` means no lock arrived within 60 seconds; the client may reconnect.
- A `: heartbeat` comment is sent every 15 seconds to keep the connection alive through proxies.

On connect the API subscribes to the live feed

**Response `400`** — invalid transaction hash.

**Response `406`** — the client explicitly refuses `text/event-stream`.

---

### GET /transactions/height/:height

Returns a paginated list of transactions for a specific block height.

**Path Parameters**

| Parameter | Type    | Constraints  | Description   |
|-----------|---------|--------------|---------------|
| `height`  | integer | minimum: 1   | Block height  |

**Query Parameters:** [Pagination](#pagination-query-parameters)

**Response `200`**

```json
{
  "resultSet": [
    {
      "hash": "abcdef1234...",
      "type": "CLASSIC",
      "blockHeight": 100000,
      "blockHash": "000000000000abcd1234...",
      "amount": "100000000",
      "version": 3,
      "vIn": [...],
      "vOut": [...],
      "confirmations": 10,
      "instantLock": "0102375e...d571d32a0a",
      "chainLocked": true,
      "coinjoin": false,
      "multisig": false,
      "extraPayload": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 5
  }
}
```

**Response `400`** — `"Invalid height"`

---

### GET /addresses

Returns a paginated list of addresses.

**Query Parameters:** [Pagination](#pagination-query-parameters)

**Response `200`**

```json
{
  "resultSet": [
    {
      "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
      "firstSeenBlock": 1000,
      "firstSeenTx": "abcdef1234...",
      "lastSeenBlock": 100000,
      "lastSeenTx": "fedcba4321..."
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 200
  }
}
```

#### Address Object

| Field            | Type   | Description                                   |
|------------------|--------|-----------------------------------------------|
| `address`        | string | Dash address                                  |
| `firstSeenBlock` | number | Block height where address was first seen     |
| `firstSeenTx`    | string | Transaction hash where address was first seen |
| `lastSeenBlock`  | number | Block height where address was last seen     |
| `lastSeenTx`     | string | Transaction hash where address was last seen  |

---

### GET /address/:address

Returns a single address with aggregated balance and activity stats.

**Path Parameters**

| Parameter | Type   | Constraints                              | Description  |
|-----------|--------|------------------------------------------|--------------|
| `address` | string | length 33–35, alphanumeric (`[0-9A-Za-z]`) | Dash address |

**Response `200`**

```json
{
  "address": "XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At",
  "firstSeenBlock": "0000000000000011c157d5c2bcea7a435370f6675b306f34c1b6084df32ce4c0",
  "firstSeenBlockTimestamp": "2026-04-24T15:30:24.000Z",
  "firstSeenTx": "c895cb8dbc81821c2ae5d79b4697527d9e8c4ae84e568adaa768f84fb9db094f",
  "lastSeenBlock": "0000000000000011c157d5c2bcea7a435370f6675b306f34c1b6084df32ce4c0",
  "lastSeenBlockTimestamp": "2026-04-24T15:30:24.000Z",
  "lastSeenTx": "c895cb8dbc81821c2ae5d79b4697527d9e8c4ae84e568adaa768f84fb9db094f",
  "txCount": 2,
  "received": "950718575",
  "sent": "950718575",
  "balance": "0"
}
```

#### Address Detail Object

| Field            | Type           | Description                                                            |
|------------------|----------------|------------------------------------------------------------------------|
| `address`        | string         | Dash address                                                           |
| `firstSeenBlock` | string \| null | Hash of the block where address was first seen                         |
| `firstSeenTx`    | string \| null | Hash of the transaction where address was first seen                   |
| `lastSeenBlock`  | string \| null | Hash of the block where address was last seen                          |
| `lastSeenTx`     | string \| null | Hash of the transaction where address was last seen                    |
| `txCount`        | string         | Total number of transactions involving this address (inputs + outputs) |
| `received`       | string         | Total value received in duffs                                          |
| `sent`           | string         | Total value sent in duffs                                              |
| `balance`        | string         | Current balance in duffs (`received - sent`)                           |

> Numeric stats are returned as strings to preserve precision for large values.

**Response `404`** — `"Address not found"`

---

### GET /addresses/info

Returns balance and transaction count for up to 100 addresses in one call.

**Query Parameters**

| Parameter   | Type   | Constraints                                             | Description                          |
|-------------|--------|---------------------------------------------------------|--------------------------------------|
| `addresses` | string | 1–100 addresses, comma-separated, each length 33–35 alphanumeric (`[0-9A-Za-z]`) | Addresses to look up. Required. |

```
GET /addresses/info?addresses=XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At,XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw
```

**Response `200`**

```json
[
  {
    "address": "XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At",
    "balance": "950718575",
    "txCount": 2
  },
  {
    "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
    "balance": "0",
    "txCount": 0
  }
]
```

#### Address Info Object

| Field     | Type   | Description                                              |
|-----------|--------|----------------------------------------------------------|
| `address` | string | Dash address                                             |
| `balance` | string | Current balance in duffs                                 |
| `txCount` | number | Total number of transactions involving this address       |

Entries come back in the order they were requested, one per requested address — a
repeated address yields a repeated entry. Addresses absent from the index have
never appeared on chain, so they return `"0"` and `0` rather than being skipped;
there is no `404` for this endpoint.

Unlike [`GET /address/:address`](#get-addressaddress) this endpoint omits the
first/last-seen fields and `received`/`sent`, which is what lets it serve a
100-address batch: `balance` is summed from the address's unspent outputs and
`txCount` read off the per-address transaction index, instead of aggregating each
address's full history.

**Response `400`** — `addresses` missing, malformed, or over 100 entries.

---

### GET /addresses/payouts

Returns the latest 100 coinbase payouts and a full-history summary for up to 100
addresses in one call. A payout is a block reward output paid to the address:
miner, masternode payee, or treasury. Ordinary transfers are not included — use
[`GET /address/:address/transactions`](#get-addressaddresstransactions) for
those.

**Query Parameters**

| Parameter   | Type   | Constraints                                             | Description            |
|-------------|--------|---------------------------------------------------------|------------------------|
| `addresses` | string | 1–100 addresses, comma-separated, each length 33–35 alphanumeric (`[0-9A-Za-z]`) | Addresses to look up. Required. |

```
GET /addresses/payouts?addresses=XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At,XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw
```

**Response `200`**

```json
[
  {
    "address": "XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At",
    "payouts": [
      {
        "txid": "abcdef1234...",
        "amount": "150000000",
        "timestamp": "2023-01-01T00:00:00.000Z"
      },
      {
        "txid": "0123456789...",
        "amount": "140000000",
        "timestamp": "2022-12-31T00:00:00.000Z"
      }
    ],
    "summary": {
      "payoutCount": 42,
      "totalAmount": "6300000000"
    }
  },
  {
    "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
    "payouts": [],
    "summary": {
      "payoutCount": 0,
      "totalAmount": "0"
    }
  }
]
```

#### Address Payouts Object

| Field     | Type           | Description                                             |
|-----------|----------------|---------------------------------------------------------|
| `address` | string         | Dash address                                            |
| `payouts` | Payout[]       | Latest 100 payouts, newest first                        |
| `summary` | PayoutSummary  | Totals over the address's entire payout history         |

#### Payout Object

| Field       | Type   | Description                                  |
|-------------|--------|----------------------------------------------|
| `txid`      | string | Hash of the coinbase transaction             |
| `amount`    | string | Payout value in duffs                        |
| `timestamp` | string | Block timestamp (ISO 8601)                   |

#### Payout Summary Object

| Field         | Type   | Description                                      |
|---------------|--------|--------------------------------------------------|
| `payoutCount` | number | Total number of payouts, all time                |
| `totalAmount` | string | Sum of all payouts in duffs, all time            |

Entries come back in the order they were requested, one per requested address — a
repeated address yields a repeated entry. Addresses with no payouts (including
addresses that have never appeared on chain) return an empty `payouts` array and
a zero summary; there is no `404` for this endpoint.

The response is bounded by `addresses × 100`: the endpoint never walks the
address's full history. `summary` is computed from a per-address covering index,
not by joining every historical payout. For a paginated full history instead,
use [`GET /address/:address/transactions`](#get-addressaddresstransactions)
with `transaction_type=COINBASE`.

**Response `400`** — `addresses` missing, malformed, or over 100 entries.

---

### GET /address/:address/payouts

Returns the full coinbase payout history for one address, paginated. Uses the
same precomputed payout index as
[`GET /addresses/payouts`](#get-addressespayouts); the page and the count are
index range scans, so the cost does not grow with the address's history.

**Path Parameters**

| Parameter | Type   | Constraints                                | Description  |
|-----------|--------|--------------------------------------------|--------------|
| `address` | string | length 33–35, alphanumeric (`[0-9A-Za-z]`) | Dash address |

**Query Parameters:** [Pagination](#pagination-query-parameters)

`order` defaults to `desc` (newest first) for this endpoint.

```
GET /address/XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At/payouts?page=1&limit=10&order=desc
```

**Response `200`**

```json
{
  "resultSet": [
    {
      "txid": "abcdef1234...",
      "amount": "150000000",
      "timestamp": "2023-01-01T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42
  }
}
```

#### Payout Object

| Field       | Type   | Description                                  |
|-------------|--------|----------------------------------------------|
| `txid`      | string | Hash of the coinbase transaction             |
| `amount`    | string | Payout value in duffs                        |
| `timestamp` | string | Block timestamp (ISO 8601)                   |

Entries are coinbase payouts only (miner, masternode payee, treasury), newest
first by default. Unknown addresses have never appeared on chain and return an
empty `resultSet`; per the standard paginated wrapper, `total` is `-1` when the
page is empty.

**Response `400`** — invalid address, `page`, `limit`, or `order`.

---

### GET /address/:address/transactions

Returns a paginated list of transactions (confirmed and pending) involving the given address — either as input sender or output recipient.

**Path Parameters**

| Parameter | Type   | Constraints                                | Description  |
|-----------|--------|--------------------------------------------|--------------|
| `address` | string | length 33–35, alphanumeric (`[0-9A-Za-z]`) | Dash address |

**Query Parameters:** [Pagination](#pagination-query-parameters), plus optional filter:

| Parameter          | Type   | Constraints                                                                          | Description                                                                                       |
|--------------------|--------|--------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------|
| `transaction_type` | string | one of the [transaction type](#transaction-types) names (e.g. `CLASSIC`, `COINBASE`) | Filter by transaction type. Use `COINBASE` to list only coinbase payouts received by the address  |

**Response `200`**

```json
{
  "resultSet": [
    {
      "hash": "abcdef1234...",
      "type": "CLASSIC",
      "blockHeight": 100000,
      "blockHash": "000000000000abcd1234...",
      "timestamp": "2023-01-01T00:00:00.000Z",
      "amount": "100000000",
      "version": 3,
      "vIn": [...],
      "vOut": [...],
      "confirmations": 10,
      "instantLock": "0102375e...d571d32a0a",
      "chainLocked": true,
      "coinjoin": false,
      "multisig": false,
      "extraPayload": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42
  }
}
```

Entries use the [Transaction Object](#transaction-object) shape. `total` reflects the distinct count of transactions the address appears in. Pending transactions (no block) are included with `blockHeight`, `blockHash`, `timestamp`, and `confirmations` set to `null`.

---

### GET /address/:address/utxo

Returns a paginated list of unspent transaction outputs (UTXOs) for the given address, ordered by amount.

**Path Parameters**

| Parameter | Type   | Constraints                                | Description  |
|-----------|--------|--------------------------------------------|--------------|
| `address` | string | length 33–35, alphanumeric (`[0-9A-Za-z]`) | Dash address |

**Query Parameters:** [Pagination](#pagination-query-parameters). `order` sorts by UTXO amount (`asc`/`desc`).

**Response `200`**

```json
{
  "resultSet": [
    {
      "prevTxHash": "abcdef1234...",
      "vOutIndex": 0,
      "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
      "amount": "100000000",
      "scriptPubKeyHex": "76a9141b2a522cc8d42b0be7ceb8db711416794d50c84688ac",
      "blockHeight": 2200000,
      "timestamp": "2024-01-01T00:00:00.000Z",
      "confirmations": 12,
      "sequence": null,
      "scriptSigASM": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 17
  }
}
```

#### UTXO Object

| Field             | Type           | Description                                                                     |
|-------------------|----------------|---------------------------------------------------------------------------------|
| `prevTxHash`      | string \| null | Hash of the transaction holding the unspent output                              |
| `vOutIndex`       | number \| null | Output index within that transaction                                            |
| `address`         | string \| null | Address the output pays                                                         |
| `amount`          | string \| null | Output value in duffs                                                           |
| `scriptPubKeyHex` | string \| null | Raw output script hex — the script that must be signed to spend this UTXO       |
| `blockHeight`     | number \| null | Height of the block containing the output; `null` while it is still unconfirmed |
| `timestamp`       | string \| null | Timestamp of the block                                                          |
| `confirmations`   | number \| null | Confirmations for that block; `null` while unconfirmed                          |
| `sequence`        | number \| null | Always `null`                                                                   |
| `scriptSigASM`    | string \| null | Always `null`                                                                   |

`sequence` and `scriptSigASM` belong to inputs, not to unspent outputs. They are
retained, always `null`, so clients written against the previous VIn-shaped
response keep working.

Unconfirmed outputs are included, so a wallet sees its own change before it is
mined: those carry `blockHeight` and `confirmations` of `null`. An output spent by
a mempool transaction leaves the set immediately, so the same coins are never
counted twice across an unconfirmed chain. Balances derived from this set —
[`GET /addresses/info`](#get-addressesinfo) and
[`GET /addresses/rich-list`](#get-addressesrich-list) — therefore include
unconfirmed value.

---

### GET /addresses/utxo

Returns every unspent output held by up to 100 addresses, as one flat array. Serves
HD wallets that spend across a whole address set in a single call.

**Query Parameters**

| Parameter   | Type   | Constraints                                             | Description                          |
|-------------|--------|---------------------------------------------------------|--------------------------------------|
| `addresses` | string | 1–100 addresses, comma-separated, each length 33–35 alphanumeric (`[0-9A-Za-z]`) | Addresses to look up. Required. |

```
GET /addresses/utxo?addresses=XwykuvxKBWT2dGN2Q9Y4Dqwo5riyf3C2At,XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw
```

**Response `200`**

```json
[
  {
    "prevTxHash": "abcdef1234...",
    "vOutIndex": 0,
    "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
    "amount": "100000000",
    "scriptPubKeyHex": "76a9141b2a522cc8d42b0be7ceb8db711416794d50c84688ac",
    "blockHeight": 2200000,
    "timestamp": "2024-01-01T00:00:00.000Z",
    "confirmations": 12,
    "sequence": null,
    "scriptSigASM": null
  }
]
```

Entries use the [UTXO Object](#utxo-object) shape and are grouped by address, largest
amount first within each address. The response is **not paginated** — a wallet
building a spend needs the complete set — so an address set holding a very large
number of UTXOs produces a correspondingly large response.

Addresses with no unspent outputs contribute no entries, so the array may be
shorter than the request or empty; unlike
[`GET /addresses/info`](#get-addressesinfo) there is no zero-filled placeholder.

**Response `400`** — `addresses` missing, malformed, or over 100 entries.

---

### GET /addresses/rich-list

Returns a paginated rich-list view: addresses sorted by current UTXO balance, each annotated with the share of total chain supply they hold. Backed by a materialized view (`address_balances`) refreshed by the indexer every block, so values lag the chain tip by at most one block.

**Query Parameters:** [Pagination](#pagination-query-parameters). Use `order=desc` to get the largest holders first (the rich-list view).

**Response `200`**

```json
{
  "resultSet": [
    {
      "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
      "balance": "543210000000000",
      "concentration": "5.123456789012"
    },
    {
      "address": "XfooBar...",
      "balance": "100000000000",
      "concentration": "0.000943217650"
    },
    {
      "address": "others",
      "balance": "<remaining duffs>",
      "concentration": "<remaining percent>"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1234567
  },
  "utxoSummary": {
    "height": 1584890,
    "blockHash": "000000c2db0f69ed56ee4af53fc2db87b0f4a7efbc4ba0b1b42c2979036cc88b",
    "outputCount": 964539,
    "totalAmountDuffs": "2360213033516459"
  }
}
```

`utxoSummary` is the Dash Core `gettxoutsetinfo` snapshot used for `concentration`: the block it was taken at, the number of unspent outputs, and their total in duffs.

#### Address Balance Object

| Field           | Type           | Description                                                                                          |
|-----------------|----------------|------------------------------------------------------------------------------------------------------|
| `address`       | string \| null | Dash address, or the literal `"others"` for the aggregate row (see below)                            |
| `balance`       | string \| null | UTXO balance in duffs (1 DASH = 10⁸ duffs)                                                           |
| `concentration` | string \| null | Share of total chain supply held by this address, in percent. Fixed-decimal string with 12 decimals. |

**The `"others"` row.** The last entry in `resultSet` is always a synthetic row with `address: "others"` representing every address *not* on the current page. Its `balance` is `chain_supply_in_duffs − sum(balances on this page)` and its `concentration` is the matching percentage. As a result, the page is constructed so that the displayed rows + `"others"` sum to 100% of supply. `pagination.limit` reflects the requested limit; under the hood the DAO is queried with `limit − 1` to leave room for the `"others"` row.

**Sources & freshness.**
- `address`/`balance` come from the `address_balances` materialized view (UTXO sums grouped by address). The indexer refreshes it `CONCURRENTLY` after every live block.
- `concentration` is computed against the chain's total UTXO supply returned by Dash Core's `gettxoutsetinfo` RPC. That call is expensive (full chainstate scan) so the API caches it for 30 minutes; concentration values can therefore lag the chain tip by up to that long.
- `pagination.total` is `pg_class.reltuples` for the matview — an approximate row count, not exact.

**Caveats.**
- These are *address*-level shares, not *holder*-level. HD wallets spread one user across many addresses (understates concentration); exchange omnibus addresses pool many users into one (overstates concentration).
- Because the supply denominator comes from RPC (which counts UTXOs that have no parseable address — OP_RETURN, multisig, etc.) and the matview filters those out, the per-address numerators slightly underrepresent total chain supply. The `"others"` row absorbs this gap, so the page still sums to 100%.

---

### GET /addresses/chart

Returns the number of addresses that appeared on the network for the first time in each bucket, and the running total of unique addresses. Built from the hourly rollup, so buckets have hour resolution. Defaults to the last 30 days.

**Query Parameters**

| Parameter         | Type   | Default                | Constraints          | Description                                                                               |
|-------------------|--------|------------------------|----------------------|-------------------------------------------------------------------------------------------|
| `timestamp_start` | string | 30 days ago (ISO 8601) |                      | Start of the time range                                                                   |
| `timestamp_end`   | string | now (ISO 8601)         |                      | End of the time range                                                                     |
| `intervals_count` | number | auto                   | minimum: 2, max: 100 | Number of buckets. When omitted, interval is chosen automatically via `calculateInterval` |

**Response `200`**

```json
[
  {
    "timestamp": "2026-10-05T00:00:00.000Z",
    "data": { "newAddresses": 763, "totalAddresses": 112798 }
  }
]
```

| Field                 | Type   | Description                                          |
|-----------------------|--------|------------------------------------------------------|
| `timestamp`           | string | ISO 8601 start of the bucket                         |
| `data.newAddresses`   | number | Addresses first seen in a block inside the bucket    |
| `data.totalAddresses` | number | Unique addresses up to the end of the bucket         |

**Response `400`**

```json
{ "error": "start timestamp cannot be more than end timestamp" }
```

---

### GET /addresses/activity

Returns a paginated ranking of the most active addresses within a time window: addresses sorted by the number of transactions they appeared in, on either the input or the output side. A transaction is counted once per address even when the address occurs on both sides.

**Query Parameters:** [Pagination](#pagination-query-parameters) plus a time interval:

| Parameter         | Type   | Default                 | Description             |
|-------------------|--------|-------------------------|-------------------------|
| `timestamp_start` | string | 24 hours ago (ISO 8601) | Start of the time range |
| `timestamp_end`   | string | now (ISO 8601)          | End of the time range   |

`order=desc` (default) returns the most active addresses first. Ties are broken by internal address id, so pagination is deterministic.

**Response `200`**

```json
{
  "resultSet": [
    {
      "address": "XmZQkfLtk3xLtbBMenTdaZMxsUBYAsRz1o",
      "firstSeenBlock": null,
      "firstSeenBlockTimestamp": null,
      "firstSeenTx": null,
      "lastSeenBlock": null,
      "lastSeenBlockTimestamp": null,
      "lastSeenTx": null,
      "txCount": 132952,
      "received": null,
      "sent": null,
      "balance": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 570622
  }
}
```

| Field     | Type   | Description                                                  |
|-----------|--------|--------------------------------------------------------------|
| `address` | string | Dash address                                                 |
| `txCount` | number | Transactions the address appeared in within the window      |

Entries are Address objects with only `address` and `txCount` populated; all other fields are `null` for this endpoint. `pagination.total` is the number of distinct addresses in the ranking (see precision notes below).

**Response `400`**

```json
{ "error": "start timestamp cannot be more than end timestamp" }
```

**Sources & precision.** The ranking is composed from tiered sources depending on the window length, so long windows stay fast. The window is split as:

```
start ─live─ midnight ─daily─ Monday ─weekly─ Monday ─daily─ midnight ─live─ end
```

| Window  | Sources                                                                                       | Precision                  |
|---------|-----------------------------------------------------------------------------------------------|----------------------------|
| ≤ 3d    | Live query over `tx_inputs`/`tx_outputs`                                                      | Exact to the timestamp     |
| 3d – 8d | Daily rollup (`address_activity`) for whole days + live queries for the partial edge days     | Exact edges, see threshold |
| > 8d    | Weekly rollup (`address_activity_weekly`) for whole ISO weeks + daily rollup + live edge days | Exact edges, see threshold |

The rollup tables are maintained incrementally by the indexer in the same database transaction as each block, so they are current to the chain tip.

**Activity thresholds.** For speed, low-activity rollup rows are excluded from long-window rankings: daily rows with `tx_count ≤ 2` and weekly rows with `tx_count ≤ 10` (see `ADDRESSES_ACTIVITY_DAILY_MIN_TX_COUNT` / `ADDRESSES_ACTIVITY_WEEKLY_MIN_TX_COUNT` in `src/constants.ts`, floors tied to partial indexes). Consequences:

- Addresses below the thresholds in every bucket are missing from the ranking entirely, and `pagination.total` therefore undercounts the true number of active addresses — treat it as the size of the *ranked* set, not an exact "active addresses" statistic.
- Ranked addresses can be slightly undercounted when some of their days/weeks fall below the thresholds. For genuinely active addresses (the top of the list) the numbers are effectively exact.
- Windows ≤ 3d have no thresholds and are fully exact.

---

### POST /xpub

Returns wallet-level totals for an extended public key.

**Body**

| Field       | Type    | Default | Constraints               | Description                                    |
|-------------|---------|---------|---------------------------|------------------------------------------------|
| `xpub`      | string  | —       | 100–120 base58 characters | Account-level extended public key. Required.   |
| `gap_limit` | integer | `20`    | minimum: 1, max: 100      | Consecutive unused addresses that end the scan |

```
POST /xpub
{"xpub": "xpub6BsfY2wEzaDJgpVLusVdovnt8tv7Boox63S4tDzfCXY9VqEpH75p3qL6ZjevsETM8XGawVsv2QmePCkheHWTUKykjCtnzTs1sfjYsy6R1hf"}
```

**Response `200`**

```json
{
  "balance": "4820046182581",
  "received": "9107800090158",
  "sent": "9218003263407",
  "txCount": 1400,
  "addressCount": 47,
  "usedAddressCount": 6,
  "nextUnused": {
    "receive": 3,
    "change": 2
  }
}
```

#### Xpub Summary Object

| Field              | Type            | Description                                                       |
|--------------------|-----------------|-------------------------------------------------------------------|
| `balance`          | string          | Spendable balance in duffs, summed over the wallet's unspent outputs |
| `received`         | string          | Total received in duffs — see the caveat below                    |
| `sent`             | string          | Total sent in duffs — see the caveat below                        |
| `txCount`          | number          | Distinct transactions involving any wallet address                |
| `addressCount`     | number          | Addresses scanned across both branches                            |
| `usedAddressCount` | number          | Of those, how many have appeared on chain                         |
| `nextUnused`       | object          | First unused index per branch, for handing out a fresh address    |
| `nextUnused.receive` | number \| null | Next unused index on branch 0                                    |
| `nextUnused.change`  | number \| null | Next unused index on branch 1                                    |

`txCount` counts each transaction **once**, even when it touches several of the
wallet's addresses — which is the common case, since a spend usually pays a
recipient and returns change to the same wallet. Summing per-address counts from
[`GET /addresses/info`](#get-addressesinfo) would double-count those.

> **`received` and `sent` include internal transfers.** Every change output
> counts as both received and sent, so a wallet that received 1 DASH and then
> spent it in ten steps reports far more than 1 DASH received. They are gross
> flows across the wallet's addresses, not external inflow and outflow. Use
> `balance` for the wallet's actual holdings.

`balance` is read from the live unspent set and therefore includes unconfirmed
outputs, while `received`/`sent` count confirmed transactions only. They will not
reconcile as `balance = received - sent` while anything is pending.

**Response `400`** — key is malformed, is an extended *private* key, or belongs
to the other network (`"Not a mainnet extended public key"`).

---

### POST /xpub/addresses

Returns the derived addresses and whether each has appeared on chain. Useful for
clients that do not implement derivation themselves, and for showing which
address to hand out next.

**Body**

| Field       | Type    | Default | Constraints               | Description                                    |
|-------------|---------|---------|---------------------------|------------------------------------------------|
| `xpub`      | string  | —       | 100–120 base58 characters | Account-level extended public key. Required.   |
| `gap_limit` | integer | `20`    | minimum: 1, max: 100      | Consecutive unused addresses that end the scan |
| `page`      | integer | `1`     | minimum: 1                | Page number                                    |
| `limit`     | integer | `100`   | minimum: 1, max: 100      | Results per page                               |

```
POST /xpub/addresses
{"xpub": "xpub6BsfY...", "limit": 2}
```

**Response `200`** — [Paginated Response](#paginated-response)

```json
{
  "resultSet": [
    {
      "address": "XcRPV2fziA8rRvkh9ydzjxEd1P3Xe2ZAsT",
      "branch": 0,
      "index": 0,
      "used": true
    },
    {
      "address": "XyhmYjdUor6fVgUjmNvbJ4sztniJ5XzHNL",
      "branch": 0,
      "index": 1,
      "used": false
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 2,
    "total": 47
  }
}
```

#### Xpub Address Object

| Field     | Type    | Description                                                        |
|-----------|---------|--------------------------------------------------------------------|
| `address` | string  | Derived Dash address                                                |
| `branch`  | number  | `0` external (receive) or `1` internal (change)                     |
| `index`   | number  | Address index within the branch                                     |
| `used`    | boolean | Whether the address has appeared on chain                           |

Addresses are returned in scan order: the whole of branch 0, then branch 1. The
list always includes the unused lookahead at the end of each branch — for a
wallet with no history at all that is the entire response, `gap_limit` entries
per branch, all `"used": false`. That is expected, not an error.

**Response `400`** — as [`POST /xpub`](#post-xpub).

---

### POST /xpub/utxo

Returns the wallet's unspent outputs, largest first, so the inputs a wallet
reaches for first when building a spend land on the first page.

**Body**

| Field       | Type    | Default | Constraints               | Description                                    |
|-------------|---------|---------|---------------------------|------------------------------------------------|
| `xpub`      | string  | —       | 100–120 base58 characters | Account-level extended public key. Required.   |
| `gap_limit` | integer | `20`    | minimum: 1, max: 100      | Consecutive unused addresses that end the scan |
| `page`      | integer | `1`     | minimum: 1                | Page number                                    |
| `limit`     | integer | `100`   | minimum: 1, max: 100      | Results per page                               |

```
POST /xpub/utxo
{"xpub": "xpub6BsfY...", "limit": 2}
```

**Response `200`** — [Paginated Response](#paginated-response) of
[UTXO Objects](#utxo-object), each carrying the owning `address` and the
`scriptPubKeyHex` required to sign.

**Response `400`** — as [`POST /xpub`](#post-xpub).

---

### POST /xpub/transactions

Returns the wallet's transaction history, newest first, merged across every
address and deduplicated — a transaction touching several of the wallet's
addresses appears once.

Paged by cursor rather than page number: offsetting into a merged set this wide
would re-read every skipped row for every address on each page.

**Body**

| Field       | Type    | Default | Constraints               | Description                                    |
|-------------|---------|---------|---------------------------|------------------------------------------------|
| `xpub`      | string  | —       | 100–120 base58 characters | Account-level extended public key. Required.   |
| `gap_limit` | integer | `20`    | minimum: 1, max: 100      | Consecutive unused addresses that end the scan |
| `limit`     | integer | `25`    | minimum: 1, max: 100      | Results per page                               |
| `cursor`    | string  | —       | 64 hex characters         | `nextCursor` from the previous page            |

```
POST /xpub/transactions
{"xpub": "xpub6BsfY...", "limit": 25}
{"xpub": "xpub6BsfY...", "limit": 25, "cursor": "9cdf16d29c57f363427e622967720890acb6e0afa12685985763fe7fb628d17a"}
```

**Response `200`** — [Cursor Response](#cursor-response) of
[Transaction Objects](#transaction-object)

The cursor is the **hash of the last transaction on the page**, not an opaque
token — a client can construct it from the last row it received. Using the hash
rather than an internal row id means a cursor stays valid across a reindex.

Ordering is by block height descending, and within a block, later transactions first.

**Response `400`** — as [`POST /xpub`](#post-xpub), or the cursor does
not name a confirmed transaction (`"Unknown cursor transaction …"`). A cursor
that no longer resolves fails loudly rather than silently returning the wrong
page.

---

### GET /transactions/chart

Returns a time series of transaction counts over a configurable time range, with optional running total.

**Query Parameters**

| Parameter         | Type    | Default               | Constraints          | Description                                                                                                      |
|-------------------|---------|-----------------------|----------------------|------------------------------------------------------------------------------------------------------------------|
| `timestamp_start` | string  | 1 hour ago (ISO 8601) |                      | Start of the time range                                                                                          |
| `timestamp_end`   | string  | now (ISO 8601)        |                      | End of the time range                                                                                            |
| `intervals_count` | number  | auto                  | minimum: 2, max: 100 | Number of buckets. When omitted, interval is chosen automatically via `calculateInterval`                        |
| `running_total`   | boolean | `false`               |                      | When `true`, each bucket's `count` is the cumulative total from `timestamp_start` through the end of that bucket |

**Response `200`**

```json
[
  {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "data": { "count": 142 }
  },
  {
    "timestamp": "2024-01-01T01:00:00.000Z",
    "data": { "count": 98 }
  }
]
```

| Field        | Type   | Description                                                                         |
|--------------|--------|-------------------------------------------------------------------------------------|
| `timestamp`  | string | ISO 8601 start of the bucket                                                        |
| `data.count` | number | Number of transactions in the bucket, or cumulative total if `running_total=true`   |

> Buckets with zero transactions are included with `count: 0`.

> Buckets are `[start, end)` by block timestamp, the same as [`/transactions/stats`](#get-transactionsstats). When the range is not a multiple of the interval, the last bucket is shorter and ends at `timestamp_end`.

**Response `400`**

```json
{ "message": "start timestamp cannot be more than end timestamp" }
```

---

### GET /transactions/stats

Returns counts, fees and CoinJoin volume of confirmed transactions over `[timestamp_start, timestamp_end)` by block timestamp. Defaults to the last 24 hours when no range is supplied.

**Query Parameters**

| Parameter         | Type   | Default                 | Description             |
|-------------------|--------|-------------------------|-------------------------|
| `timestamp_start` | string | 24 hours ago (ISO 8601) | Start of the time range |
| `timestamp_end`   | string | now (ISO 8601)          | End of the time range   |

**Categories:**

- **Special** — `type > 0` (Dash special transactions: ProRegTx, ProUpServTx, etc.)
- **CoinJoin** — `coinjoin = TRUE`
- **Multisig** — `multisig = TRUE` (bare multisig outputs or P2SH-wrapped multisig redeem scripts)
- **Normal** — `type = 0 AND coinjoin = FALSE AND multisig = FALSE`

Categories can overlap (a special transaction can also be CoinJoin or multisig), so `total` is counted on its own and is not their sum.

Pending (mempool) transactions are excluded. Coinbase transactions are included (special since DIP3).

**Response `200`**

```json
{
  "total": 1362,
  "special": 5,
  "coinjoin": 123,
  "multisig": 0,
  "normal": 1234,
  "fees": 45359,
  "averageFee": 232,
  "coinjoinAmount": 8000080000
}
```

| Field            | Type           | Description                                                                                         |
|------------------|----------------|-----------------------------------------------------------------------------------------------------|
| `total`          | number \| null | Confirmed transactions in the range                                                                 |
| `special`        | number \| null | Confirmed special transactions (`type > 0`) in the range                                            |
| `coinjoin`       | number \| null | Confirmed CoinJoin transactions in the range                                                        |
| `multisig`       | number \| null | Confirmed multisig transactions in the range                                                        |
| `normal`         | number \| null | Confirmed transactions that are none of the above in the range                                      |
| `fees`           | number \| null | Sum of transaction fees in duffs. AssetUnlock fees are read from the payload                        |
| `averageFee`     | number \| null | `fees` divided by the number of fee-paying transactions, in duffs. `null` if none paid a fee        |
| `coinjoinAmount` | number \| null | Sum of CoinJoin transaction outputs in duffs (mixed volume)                                         |

> All fields are `null` when no rows can be derived (e.g. no indexed blocks). Otherwise counts are `0` or positive integers.

**Response `404`**

```json
{ "error": "stats not available" }
```

Returned when the underlying query yields no result row.

---

### GET /transactions/assetlocks/stats

Returns counts and amounts of confirmed AssetLock (deposit to Platform) and AssetUnlock (withdrawal from Platform) transactions over `[timestamp_start, timestamp_end)` by block timestamp. Defaults to the last 24 hours.

**Query Parameters**

| Parameter         | Type   | Default                 | Description             |
|-------------------|--------|-------------------------|-------------------------|
| `timestamp_start` | string | 24 hours ago (ISO 8601) | Start of the time range |
| `timestamp_end`   | string | now (ISO 8601)          | End of the time range   |

**Response `200`**

```json
{
  "assetLock": { "count": 35, "amount": "2259367476" },
  "assetUnlock": { "count": 69, "amount": "11796092063" }
}
```

| Field                | Type   | Description                                                                  |
|----------------------|--------|------------------------------------------------------------------------------|
| `assetLock.count`    | number | AssetLock transactions in the range                                          |
| `assetLock.amount`   | string | Locked amount in duffs: the AssetLock `OP_RETURN` outputs, change excluded   |
| `assetUnlock.count`  | number | AssetUnlock transactions in the range                                        |
| `assetUnlock.amount` | string | Withdrawn amount in duffs                                                    |

**Response `400`**

```json
{ "error": "start timestamp cannot be more than end timestamp" }
```

---

### GET /supply

Returns the total supply of the indexed network from Dash Core `gettxoutsetinfo`: the sum of all unspent outputs. Same snapshot as `utxoSummary` in `/addresses/rich-list`, cached for 30 minutes.

**Response `200`**

```json
{ "totalSupply": "2360586620005817" }
```

| Field         | Type   | Description           |
|---------------|--------|-----------------------|
| `totalSupply` | string | Total supply in duffs |

---

### GET /search

Searches across blocks, transactions, masternodes, and addresses. Input type is detected automatically.

| Input pattern                            | Queried entities                                            |
|------------------------------------------|-------------------------------------------------------------|
| Pure integer                             | Block by height                                             |
| 64-char hex string                       | Block by hash, transaction by hash, masternode by proTxHash |
| Dash address (`X`, `y`, `7`, `8` prefix) | Address by address                                          |
| Anything else                            | Returns all nulls                                           |

**Query Parameters**

| Parameter | Type   | Constraints     | Description        |
|-----------|--------|-----------------|--------------------|
| `query`   | string | minLength: 1    | Search term        |

**Response `200`**

```json
{
  "block": { "height": 100000, "hash": "000abc...", ... } ,
  "transaction": null,
  "masternode": null,
  "address": null
}
```

Each field is either the matched object (same shape as its individual endpoint) or `null`.

**Response `400`** — Missing or empty `query` parameter

---

### POST /assistant

Answers Dash questions from the bundled documentation index (stable [dashpay/docs](https://github.com/dashpay/docs) release, core docs) and from the explorer's data. Data questions are answered with read-only tools: `activity_series` (time series: transactions, addresses, hash rate, difficulty, fees, CoinJoin, masternodes, peers, UTXO, credit pool, address balance), `chain_stats` (period statistics and current chain state), `list_objects` (blocks, transactions, addresses, rich list, active addresses, masternodes, mempool, block/address/masternode transactions, address UTXOs and payouts), `lookup_object` (block by height/hash, transaction, address, masternode), `peers` (live crawler peers and user agents from Redis) and `governance` (proposals, votes, vote series, budget). Monetary values are served in duffs with ready `*_dash` conversions. Data tool results are cached in Redis (60s) like the controllers, so repeated questions don't re-run heavy queries. Documentation search uses up to two lookups per question and three excerpts per lookup (7500 bytes of excerpt JSON combined), with stemming; supporting excerpts are cited as links to the exact documentation release.

Answers may include a fenced ` ```mermaid ` chart block built from rows retrieved during the request (line/bar up to 100 points, pie up to 12 slices, sankey up to 20 links, flowchart/sequence/timeline up to 12 rows); clients can render it with Mermaid.

When no explorer tool fits (custom aggregates, top-N by count, custom joins), the assistant falls back to `run_sql`: a single read-only `SELECT` (or `WITH ... SELECT`) with `LIMIT 100`. Queries are guarded before they touch data: writes / multiple statements / server-side and DoS functions / `WITH RECURSIVE` / non-trailing-`%` `LIKE` are rejected; the transaction is `READ ONLY` with a 1.5s statement timeout, no parallel workers and bounded `work_mem`; and an `EXPLAIN` cost pre-check rejects plans estimated to run for seconds (large scans/sorts). Rejections return an actionable error so the model can narrow the query. Monetary columns are duffs with ready `*_dash` conversions.

Requires `OPENAI_API_KEY` and `OPENAI_BASE_URL` (any OpenAI-compatible API); optionally `AI_SEARCH_MODEL`. The index is built by `yarn docs` (Docker builds do this automatically) and loaded on first use.

**Body**

| Field     | Type   | Constraints                          | Description                                                        |
|-----------|--------|--------------------------------------|--------------------------------------------------------------------|
| `query`   | string | required, 1–1000 chars               | The question in natural language                                   |
| `history` | array  | optional, max 20 items               | Previous turns in order; each `{ role: "user"\|"assistant", content: string (1–4000 chars) }`. Only final answers belong in history |

**Response `200`**

```json
{ "answer": "InstantSend locks transactions within seconds... [InstantSend / Overview](https://docs.dash.org/en/v24.0.0/docs/core/guide/dash-features-instantsend.html)" }
```

Requests the assistant declines also return `200` with a conversational reply in `answer`.

**Response `400`** — malformed body.

**Response `429`** — rate limit exceeded (12 requests per minute per client IP); retry after the `Retry-After` header.

**Response `500`** — assistant not configured, or the model request failed.

---

### GET /masternodes

Returns a list of masternodes, ordered by `lastPaidBlock`. If neither `page` nor `limit` is supplied, the full set is returned without pagination; otherwise standard pagination is applied (defaults: `page=1`, `limit=10`).

**Query Parameters:** [Pagination](#pagination-query-parameters)

Additional optional filters:

| Parameter            | Type    | Constraints                                        | Description                                                         |
|----------------------|---------|----------------------------------------------------|---------------------------------------------------------------------|
| `status`             | string  | `ENABLED` \| `POSE_BANNED`                         | Filter by masternode status                                         |
| `type`               | string  | `REGULAR` \| `EVO`                                 | Filter by masternode type (case-insensitive at DB level)            |
| `last_paid_before`   | string  | ISO 8601 date-time                                 | Only masternodes whose `lastPaidTime` is strictly before this point |
| `has_penalty`        | boolean |                                                    | `true` → `posPenaltyScore > 0`; `false` → `posPenaltyScore = 0`     |
| `country`            | string  | ISO 3166-1 alpha-2 (e.g. `US`)                     | Filter by GeoIP country code resolved from the masternode address   |
| `owner_address`      | string  | Comma-separated, up to 100 addresses               | Masternodes whose owner address, or any shared-masternode share owner, is in the list |
| `voting_address`     | string  | Comma-separated, up to 100 addresses               | Masternodes with one of these voting addresses                      |
| `collateral_address` | string  | Comma-separated, up to 100 addresses               | Masternodes with one of these collateral addresses                  |
| `pub_key_operator`   | string  | Comma-separated, up to 100 BLS keys (96 hex chars) | Masternodes with one of these operator public keys                  |

The four key filters are combined with OR: a masternode matches if any of its keys is in the corresponding list. Other filters still apply with AND.

**Response `200`**

```json
{
  "resultSet": [
    {
      "proTxHash": "abcdef1234...",
      "address": "1.2.3.4:9999",
      "payee": "XaBC...",
      "status": "ENABLED",
      "type": "Regular",
      "posPenaltyScore": 0,
      "consecutivePayments": 0,
      "lastPaidTime": "2026-05-20T01:59:22.000Z",
      "lastPaidBlock": 1999000,
      "ownerAddress": ["XoBC...", "XsBC..."],
      "shares": [
        {
          "ownerAddress": "XoBC...",
          "amountDuffs": 50000000000,
          "refundAddress": "XrBC...",
          "rewardAddress": "XwBC..."
        },
        {
          "ownerAddress": "XsBC...",
          "amountDuffs": 50000000000,
          "refundAddress": "XrBD...",
          "rewardAddress": "XwBD..."
        }
      ],
      "votingAddress": "XvBC...",
      "collateralAddress": "XcBC...",
      "pubKeyOperator": "abc123...",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z",
      "geoIpInfo": {
        "ipv4": "1.2.3.4",
        "countryCode": "NL",
        "city": "Amsterdam",
        "latitude": 12.3456789101112131,
        "longitude": 12.3456789101112131
      },
      "outpoint": "6ce8545e25d4f03aba1527062d9583ae01827c65b234bd979aca5954c6ae3a59-32",
      "platformNodeId": "6d57707c196e06487d326094c964f258f5b77c35",
      "platformP2PPort": 36656,
      "platformHTTPPort": 1443
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 3800
  }
}
```

#### Masternode Object

| Field                 | Type              | Description                                                       |
|-----------------------|-------------------|-------------------------------------------------------------------|
| `proTxHash`           | string            | Provider transaction hash                                         |
| `address`             | string            | IP address and port                                               |
| `payee`               | string            | Payout address                                                    |
| `status`              | string            | Masternode status (e.g. `ENABLED`)                                |
| `type`                | string            | Masternode type (e.g. `Regular`, `Evo`)                           |
| `posPenaltyScore`     | number            | Proof-of-service penalty score                                    |
| `consecutivePayments` | number            | Number of consecutive payments received                           |
| `lastPaidTime`        | number            | Unix timestamp of last payment                                    |
| `lastPaidBlock`       | number            | Block height of last payment                                      |
| `ownerAddress`        | string \| string[] | Owner address; an array when a shared masternode has several owners |
| `shares`               | MasternodeShare[] | Collateral shares; empty for a regular masternode                 |
| `votingAddress`       | string            | Voting address                                                    |
| `collateralAddress`   | string            | Collateral address                                                |
| `pubKeyOperator`      | string            | Operator public key                                               |
| `createdAt`           | string            | ISO 8601 timestamp when first indexed                             |
| `updatedAt`           | string            | ISO 8601 timestamp of last update                                 |
| `geoIpInfo`           | GeoIpInfo \| null | Information about node ip with coordinates. Null if ip is \[::]:0 |
| `outpoint`            | string \| null    | Collateral outpoint (`txid-vout`)                                 |
| `platformNodeId`      | string \| null    | Platform node ID. Evo nodes only                                  |
| `platformP2PPort`     | number \| null    | Platform P2P port. Evo nodes only                                 |
| `platformHTTPPort`    | number \| null    | Platform HTTP port. Evo nodes only                                |


### MasternodeShare Object

One participant's collateral contribution to a shared masternode, in the
consensus-significant order of the ProRegTx share table. A shared masternode's
`shares` amounts sum to its collateral.

| Field           | Type           | Description                                      |
|-----------------|----------------|--------------------------------------------------|
| `ownerAddress`  | string         | Share owner address                              |
| `amountDuffs`   | number         | Contribution in duffs (not DASH)                 |
| `refundAddress` | string \| null | Immutable principal refund address               |
| `rewardAddress` | string \| null | Reward address; refund address when not overridden |


### GeoIpInfo Object

| Field       | Type   | Description                                      |
|-------------|--------|--------------------------------------------------|
| ipv4        | string | IPv4 address                                     |
| countryCode | string | Country code in ISO 3166 A-2 (US, GB, KZ, RU...) |
| city        | string | City name                                        |
| latitude    | number | Latitude on global map of ip address             |
| longitude   | number | Longitude on global map of ip address            |

> GeoIP data is derived from the [IP to City Lite database by DB-IP](https://db-ip.com/db/download/ip-to-city-lite), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

---

### GET /masternodes/stats

Returns aggregate counts of masternodes by type and status.

**Response `200`**

```json
{
  "total": 2944,
  "evo": 363,
  "regular": 2581,
  "evoEnabled": 356,
  "evoDisabled": 7,
  "regularEnabled": 1697,
  "regularDisabled": 884,
  "requiredProposalVotes": 312
}
```

| Field                   | Type   | Description                                                                                   |
|-------------------------|--------|-----------------------------------------------------------------------------------------------|
| `total`                 | number | Total number of indexed masternodes                                                           |
| `evo`                   | number | Count of Evo-type masternodes                                                                 |
| `regular`               | number | Count of Regular-type masternodes                                                             |
| `evoEnabled`            | number | Evo masternodes with status `ENABLED`                                                         |
| `evoDisabled`           | number | Evo masternodes not in `ENABLED` status                                                       |
| `regularEnabled`        | number | Regular masternodes with status `ENABLED`                                                     |
| `regularDisabled`       | number | Regular masternodes not in `ENABLED` status                                                   |
| `requiredProposalVotes` | number | Proposal-approval voting-weight threshold: `ceil((regularEnabled + evoEnabled * 4) * 0.1)`    |

---

### GET /masternode/:proTxHash/votes

Returns all current-cycle governance votes cast by a single masternode, aggregated across every active proposal. Resolves the masternode's collateral outpoint via the cached `protx list registered` map, fetches every proposal hash via `gobject list all proposals`, then calls `gobject getcurrentvotes <proposalHash>` for each proposal in parallel and keeps only the rows whose outpoint matches.

**Path Parameters**

| Parameter   | Type   | Constraints                            | Description                            |
|-------------|--------|----------------------------------------|----------------------------------------|
| `proTxHash` | string | 64-char hex (`[A-Za-z0-9]`, length 64) | Masternode ProRegTx hash               |

**Response `200`** — array of votes. Empty array when the proTxHash isn't in the current registered set (revoked / never-registered) or it hasn't voted on anything in the current cycle.

```json
[
  {
    "outpoint": "abcdef1234...-0",
    "proTxHash": "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    "proposalHash": "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    "time": "2026-05-19T11:37:22.402Z",
    "outcome": "yes",
    "signal": "funding"
  }
]
```

Each entry uses the same shape as `ProposalVote` on `/governance/proposal/:hash` (see [there](#get-governanceproposalhash)), with `proposalHash` filled in instead of being implied by the route.

> Cost note: this is a fan-out of N RPC calls (one per active proposal). N is typically 10–50 on mainnet. Each call returns one entry per voting masternode; filtering happens in-process. Total latency is bounded by the slowest individual `getcurrentvotes` call, not the sum.

---

### GET /masternode/:proTxHash/transactions

Returns a paginated list of transactions involving any address tied to the given masternode — its `payee`, `ownerAddress`, `votingAddress`, or `collateralAddress` — either as an input or an output.

**Path Parameters**

| Parameter   | Type   | Constraints                            | Description              |
|-------------|--------|----------------------------------------|--------------------------|
| `proTxHash` | string | 64-char hex (`[A-Za-z0-9]`, length 64) | Masternode ProRegTx hash |

**Query Parameters:** [Pagination](#pagination-query-parameters)

**Response `200`**

```json
{
  "resultSet": [
    {
      "hash": "abcdef1234...",
      "type": "CLASSIC",
      "blockHeight": 100000,
      "blockHash": "000000000000abcd1234...",
      "timestamp": "2023-01-01T00:00:00.000Z",
      "amount": "100000000",
      "version": 3,
      "vIn": [...],
      "vOut": [...],
      "confirmations": 10,
      "instantLock": "0102375e...d571d32a0a",
      "chainLocked": true,
      "coinjoin": false,
      "multisig": false,
      "extraPayload": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42
  }
}
```

Entries use the [Transaction Object](#transaction-object) shape. `total` reflects the distinct count of transactions across all the masternode's addresses.

---

### GET /peers

Returns the P2P network peers discovered by the indexer's crawler, geo-enriched and ordered by `lastSeen`. Pagination is optional: without `limit` the full set is returned in one page, otherwise the set is sliced by `limit` (`page` defaults to `1`).

The crawler performs a breadth-first walk of the network starting from the indexer's configured P2P node, harvesting peer addresses via `getaddr` and probing each for liveness. It runs once when live sync starts and again every `PEER_CRAWL_EVERY_BLOCKS` blocks, overwriting the result set each round. **Every** discovered address is stored — including ones that did not answer — split into two Redis sets (`peers:available` / `peers:unavailable`) and exposed here via the `available` flag.

`available: false` means the crawler could not complete a version handshake with the peer this round (connection refused/timed out, or not reached before the round ended) — a reachability snapshot from the indexer's vantage point, not a definitive "node is down". The version-derived fields (`protocolVersion`, `services`, `userAgent`, `startHeight`) are populated only for available peers.

**Query Parameters:** [Pagination](#pagination-query-parameters)

Additional optional filters:

| Parameter   | Type    | Constraints                    | Description                                                                       |
|-------------|---------|--------------------------------|-----------------------------------------------------------------------------------|
| `available`  | boolean |                                | `true` → reachable peers only; `false` → unreachable only; omitted → both        |
| `country`    | string  | ISO 3166-1 alpha-2 (e.g. `US`) | Filter by GeoIP country code resolved from the peer address                      |
| `user_agent` | string  | `^[A-Za-z0-9\s]+$`, 3–64 chars | Case-insensitive regular expression matched against `userAgent`; peers without a user agent never match |
| `ip`         | string  | IPv4, `^(\d{1,3}\.){3}\d{1,3}$` | Exact match against the peer `host` (port excluded)                             |

**Response `200`**

```json
{
  "resultSet": [
    {
      "address": "1.2.3.4:9999",
      "host": "1.2.3.4",
      "port": 9999,
      "available": true,
      "protocolVersion": 70227,
      "services": 1037,
      "userAgent": "/Dash Core:22.0.0/",
      "startHeight": 1999000,
      "lastSeen": "2026-06-17T11:00:00.000Z",
      "probedAt": "2026-06-17T11:46:00.000Z",
      "geo": {
        "ipv4": "1.2.3.4",
        "countryCode": "NL",
        "city": "Amsterdam",
        "latitude": 12.3456789101112131,
        "longitude": 12.3456789101112131
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 4200
  }
}
```

#### Peer Object

| Field             | Type              | Description                                                                |
|-------------------|-------------------|----------------------------------------------------------------------------|
| `address`         | string            | Peer address as `ip:port`                                                  |
| `host`            | string            | Host portion of `address`                                                  |
| `port`            | number            | Port portion of `address`                                                  |
| `available`       | boolean           | Whether the peer answered a version handshake this crawl round             |
| `protocolVersion` | number \| null    | Advertised protocol version (only when `available`)                        |
| `services`        | number \| null    | Advertised service bits (only when `available`)                            |
| `userAgent`       | string \| null    | Advertised user agent / subversion (only when `available`)                 |
| `startHeight`     | number \| null    | Block height the peer reported at probe time (only when `available`)       |
| `lastSeen`        | string            | ISO 8601 timestamp the gossiping peer last saw this address                |
| `probedAt`        | string            | ISO 8601 timestamp the crawler last probed this address                    |
| `geo`             | GeoIpInfo \| null | GeoIP for the peer host (see [GeoIpInfo](#geoipinfo-object)); null if unresolved |

---

### GET /peers/user-agents

Returns the distinct user agents advertised by the peers of the crawler's latest round, ordered by the number of peers running each of them (most popular first). Pagination is optional: without `limit` the full set is returned in one page, otherwise the set is sliced by `limit` (`page` defaults to `1`).

Only available peers advertise a user agent (see [GET /peers](#get-peers)), so unavailable ones are never counted. Ties on `count` are broken alphabetically by `userAgent`.

**Query Parameters:** [Pagination](#pagination-query-parameters) (`order` defaults to `desc` here — `asc` returns the least used agents first)

**Response `200`**

```json
{
  "resultSet": [
    {
      "userAgent": "/Dash Core:22.0.0/",
      "count": 1420
    },
    {
      "userAgent": "/Dash Core:21.1.1/",
      "count": 310
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 27
  }
}
```

#### Peer User Agent Object

| Field       | Type   | Description                                     |
|-------------|--------|---------------------------------------------------|
| `userAgent` | string | Advertised user agent / subversion              |
| `count`     | number | Number of available peers running this user agent |

---

### GET /price/:currency

Returns the current DASH price for the given currency. Cached for 60 minutes. Falls back to Kraken if CoinGecko is unavailable.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description   |
|------------|--------|--------------------|---------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
{ "usd": 42.5 }
```

```json
{ "btc": 0.00042 }
```

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /price/:currency/chart

Returns DASH price for the past 24 hours, compacted to one point per hour. Cached for 60 minutes. For `usd`, falls back to Kraken if CoinGecko is unavailable. For `btc`, only CoinGecko is used.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description   |
|------------|--------|--------------------|---------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
[
  { "timestamp": 1741305600, "value": 42.31 },
  { "timestamp": 1741309200, "value": 42.58 }
]
```

| Field       | Type   | Description                            |
|-------------|--------|----------------------------------------|
| `timestamp` | number | Hour start as Unix timestamp (seconds) |
| `value`     | number | DASH price in the requested currency   |

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /marketcap/:currency

Returns the current DASH market cap for the given currency. Cached for 60 minutes. Provided by CoinGecko; no fallback available.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description     |
|------------|--------|--------------------|-----------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
{ "usd": 1234567890 }
```

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /marketcap/:currency/chart

Returns DASH market cap for the past 24 hours, compacted to one point per hour. Cached for 60 minutes. Provided by CoinGecko only.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description     |
|------------|--------|--------------------|-----------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
[
  { "timestamp": 1741305600, "value": 1234567890 },
  { "timestamp": 1741309200, "value": 1235000000 }
]
```

| Field       | Type   | Description                            |
|-------------|--------|----------------------------------------|
| `timestamp` | number | Hour start as Unix timestamp (seconds) |
| `value`     | number | Market cap in the requested currency   |

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /volume/:currency

Returns the current DASH 24h trading volume for the given currency. Cached for 60 minutes. Provided by CoinGecko; no fallback available.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description     |
|------------|--------|--------------------|-----------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
{ "usd": 98765432 }
```

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /volume/:currency/chart

Returns DASH trading volume for the past 24 hours, compacted to one point per hour. Cached for 60 minutes. For `usd`, falls back to Kraken if CoinGecko is unavailable. For `btc`, only CoinGecko is used.

**Path Parameters**

| Parameter  | Type   | Constraints        | Description     |
|------------|--------|--------------------|-----------------|
| `currency` | string | `"usd"` or `"btc"` | Target currency |

**Response `200`**

```json
[
  { "timestamp": 1741305600, "value": 98765432 },
  { "timestamp": 1741309200, "value": 97000000 }
]
```

| Field       | Type   | Description                              |
|-------------|--------|------------------------------------------|
| `timestamp` | number | Hour start as Unix timestamp (seconds)   |
| `value`     | number | Trading volume in the requested currency |

**Response `400`** — Invalid currency (not `usd` or `btc`)

---

### GET /governance/proposal/:hash

Returns a single governance proposal by its hash, fetched directly via `gobject get`, plus the full per-vote list from `gobject getcurrentvotes <hash>` on the `votes` field and the proposal's superblock payouts on the `payouts` field. `enoughVotes` is computed against `requiredProposalVotes` from `/masternodes/stats`. `enoughFunds` is not set on this endpoint — that flag depends on global ranking and is only meaningful on the list view.

```json
{
  "dataHex": "7b22656e645f65706f6368223a313738353835313036302c226e616d65223a224443472d4f7065726174696f6e732d4d61792d4a756c792d3236222c227061796d656e745f61646472657373223a22376d5579617537354154793163364c6f5a6547334435376a4b426b523469484a6b45222c227061796d656e745f616d6f756e74223a353139362c2273746172745f65706f6368223a313737353534393134302c2274797065223a312c2275726c223a2268747470733a2f2f7777772e6461736863656e7472616c2e6f72672f702f4443475f4f7065726174696f6e735f4d61795f4a756c795f32303236227d",
  "endEpoch": 1785851060,
  "startEpoch": 1775549140,
  "name": "ProposalExample",
  "paymentAddress": "XgNfgrEB9n6uCY9Pi1hb2foimxPdtiZ4Z2",
  "paymentAmount": 5196,
  "type": 1,
  "url": "https://www.dashcentral.org/p/...",
  "hash": "8e64a3f572ee7151f9c5b7cda5d51979e52e35936ff61a78f50b0dfe9e0e150d",
  "collateralHash": "ac0edf63982a8ccb8ddae45e70d78fab81c0cada02385564d7f9789e76260185",
  "objectType": "Proposal",
  "creationTime": "2026-04-10T19:58:00.000Z",
  "absoluteYesCount": 447,
  "yesCount": 578,
  "noCount": 131,
  "abstainCount": 12,
  "localValidity": true,
  "isValidReason": "",
  "enoughVotes": true,
  "enoughFunds": null,
  "fundingResult": {
    "absoluteYesCount": 447,
    "yesCount": 578,
    "noCount": 131,
    "abstainCount": 12
  },
  "deleteResult": {
    "absoluteYesCount": 0,
    "yesCount": 0,
    "noCount": 0,
    "abstainCount": 0
  },
  "endorsedResult": {
    "absoluteYesCount": 0,
    "yesCount": 0,
    "noCount": 0,
    "abstainCount": 0
  },
  "votes": [
    {
      "outpoint": "6fa3098d0a220075f15012f85673ccf611dd1df7a43b449e5b9c0480f69ea100-1",
      "proTxHash": "d1ebf1f5be1af16a40d79bea6520a0f17c654fd2c1519dfac024ba3b5eadf38e",
      "time": "2026-05-25T10:58:45.000Z",
      "outcome": "no",
      "signal": "funding"
    }
  ],
  "payouts": [
    {
      "height": 2131184,
      "timestamp": "2026-05-01T00:00:00.000Z",
      "amount": 5196,
      "txid": "d3b5e540f6c7404eb725763bc301ea2d7a5ca4edd724bf3cb533c494614a1f75"
    }
  ]
}
```

Each entry of `votes` is parsed from the Core string `"<masternode-outpoint>:<unix-time>:<outcome>:<signal>"`. The outpoint is resolved to `proTxHash` via a cached `protx list registered` lookup (5-minute TTL); if a vote's outpoint isn't in the current registered set (e.g. revoked/banned MN), `proTxHash` is `null`. The `proposalHash` field is omitted here — every vote belongs to the proposal in the root `hash` — and is only populated on [`/masternode/:proTxHash/votes`](#get-masternodeprotxhashvotes).

| Field       | Type           | Description                                                       |
|-------------|----------------|-------------------------------------------------------------------|
| `outpoint`  | string         | Masternode collateral outpoint as `txid-vout`                     |
| `proTxHash` | string \| null | ProRegTx hash of the voting masternode (when resolvable)          |
| `time`      | string         | ISO 8601 timestamp when the vote was cast                         |
| `outcome`   | string         | How the masternode voted: `"yes"`, `"no"`, or `"abstain"`         |
| `signal`    | string         | Which question the vote answers: `"funding"`, `"valid"`, `"delete"`, or `"endorsed"` |

Each vote carries a **signal** (which question it answers) and an **outcome** (`yes`/`no`/`abstain`). Core tallies each signal separately, and `gobject get` returns one result block per signal — `fundingResult`, `deleteResult`, and `endorsedResult`:

| Block            | Signal     | Meaning                                                                                                                                                                            |
|------------------|------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `fundingResult`  | `funding`  | Whether this proposal should be **paid** from the superblock budget. The decisive tally for proposals — its `absoluteYesCount` is what's compared against the funding threshold (`requiredProposalVotes`). The root-level `absoluteYesCount`/`yesCount`/`noCount`/`abstainCount` mirror this block. |
| `deleteResult`   | `delete`   | Whether masternodes want the object **removed** from the governance list.                                                                                                          |
| `endorsedResult` | `endorsed` | Watchdog/sentinel **endorsement** signal. Effectively unused on modern networks (near-always zeros).                                                                              |

Each block is a [VoteResult Object](#voteresult-object): `{ absoluteYesCount (= yesCount − noCount), yesCount, noCount, abstainCount }`.

`payouts` lists the proposal's already-made superblock payouts, oldest first. A payout is a coinbase output on a superblock paying the proposal's `paymentAddress` exactly its `paymentAmount` after the proposal was created. Core prunes the trigger that pairs each payment with its proposal hash, so the API reconstructs the match from the payment address, amount and creation time.

| Field       | Type   | Description                                       |
|-------------|--------|---------------------------------------------------|
| `height`    | number | Superblock height                                 |
| `timestamp` | string | Block timestamp (ISO 8601)                        |
| `amount`    | number | Paid amount in DASH                               |
| `txid`      | string | Hash of the coinbase transaction                  |

Non-proposal objects and proposals without a payment address, amount or creation time get an empty array. The field is present only on the single-proposal endpoint.

**Path Parameters**

| Parameter | Type   | Constraints                                | Description             |
|-----------|--------|--------------------------------------------|-------------------------|
| `hash`    | string | 64-char hex (`[A-Za-z0-9]`, length 64)     | Governance object hash  |

**Response `200`** — single [Governance Proposal Object](#governance-proposal-object).

**Response `404`** — Proposal not found.

---

### GET /governance/proposal/:hash/votes/chart

Returns a time series of a proposal's **funding** votes, bucketed by the time each vote was cast, with optional running total. Used to render the vote-over-time chart on the proposal page.

Unlike `/governance/proposal/:hash` (which fans out to `gobject getcurrentvotes` live), this endpoint reads the indexer's cached vote set from Redis (`dao:votes:<hash>`). That cache is **current-cycle only** — it is dropped and rebuilt when the chain crosses a superblock boundary — so the series covers votes for the proposal's current superblock cycle, not its full history.

Only votes whose signal is `funding` are counted; `valid` / `delete` / `endorsed` signals are ignored. Within each bucket, votes are tallied by outcome into `yes` / `no` / `abstain` counts.

**Path Parameters**

| Parameter | Type   | Constraints                            | Description            |
|-----------|--------|----------------------------------------|------------------------|
| `hash`    | string | 64-char hex (`[A-Za-z0-9]`, length 64) | Governance object hash |

**Query Parameters**

| Parameter         | Type    | Default               | Constraints          | Description                                                                                                          |
|-------------------|---------|-----------------------|----------------------|----------------------------------------------------------------------------------------------------------------------|
| `timestamp_start` | string  | 1 hour ago (ISO 8601) |                      | Start of the time range                                                                                              |
| `timestamp_end`   | string  | now (ISO 8601)        |                      | End of the time range                                                                                               |
| `intervals_count` | number  | auto                  | minimum: 2, max: 100 | Number of equal buckets. When omitted, the bucket width is chosen automatically via `calculateInterval`             |
| `running_total`   | boolean | `false`               |                      | When `true`, each bucket's counts are the cumulative totals from `timestamp_start` through the end of that bucket   |

A vote falls in a bucket when `from < vote_time <= to`. `timestamp` is the bucket's **start** (`from`).

**Response `200`**

```json
[
  {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "data": { "yes": 12, "no": 3, "abstain": 1 }
  },
  {
    "timestamp": "2024-01-01T01:00:00.000Z",
    "data": { "yes": 5, "no": 0, "abstain": 0 }
  }
]
```

| Field           | Type   | Description                                                                                  |
|-----------------|--------|----------------------------------------------------------------------------------------------|
| `timestamp`     | string | ISO 8601 start of the bucket                                                                 |
| `data.yes`      | number | Funding `yes` votes in the bucket, or cumulative total if `running_total=true`               |
| `data.no`       | number | Funding `no` votes in the bucket, or cumulative total if `running_total=true`                |
| `data.abstain`  | number | Funding `abstain` votes in the bucket, or cumulative total if `running_total=true`           |

> Empty buckets are included with all counts `0`. A proposal hash with no cached funding votes returns a series of all-zero buckets (not a `404`).

**Response `400`**

```json
{ "error": "start timestamp cannot be more than end timestamp" }
```

---

### POST /governance/proposal/:hash/vote

Relays a **pre-signed funding vote** to the Dash network. No private key reaches the API: the caller signs the vote with the masternode's voting key (`keyIdVoting`) and submits only the base64 signature. The API calls Dash Core `voteraw`, which verifies the signature against the masternode's registered voting key before relaying.

Only `funding` votes on proposals are relayed — the only signal signed by the voting key. `valid` / `delete` / `endorsed` votes are signed with the operator BLS key and are not relayed by this endpoint.

The caller supplies the masternode collateral outpoint directly (`collateralTxId` + `collateralIndex`), so no masternode lookup is needed. It is the same `txid-vout` shown on the masternode page.

**Path Parameters**

| Parameter | Type   | Constraints                            | Description            |
|-----------|--------|----------------------------------------|------------------------|
| `hash`    | string | 64-char hex (`[A-Za-z0-9]`, length 64) | Governance object hash |

**Body**

| Field             | Type    | Description                                                        |
|-------------------|---------|--------------------------------------------------------------------|
| `collateralTxId`  | string  | Collateral transaction hash of the voting masternode               |
| `collateralIndex` | integer | Collateral output index                                            |
| `outcome`         | string  | `"yes"`, `"no"` or `"abstain"`                                     |
| `time`            | integer | Unix timestamp (seconds) the vote was signed for                    |
| `signature`       | string  | 65-byte compact ECDSA signature by the masternode voting key, base64 |

**Signing the vote.** The signed message is:

```
<collateralTxid>-<collateralIndex>|<proposalHash>|1|<outcomeCode>|<time>
```

`1` is the funding signal; `<outcomeCode>` is `1` for yes, `2` for no and `3` for abstain. On **mainnet**, sign it with Dash message signing (the message prefix is `DarkCoin Signed Message:\n`). On **testnet**, sign `SHA256d` of the vote serialization instead: outpoint, parent hash, outcome (`int32` LE), signal (`int32` LE), time (`int64` LE). Both produce a 65-byte compact signature; send it base64-encoded.

**Response `200`**

```json
{ "result": "Voted successfully" }
```

**Response `400`** — malformed body, or Core rejected the vote (invalid signature, unknown proposal, unknown masternode, or a vote change inside Core's one-hour per-masternode window).

**Response `503`** — the API's Dash Core node is unavailable.

---

### GET /governance/proposals

Returns a list of governance proposals from Dash Core RPC.

**Query Parameters**

| Parameter      | Type   | Default | Constraints                                                      | Description                                                                                                                  |
|----------------|--------|---------|------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------|
| `proposalType` | string | `null`  | `"valid"`, `"funding"`, `"delete"`, `"endorsed"`, `"all"`        | Filter proposals by signal type                                                                                              |
| `order_by`     | string | `null`  | `"creation_time"`, `"name"`, `"votes"`, `"payment_amount"`       | Sort key. `votes` sorts by net yes-no (`yesCount - noCount`). When omitted, proposals are returned in RPC-provided order.    |
| `order`        | string | `"asc"` | `"asc"`, `"desc"`                                                | Sort direction (only applied when `order_by` is set)                                                                         |

**Response `200`**

```json
[
  {
    "dataHex": "5b5b2270726f706f73616c222c...",
    "endEpoch": 1776307317,
    "startEpoch": 1773258297,
    "name": "proposal-name",
    "paymentAddress": "XgNfgrEB9n6uCY9Pi1hb2foimxPdtiZ4Z2",
    "paymentAmount": 250,
    "type": 1,
    "url": "https://www.dashcentral.org/p/proposal-name",
    "hash": "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    "collateralHash": "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    "objectType": "Proposal",
    "creationTime": "2024-01-01T00:00:00.000Z",
    "absoluteYesCount": 150,
    "yesCount": 200,
    "noCount": 50,
    "abstainCount": 10,
    "localValidity": true,
    "isValidReason": "",
    "enoughVotes": true,
    "enoughFunds": true,
    "fundingResult": null,
    "deleteResult": null,
    "endorsedResult": null
  }
]
```

#### Governance Proposal Object

| Field               | Type         | Description                                                                                                               |
|---------------------|--------------|---------------------------------------------------------------------------------------------------------------------------|
| `dataHex`           | string       | Raw governance object payload as a hex string                                                                             |
| `endEpoch`          | number       | Unix timestamp of the proposal end date                                                                                   |
| `startEpoch`        | number       | Unix timestamp of the proposal start date                                                                                 |
| `name`              | string       | Proposal name                                                                                                            |
| `paymentAddress`    | string       | Dash address to receive payment if funded                                                                                |
| `paymentAmount`     | number       | Requested payment amount in Dash                                                                                         |
| `type`              | number       | Proposal type identifier                                                                                                |
| `url`               | string       | URL with proposal details                                                                                              |
| `hash`              | string       | Hash of this governance object (64-char hex)                                                                              |
| `collateralHash`    | string       | Hash of the collateral payment transaction (64-char hex)                                                                  |
| `objectType`        | string       | Object type name: `"Unknown"`, `"Proposal"`, or `"Trigger"`                                                               |
| `creationTime`      | string       | ISO 8601 timestamp of object creation                                                                                     |
| `absoluteYesCount`  | number       | Number of Yes votes minus number of No votes (mirrors `fundingResult`)                                                    |
| `yesCount`          | number       | Number of Yes votes                                                                                                       |
| `noCount`           | number       | Number of No votes                                                                                                        |
| `abstainCount`      | number       | Number of Abstain votes                                                                                                   |
| `localValidity`     | boolean      | Whether the queried node currently deems the object valid (well-formed, collateral confirmed). Node-local — can differ between nodes or flap right after submission |
| `isValidReason`     | string       | Reason the object is invalid; empty string when `localValidity` is `true`                                                 |
| `enoughVotes`       | boolean      | `true` when `absoluteYesCount >= requiredProposalVotes` (the masternode-weighted 10% threshold from `/masternodes/stats`) |
| `enoughFunds`       | boolean      | `true` when the proposal fits in the next superblock budget                                                               |
| `fundingResult`     | VoteResult   | Vote tally on the **funding** signal — whether the proposal should be paid from the superblock budget. Decisive tally for proposals; only populated on the single-proposal endpoint (`null` on the list) |
| `deleteResult`      | VoteResult   | Vote tally on the **delete** signal — whether masternodes want the object removed from the governance list                |
| `endorsedResult`    | VoteResult   | Vote tally on the **endorsed** signal — watchdog/sentinel endorsement. Effectively unused on modern networks              |
| `payouts`           | array        | Superblock payouts already made to this proposal. Only present on the single-proposal endpoint (omitted from the list) |

The proposal-specific fields (`endEpoch`, `startEpoch`, `name`, `paymentAddress`, `paymentAmount`, `type`, `url`) are decoded from `dataHex` and are `null` for non-proposal objects (e.g. triggers).

#### VoteResult Object

| Field              | Type   | Description                          |
|--------------------|--------|--------------------------------------|
| `absoluteYesCount` | number | Net yes votes (`yesCount - noCount`) |
| `yesCount`         | number | Yes votes                            |
| `noCount`          | number | No votes                             |
| `abstainCount`     | number | Abstain votes                        |

---

### GET /address/:address/balance/chart

Returns a time series of the address balance over a given time range, with one data point per interval bucket.

**Path Parameters**

| Parameter | Type   | Constraints                                | Description  |
|-----------|--------|--------------------------------------------|--------------|
| `address` | string | length 33–35, alphanumeric (`[0-9A-Za-z]`) | Dash address |

**Query Parameters**

| Parameter         | Type   | Default               | Constraints          | Description                                                                                                                                    |
|-------------------|--------|-----------------------|----------------------|------------------------------------------------------------------------------------------------------------------------------------------------|
| `timestamp_start` | string | 1 hour ago (ISO 8601) |                      | Start of the time range                                                                                                                        |
| `timestamp_end`   | string | now (ISO 8601)        |                      | End of the time range                                                                                                                          |
| `intervals_count` | number | auto                  | minimum: 2, max: 100 | Number of buckets to divide the range into. When omitted, interval is chosen automatically based on the range length using `calculateInterval` |

When `intervals_count` is provided, each bucket spans `ceil((end - start) / intervals_count)` seconds, expressed as an ISO 8601 duration. When omitted, `calculateInterval` picks a bucket size from the `Intervals` enum (PT5M … P1Y) such that the range fits in 4–12 buckets.

**Response `200`**

```json
[
  {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "data": { "balance": "75000000" }
  },
  {
    "timestamp": "2024-01-02T00:00:00.000Z",
    "data": { "balance": "50000000" }
  }
]
```

| Field          | Type   | Description                                                                                                                            |
|----------------|--------|----------------------------------------------------------------------------------------------------------------------------------------|
| `timestamp`    | string | ISO 8601 start of the bucket                                                                                                           |
| `data.balance` | string | Cumulative balance in duffs at the end of the bucket (`received - spent`). Includes the initial balance from before `timestamp_start`. |

> Balance values are returned as strings to preserve precision for large numbers.

**Response `400`**

```json
{ "message": "start and end must be set" }
```

```json
{ "message": "start timestamp cannot be more than end timestamp" }
```

---

### GET /transactions/mempool

Returns a list of pending transactions.

**Query Parameters:** [Pagination](#pagination-query-parameters)

**Response `200`**

```json
{
  "resultSet": [
    {
      "hash": "4b82593225c75ad9566fe2938291edc53afc3eb9e61ced51a47bb98264dc1cb4",
      "type": "CLASSIC",
      "blockHeight": null,
      "blockHash": null,
      "timestamp": null,
      "amount": null,
      "version": null,
      "size": 100,
      "vIn": [
        {
          "prevTxHash": "prevtxhash...",
          "vOutIndex": 0,
          "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw",
          "amount": "100000",
          "sequence": null,
          "scriptSigASM": null
        }
      ],
      "vOut": [
        {
          "value": "100000000",
          "number": 0,
          "scriptPubKeyASM": "OP_DUP OP_HASH160 ...",
          "address": "XdAUmwtig27HBG6WfYyHAzP8n6XC9jESEw"
        }
      ],
      "confirmations": null,
      "instantLock": "0102375e39652fee756b...d571d32a0a",
      "chainLocked": false,
      "coinjoin": false,
      "multisig": false,
      "extraPayload": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 2
  }
}
```

---

### GET /governance/proposals/stats

Returns the number of active proposals at `timestamp_end` and at `timestamp_start`, from the live `gobject list`. A proposal is active at a time when it was created before it and its payment window (`startEpoch` to `endEpoch`) covers it. This is independent of funding or eligibility for the next superblock.

Core prunes proposals shortly after their payment window ends, so `previousActive` does not include proposals that ended at a superblock between `timestamp_start` and now. The further back `timestamp_start` is, the less complete it gets.

**Query Parameters**

| Parameter         | Type   | Default        | Description                              |
|-------------------|--------|----------------|------------------------------------------|
| `timestamp_start` | string | now − 24 hours | ISO 8601 time for `previousActive`       |
| `timestamp_end`   | string | now            | ISO 8601 time for `active`               |

**Response `200`**

```json
{
  "active": 4,
  "previousActive": 3
}
```

| Field            | Type   | Description                           |
|------------------|--------|---------------------------------------|
| `active`         | number | Active proposals at `timestamp_end`   |
| `previousActive` | number | Active proposals at `timestamp_start` |

**Response `400`** — `timestamp_start` is after `timestamp_end`

---

### GET /governance/budget

Returns treasury stats for the next superblock: the budget from Dash Core RPC plus aggregate figures computed across currently pending proposals.

`nextSuperblockTime` is derived empirically from the spacing of the two most recent indexed superblocks: `lastSuperblock.timestamp + (lastSuperblock.timestamp - prevSuperblock.timestamp)`.

**Response `200`**

```json
{
  "totalBudget": 7353.51481616,
  "totalProposals": 12,
  "totalRequested": 8423.0,
  "enoughVotesTotal": 7611.0,
  "enoughVotesCount": 9,
  "enoughFundsTotal": 7337.0,
  "enoughFundsCount": 8,
  "enoughVotesAndFundsTotal": 7287.0,
  "enoughVotesAndFundsCount": 6,
  "remainingAllPass": -1069.48518384,
  "remainingEnoughVotes": -257.48518384,
  "remainingEnoughVotesAndFunds": 50,
  "requiredVotes": 312,
  "votingDeadline": "2026-05-18T01:23:45.000Z"
}
```

| Field                  | Type   | Description                                                                                                                                                                     |
|------------------------|--------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `totalBudget`          | number | Superblock budget in Dash for `nextsuperblock`, from `getsuperblockbudget` RPC                                                                                                  |
| `totalProposals`       | number | Number of pending proposals (see pending definition above)                                                                                                                      |
| `totalRequested`       | number | Sum of `paymentAmount` across all pending proposals                                                                                                                             |
| `enoughVotesCount`     | number | Count of pending proposals whose `absoluteYesCount >= governanceminquorum`                                                                                                      |
| `enoughVotesTotal`     | number | Sum of `paymentAmount` across the `enoughVotes` subset                                                                                                                          |
| `enoughFundsCount`     | number | Count of proposals that would fit in the budget: all proposals ranked greedily by `absoluteYesCount` while the cumulative amount fits in `totalBudget`, regardless of whether they clear the vote threshold |
| `enoughFundsTotal`     | number | Sum of `paymentAmount` across the `enoughFunds` subset                                                                                                                          |
| `enoughVotesAndFundsCount` | number | Count of proposals that would actually be paid: vote-qualified proposals (the `enoughVotes` subset) selected greedily (descending by `absoluteYesCount`) while the cumulative amount fits in `totalBudget` |
| `enoughVotesAndFundsTotal` | number | Sum of `paymentAmount` across the `enoughVotesAndFunds` subset                                                                                                              |
| `remainingAllPass`     | number | `totalBudget - totalRequested` (negative when proposals are oversubscribed)                                                                                                     |
| `remainingEnoughVotes` | number | `totalBudget - enoughVotesTotal` (negative when vote-passing proposals exceed budget)                                                                                           |
| `remainingEnoughVotesAndFunds` | number | `totalBudget - enoughVotesAndFundsTotal` (budget left after funding the proposals that actually get paid)                                                            |
| `requiredVotes`        | number | Net-yes-vote threshold for proposal approval (from `/masternodes/stats.requiredProposalVotes`)                                                                                  |
| `votingDeadline`       | string | ISO 8601 timestamp after which new votes won't be reflected in the upcoming superblock's payouts. Computed as `nextSuperblockTime − superblockmaturitywindow × avgBlockTime`, where `avgBlockTime = cycleMs / superblockcycle`. |

**Response `404`** — fewer than 2 superblocks have been indexed, so `nextSuperblockTime` cannot be computed

```json
{ "error": "Not enough superblocks indexed to compute next superblock time" }
```

**Response `500`** — Dash Core's `lastsuperblock` height is ahead of the indexer's latest indexed superblock (sync lag)

```json
{ "error": "Cannot find the last superblock in the database. Please wait if the sync progress is not at 100%." }
```

---

### GET /chain/deployments

Returns the network's soft fork deployments from Dash Core `getdeploymentinfo` at the current tip. Values are passed through as Core reports them: nothing is inferred, so `height` is `null` until Core provides an activation height. The list is network-specific (mainnet and testnet have different heights and pending deployments).

**Response `200`**

```json
{
  "hash": "000000eaac98687ef3e31c24ec8b3e8582beff8661fe1a7c7d3dbcb9bd83d5fe",
  "height": 1587183,
  "deployments": [
    { "id": "v20", "type": "buried", "active": true, "height": 905100, "status": null, "since": null, "ehfHeight": null },
    { "id": "v24", "type": "bip9", "active": true, "height": 1578000, "status": "active", "since": 1578000, "ehfHeight": 1565132 },
    { "id": "evo_shares", "type": "bip9", "active": false, "height": null, "status": "defined", "since": 0, "ehfHeight": null }
  ]
}
```

| Field       | Type            | Description                                                                         |
|-------------|-----------------|-------------------------------------------------------------------------------------|
| `id`        | string          | Deployment name                                                                     |
| `type`      | string          | `buried` (fixed activation height) or `bip9` (signalled)                            |
| `active`    | boolean         | Whether the rules are enforced at the tip                                           |
| `height`    | number \| null  | Activation height, when Core provides it                                            |
| `status`    | string \| null  | BIP9 state: `defined`, `started`, `locked_in`, `active`, `failed`; buried: `null`  |
| `since`     | number \| null  | Height the current BIP9 state started at                                            |
| `ehfHeight` | number \| null  | Height of the EHF signal, for EHF-activated deployments                             |

`hash` and `height` are the tip the deployment states were evaluated at.

---

### GET /chain/stats

Returns blockchain metadata from Dash Core RPC, enriched with throughput metrics from the last 20 indexed blocks, network hash rate from the last 120 indexed blocks, and the current indexed mempool size.

**Response `200`**

```json
{
  "chain": "main",
  "sizeOnDisk": 48569836318,
  "difficulty": 91484871.8130485,
  "blockTime": 111105,
  "transactionsPerSecond": 0.2,
  "transactionsPerMinute": 12.22,
  "latestHeight": 2463770,
  "hashRate": "2383959789491355",
  "mempoolSize": 3,
  "nextSuperblockHeight": 2475784,
  "latestSuperblockHeight": 2459168,
  "blockSubsidy": 238104286,
  "blockFees": 0,
  "peakHashRate": "2271176383",
  "peakHashRateTimestamp": "2026-06-21T00:00:00.000Z"
}
```

#### ChainStats Object

| Field                    | Type           | Description                                                                                                                  |
|--------------------------|----------------|------------------------------------------------------------------------------------------------------------------------------|
| `chain`                  | string \| null | Network name (e.g. `main`, `test`)                                                                                           |
| `sizeOnDisk`             | number \| null | Size of the block storage on the Dash Core node in bytes                                                                     |
| `difficulty`             | number \| null | Current mining difficulty                                                                                                    |
| `blockTime`              | number \| null | Average time between blocks in milliseconds, over the last 20 indexed blocks                                                 |
| `transactionsPerSecond`  | number \| null | Average transactions per second over the last 20 indexed blocks                                                              |
| `transactionsPerMinute`  | number \| null | Average transactions per minute over the last 20 indexed blocks                                                              |
| `latestHeight`           | number \| null | Height of the most recently indexed block                                                                                    |
| `hashRate`               | string \| null | Estimated network hash rate in H/s over the last 120 indexed blocks. Returned as a string (may exceed JS safe-integer range) |
| `mempoolSize`            | number \| null | Number of pending (unconfirmed) transactions currently indexed (`block_height IS NULL`)                                      |
| `nextSuperblockHeight`   | number \| null | Height of next superblock                                                                                                    |
| `latestSuperblockHeight` | number \| null | Height of previous superblock (mined)                                                                                        |
| `blockSubsidy`           | number \| null | Subsidy of the chain tip block in duffs, from Dash Core `getblockstats`                                                      |
| `blockFees`              | number \| null | Fees of the chain tip block in duffs, from Dash Core `getblockstats`                                                         |
| `peakHashRate`           | string \| null | Highest daily average network hash rate in H/s                                                                               |
| `peakHashRateTimestamp`  | string \| null | ISO 8601 day of `peakHashRate`                                                                                               |

---

### GET /chain/stats/chart

Returns network statistics per bucket, built from the hourly rollup (hour resolution) and hourly network snapshots. Defaults to the last 30 days.

**Query Parameters**

| Parameter         | Type   | Default                | Constraints          | Description                                                                               |
|-------------------|--------|------------------------|----------------------|-------------------------------------------------------------------------------------------|
| `timestamp_start` | string | 30 days ago (ISO 8601) |                      | Start of the time range                                                                   |
| `timestamp_end`   | string | now (ISO 8601)         |                      | End of the time range                                                                     |
| `intervals_count` | number | auto                   | minimum: 2, max: 100 | Number of buckets. When omitted, interval is chosen automatically via `calculateInterval` |

**Response `200`**

```json
[
  {
    "timestamp": "2026-10-05T17:50:03.363Z",
    "data": {
      "hashRate": "176812",
      "difficulty": 0.005717102329551329,
      "transactionsPerSecond": 0.09,
      "creditPoolBalance": 374435.11713304,
      "fees": 82209944,
      "feesPerBlock": 18877,
      "coinjoinAmount": 38848110377219,
      "masternodes": 318,
      "masternodesEnabled": 55,
      "evonodes": 73,
      "evonodesEnabled": 40,
      "peers": 128,
      "utxoCount": 973672,
      "utxoAmount": 2360275112255717
    }
  }
]
```

| Field                        | Type           | Description                                                                           |
|------------------------------|----------------|---------------------------------------------------------------------------------------|
| `timestamp`                  | string         | ISO 8601 start of the bucket                                                          |
| `data.hashRate`              | string \| null | Average network hash rate in H/s                                                      |
| `data.difficulty`            | number \| null | Average block difficulty                                                              |
| `data.transactionsPerSecond` | number \| null | Average transactions per second                                                       |
| `data.creditPoolBalance`     | number \| null | Platform credit pool balance in DASH at the last block of the bucket                  |
| `data.fees`                  | number         | Sum of transaction fees in duffs                                                      |
| `data.feesPerBlock`          | number \| null | Average fees per block in duffs                                                       |
| `data.coinjoinAmount`        | number         | Sum of CoinJoin transaction outputs in duffs                                          |
| `data.masternodes`           | number \| null | Registered regular masternodes, from the last snapshot in the bucket                  |
| `data.masternodesEnabled`    | number \| null | Regular masternodes that are not PoSe-banned                                          |
| `data.evonodes`              | number \| null | Registered Evo nodes                                                                  |
| `data.evonodesEnabled`       | number \| null | Evo nodes that are not PoSe-banned                                                    |
| `data.peers`                 | number \| null | Reachable peers found by the crawler                                                  |
| `data.utxoCount`             | number \| null | Unspent outputs, from Dash Core `gettxoutsetinfo`                                     |
| `data.utxoAmount`            | number \| null | Total of unspent outputs in duffs                                                     |

> Snapshot fields are `null` for buckets without a snapshot. Masternode history is backfilled per day from Dash Core; peers and UTXO start when the indexer first takes a snapshot.

**Response `400`**

```json
{ "error": "start timestamp cannot be more than end timestamp" }
```
