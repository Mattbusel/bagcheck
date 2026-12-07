// Watched tokens, kept on the phone (MMKV). Each item remembers the exit as it looked when the user
// started watching (baseline) and the latest check, so alerts compare like with like.
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import type { CheckPayload, VerdictLevel } from '@/features/oracle/oracle-types'
import { impactPct } from '@/features/check/exit-math'

export type ExitSnapshot = {
  at: string
  price_usd: number | null
  liquidity_usd: number | null
  verdict_level: VerdictLevel
  verdict_title: string
  flag_codes: string[]
  impact_pct: number
}

export type WatchItem = {
  mint: string
  symbol: string
  name: string
  image: string | null
  sizeUsd: number
  baseline: ExitSnapshot
  last: ExitSnapshot
  lastAlert: string | null
}

const storage = createMMKV({ id: 'bagcheck-watch' })
const KEY = 'items-v1'
const listeners = new Set<() => void>()
let cache: WatchItem[] | null = null

export function getWatchItems(): WatchItem[] {
  if (cache) return cache
  try {
    cache = JSON.parse(storage.getString(KEY) ?? '[]') as WatchItem[]
  } catch {
    cache = []
  }
  return cache
}

function save(items: WatchItem[]) {
  cache = items
  storage.set(KEY, JSON.stringify(items))
  listeners.forEach((l) => l())
}

export function snapshotFrom(p: CheckPayload, sizeUsd: number): ExitSnapshot {
  return {
    at: p.as_of,
    price_usd: p.token.price_usd,
    liquidity_usd: p.token.liquidity_usd,
    verdict_level: p.verdict.level,
    verdict_title: p.verdict.title,
    flag_codes: p.flags.map((f) => f.code),
    impact_pct: Math.round(impactPct(sizeUsd, p.token.liquidity_usd) * 100) / 100,
  }
}

export function watchToken(p: CheckPayload, sizeUsd: number) {
  const snap = snapshotFrom(p, sizeUsd)
  const rest = getWatchItems().filter((x) => x.mint !== p.token.mint)
  save([
    { mint: p.token.mint, symbol: p.token.symbol, name: p.token.name, image: p.token.image, sizeUsd, baseline: snap, last: snap, lastAlert: null },
    ...rest,
  ])
}

export function watchMany(entries: { mint: string; symbol: string; name: string; image: string | null; sizeUsd: number; liquidity_usd: number; price_usd: number; verdict_level: VerdictLevel; verdict_title: string; flag_codes: string[]; at: string }[]) {
  const byMint = new Map(getWatchItems().map((x) => [x.mint, x]))
  for (const e of entries) {
    const snap: ExitSnapshot = {
      at: e.at,
      price_usd: e.price_usd,
      liquidity_usd: e.liquidity_usd,
      verdict_level: e.verdict_level,
      verdict_title: e.verdict_title,
      flag_codes: e.flag_codes,
      impact_pct: Math.round(impactPct(e.sizeUsd, e.liquidity_usd) * 100) / 100,
    }
    byMint.set(e.mint, { mint: e.mint, symbol: e.symbol, name: e.name, image: e.image, sizeUsd: e.sizeUsd, baseline: snap, last: snap, lastAlert: null })
  }
  save([...byMint.values()])
}

export function updateWatchItem(mint: string, patch: Partial<WatchItem>) {
  save(getWatchItems().map((x) => (x.mint === mint ? { ...x, ...patch } : x)))
}

export function unwatch(mint: string) {
  save(getWatchItems().filter((x) => x.mint !== mint))
}

export function isWatched(mint: string) {
  return getWatchItems().some((x) => x.mint === mint)
}

export function useWatchItems(): WatchItem[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getWatchItems,
    getWatchItems,
  )
}
