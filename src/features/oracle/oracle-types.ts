export type FlagLevel = 'high' | 'medium' | 'info'
export type Flag = { level: FlagLevel; code: string; text: string }
export type VerdictLevel = 'clear' | 'caution' | 'danger'
export type Verdict = { level: VerdictLevel; title: string; summary: string }
export type Source = { name: string; path: string; status: number | string; slot?: number | null }

export type MintControls = {
  program: string
  decimals: number
  supply: string
  mint_authority: string | null
  freeze_authority: string | null
  extensions: string[]
  permanent_delegate: string | null
  transfer_fee_bps: number
  transfer_hook_program: string | null
  non_transferable: boolean
  paused: boolean
}

export type Pool = {
  address: string
  name: string
  dex: string | null
  reserve_usd: number | null
  created_at: string | null
  volume24_usd: number | null
  buys24: number | null
  sells24: number | null
  buyers24: number | null
  sellers24: number | null
  price_change24_pct: number | null
}

export type CheckPayload = {
  kind: 'check'
  as_of: string
  token: {
    mint: string
    name: string
    symbol: string
    image: string | null
    decimals: number
    coingecko_coin_id: string | null
    price_usd: number | null
    fdv_usd: number | null
    market_cap_usd: number | null
    liquidity_usd: number | null
    volume24_usd: number | null
    gt_score: number | null
    gt_verified: boolean | null
  }
  holders: { count: number | null; top10_pct: number | null; developer_pct: number | null }
  authorities: {
    coingecko: { mint_authority: string | null; freeze_authority: string | null; is_honeypot: string | null }
    chain: MintControls | null
  }
  pools: Pool[]
  recent_flow: {
    pool: string
    trades: number
    buy_usd: number
    sell_usd: number
    sell_share_pct: number | null
    from: string | null
    to: string | null
  } | null
  exit: { model: string; sizes: { usd: number; impact_pct: number; deepest_pool_impact_pct: number | null }[] }
  flags: Flag[]
  verdict: Verdict
  sources: Source[]
  attribution: string
}

export type Bag = {
  mint: string
  native: boolean
  symbol: string
  name: string
  image: string | null
  amount: number
  price_usd: number
  value_usd: number
  liquidity_usd: number
  exit_all_impact_pct: number
  exit_value_usd: number
  deepest_pool: { name: string; address: string; reserve_usd: number | null } | null
  flags: Flag[]
  verdict: Verdict
}

export type BagsPayload = {
  kind: 'bags'
  as_of: string
  owner: string
  total_usd: number
  total_exit_usd: number
  bags: Bag[]
  unpriced_tokens: number
  sources: Source[]
  attribution: string
}

export type Envelope = {
  v: string
  suite: string
  context: string
  key: string
  sign_ms: number
  payload: string
  sig: string
}

export type Proof = {
  valid: boolean
  mlDsa: boolean
  slhDsa: boolean
  verifyMs: number
  keyMatches: boolean
  envelopeBytes: number
  signatureBytes: number
  signMs: number
}

export type Verified<T> = { payload: T; envelope: Envelope; proof: Proof; proofId: string }
