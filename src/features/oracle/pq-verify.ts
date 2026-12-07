// On-device verifier for qstate hybrid signatures (ML-DSA-65 + SLH-DSA-SHA2-128s, FIPS 204 + FIPS 205),
// in pure JavaScript with @noble/post-quantum so it runs in Hermes without native code.
// qstate signs the bound message  "qstate/v1/hybrid-sig" || 0x00 || version || suite code || u64le(len) || msg
// with both algorithms and the FIPS context string. A signature counts only if BOTH halves verify.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { slh_dsa_sha2_128s } from '@noble/post-quantum/slh-dsa.js'

const SUITE_CODE = 0x17 // ML-DSA-65 (nibble 1) + SLH-DSA-SHA2-128s (nibble 7)
const ML_VK = 1952
const ML_SIG = 3309
const SLH_PK = 32
const SLH_SIG = 7856

export type HybridVerifyResult = { mlDsa: boolean; slhDsa: boolean; valid: boolean }

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_LOOKUP = (() => {
  const t = new Int16Array(256).fill(-1)
  for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i
  return t
})()

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '')
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let buf = 0
  let bits = 0
  let o = 0
  for (let i = 0; i < clean.length; i++) {
    buf = (buf << 6) | B64_LOOKUP[clean.charCodeAt(i)]
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[o++] = (buf >> bits) & 0xff
    }
  }
  return out.subarray(0, o)
}

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function boundMessage(msg: Uint8Array): Uint8Array {
  const pre = utf8('qstate/v1/hybrid-sig')
  const out = new Uint8Array(pre.length + 3 + 8 + msg.length)
  out.set(pre, 0)
  let o = pre.length
  out[o++] = 0
  out[o++] = 1
  out[o++] = SUITE_CODE
  let n = msg.length
  for (let i = 0; i < 8; i++) {
    out[o++] = n % 256
    n = Math.floor(n / 256)
  }
  out.set(msg, o)
  return out
}

export function verifyHybrid(pk: Uint8Array, msg: Uint8Array, ctx: string, sig: Uint8Array): HybridVerifyResult {
  const shapeOk =
    pk.length === 2 + ML_VK + SLH_PK &&
    pk[1] === SUITE_CODE &&
    sig.length === 2 + ML_SIG + SLH_SIG &&
    sig[0] === 1 &&
    sig[1] === SUITE_CODE
  if (!shapeOk) {
    return { mlDsa: false, slhDsa: false, valid: false }
  }
  const m = boundMessage(msg)
  const context = utf8(ctx)
  let mlDsa = false
  let slhDsa = false
  try {
    mlDsa = ml_dsa65.verify(sig.subarray(2, 2 + ML_SIG), m, pk.subarray(2, 2 + ML_VK), { context })
  } catch {
    mlDsa = false
  }
  try {
    slhDsa = slh_dsa_sha2_128s.verify(sig.subarray(2 + ML_SIG), m, pk.subarray(2 + ML_VK), { context })
  } catch {
    slhDsa = false
  }
  return { mlDsa, slhDsa, valid: mlDsa && slhDsa }
}
