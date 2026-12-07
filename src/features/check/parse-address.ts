// Pull a Solana mint address out of whatever the camera or clipboard gives us: a bare address,
// a solana: URI (Solana Pay: spl-token=<mint>), or a link from pump.fun, Jupiter, Birdeye,
// DexScreener, GeckoTerminal, Solscan or Coingecko.
const B58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g

export function isAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
}

export function parseAddress(input: string): string | null {
  const text = (input ?? '').trim()
  if (!text) {
    return null
  }
  if (isAddress(text)) {
    return text
  }
  // Solana Pay transfer request: the token is the spl-token param, not the recipient.
  const splToken = text.match(/[?&]spl-token=([1-9A-HJ-NP-Za-km-z]{32,44})/)
  if (splToken) {
    return splToken[1]
  }
  // Jupiter swap links: /swap/SOL-<mint>: prefer the last address in the path.
  const candidates = text.match(B58) ?? []
  const addresses = candidates.filter((c) => c.length >= 32)
  if (addresses.length === 0) {
    return null
  }
  return addresses[addresses.length - 1]
}
