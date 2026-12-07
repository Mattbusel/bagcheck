// Sign-In With Solana session: the wallet signed a SIWS message, and this phone verified the Ed25519
// signature itself before marking the wallet as the user's own.
import { ed25519 } from '@noble/curves/ed25519.js'
import { getAddressEncoder, getUtf8Decoder, type Address } from '@solana/kit'
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { base64ToBytes } from '@/features/oracle/pq-verify'

export type Session = { address: string; signedAt: string; message: string }

const storage = createMMKV({ id: 'bagcheck-session' })
const KEY = 'session-v1'
const listeners = new Set<() => void>()
let cache: Session | null | undefined

export function getSession(): Session | null {
  if (cache !== undefined) return cache
  try {
    const raw = storage.getString(KEY)
    cache = raw ? (JSON.parse(raw) as Session) : null
  } catch {
    cache = null
  }
  return cache
}

function set(s: Session | null) {
  cache = s
  if (s) storage.set(KEY, JSON.stringify(s))
  else storage.remove(KEY)
  listeners.forEach((l) => l())
}

export function clearSession() {
  set(null)
}

/**
 * Verify the wallet's Sign-In With Solana signature on this phone; store the session only if it holds.
 * Wallets differ in what they hand back: a detached 64-byte signature plus the message, or a signed
 * payload (message and signature together, as Mobile Wallet Adapter's sign-messages returns). Each
 * layout is tried, and one is accepted only if the Ed25519 signature verifies for this address over a
 * message that names the same address.
 */
export function acceptSignIn(address: Address, signedMessage: Uint8Array, signature: Uint8Array): { ok: boolean; detail: string } {
  const pub = new Uint8Array(getAddressEncoder().encode(address))
  const utf8 = getUtf8Decoder()
  // Some adapters return the fields as base64 text bytes: decode those too.
  const variants = (b: Uint8Array): Uint8Array[] => {
    const out = [b]
    if (b.length >= 8 && b.length % 4 === 0) {
      const text = utf8.decode(b)
      if (/^[A-Za-z0-9+/]+={0,2}$/.test(text)) out.push(base64ToBytes(text))
    }
    return out
  }
  const tail = (b: Uint8Array): [Uint8Array, Uint8Array] => [b.slice(b.length - 64), b.slice(0, b.length - 64)]
  const head = (b: Uint8Array): [Uint8Array, Uint8Array] => [b.slice(0, 64), b.slice(64)]
  const candidates: [Uint8Array, Uint8Array][] = []
  for (const sig of variants(signature)) {
    for (const msg of variants(signedMessage)) {
      candidates.push([sig, msg])
      if (msg.length > 64) candidates.push(tail(msg), head(msg))
    }
    if (sig.length > 64) candidates.push(tail(sig), head(sig))
  }
  for (const [sig, msg] of candidates) {
    if (sig.length !== 64 || msg.length === 0) continue
    let ok = false
    try {
      ok = ed25519.verify(sig, msg, pub)
    } catch {
      ok = false
    }
    const text = utf8.decode(msg)
    if (ok && text.includes(String(address))) {
      set({ address: String(address), message: text, signedAt: new Date().toISOString() })
      return { ok: true, detail: `Ed25519 signature over ${msg.length} bytes` }
    }
  }
  return { ok: false, detail: `signature ${signature.length} B, message ${signedMessage.length} B` }
}

export function useSession(): Session | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getSession,
    getSession,
  )
}
