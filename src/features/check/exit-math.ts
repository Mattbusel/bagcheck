// Same constant-product estimate the oracle signs (oracle/lib/exit.js): selling v USD into L USD of
// liquidity moves the price by v / (L/2 + v). Used to re-price the exit for the size the user types.
export function impactPct(usd: number, liquidityUsd: number | null | undefined): number {
  if (!liquidityUsd || liquidityUsd <= 0) {
    return 100
  }
  return (usd / (liquidityUsd / 2 + usd)) * 100
}

export function formatUsd(x: number | null | undefined): string {
  if (x === null || x === undefined || Number.isNaN(x)) {
    return 'n/a'
  }
  const a = Math.abs(x)
  if (a >= 1e9) return `$${(x / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `$${(x / 1e6).toFixed(2)}M`
  if (a >= 1e4) return Number.isInteger(x / 1e3) ? `$${x / 1e3}K` : `$${(x / 1e3).toFixed(1)}K`
  if (a >= 1 && Number.isInteger(x)) return `$${x.toLocaleString('en-US')}`
  if (a >= 1) return `$${x.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
  if (a === 0) return '$0'
  return `$${x.toPrecision(3)}`
}

export function formatPrice(x: number | null | undefined): string {
  if (x === null || x === undefined) {
    return 'n/a'
  }
  if (x >= 1) return `$${x.toLocaleString('en-US', { maximumFractionDigits: 4 })}`
  return `$${x.toPrecision(4)}`
}

export function formatPct(x: number | null | undefined, digits = 1): string {
  if (x === null || x === undefined || Number.isNaN(x)) {
    return 'n/a'
  }
  return `${x.toFixed(digits)}%`
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return 'n/a'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 90) return `${Math.max(1, Math.round(s))} s ago`
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  if (s < 172800) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} days ago`
}

export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}...${a.slice(-4)}` : a
}
