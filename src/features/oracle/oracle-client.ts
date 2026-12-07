// Fetch from the Bagcheck oracle (a small Vercel backend that holds the Coingecko key, so no key
// ships in this APK) and verify the post-quantum signature on the phone before using the answer.
import {
  ORACLE_CONTEXT,
  ORACLE_KEY_FINGERPRINT,
  ORACLE_PUBLIC_KEY_B64,
  ORACLE_SUITE,
  ORACLE_URL,
} from '@/features/oracle/oracle-key'
import type { BagsPayload, CheckPayload, Envelope, Proof, Verified } from '@/features/oracle/oracle-types'
import { base64ToBytes, utf8, verifyHybrid } from '@/features/oracle/pq-verify'

const PINNED_KEY = base64ToBytes(ORACLE_PUBLIC_KEY_B64)

// Envelopes the app has verified this session, so the Proof screen can show (and re-check) them.
const proofs = new Map<string, Envelope>()

export class OracleError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function verifyEnvelope(env: Envelope): Proof {
  const t0 = Date.now()
  const sig = base64ToBytes(env.sig)
  const keyMatches = env.key === ORACLE_KEY_FINGERPRINT && env.suite === ORACLE_SUITE && env.context === ORACLE_CONTEXT
  const r = verifyHybrid(PINNED_KEY, utf8(env.payload), ORACLE_CONTEXT, sig)
  return {
    valid: r.valid && keyMatches,
    mlDsa: r.mlDsa,
    slhDsa: r.slhDsa,
    verifyMs: Date.now() - t0,
    keyMatches,
    envelopeBytes: env.payload.length + env.sig.length,
    signatureBytes: sig.length,
    signMs: env.sign_ms,
  }
}

async function getVerified<T>(path: string): Promise<Verified<T>> {
  const res = await fetch(ORACLE_URL + path, { headers: { accept: 'application/json' } })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new OracleError(body?.error ?? `Oracle returned ${res.status}`, res.status)
  }
  const envelope = body as Envelope
  const proof = verifyEnvelope(envelope)
  if (!proof.valid) {
    // Refuse to show numbers the oracle did not sign.
    throw new OracleError('The answer failed post-quantum signature verification on this phone, so it was discarded.', 498)
  }
  const proofId = `${Date.now().toString(36)}-${proofs.size}`
  proofs.set(proofId, envelope)
  return { payload: JSON.parse(envelope.payload) as T, envelope, proof, proofId }
}

export function getProofEnvelope(id: string): Envelope | undefined {
  return proofs.get(id)
}

export const fetchCheck = (mint: string) => getVerified<CheckPayload>(`/api/check?mint=${encodeURIComponent(mint)}`)
export const fetchBags = (owner: string) => getVerified<BagsPayload>(`/api/bags?owner=${encodeURIComponent(owner)}`)
