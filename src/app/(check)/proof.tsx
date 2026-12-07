import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useMemo, useState } from 'react'
import { Linking, Text, View } from 'react-native'

import { getProofEnvelope, verifyEnvelope } from '@/features/oracle/oracle-client'
import { ORACLE_KEY_FINGERPRINT, ORACLE_SUITE_NAME, ORACLE_URL } from '@/features/oracle/oracle-key'
import type { Proof, Source } from '@/features/oracle/oracle-types'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="text-sm text-neutral-500">{label}</Text>
      <Text className="flex-1 text-right text-sm text-neutral-900 dark:text-neutral-100">{value}</Text>
    </View>
  )
}

function Result({ title, proof }: { title: string; proof: Proof }) {
  return (
    <View className={`gap-1 rounded-xl p-3 ${proof.valid ? 'bg-emerald-100 dark:bg-emerald-950' : 'bg-red-100 dark:bg-red-950'}`}>
      <View className="flex-row items-center gap-2">
        <Ionicons color={proof.valid ? '#059669' : '#DC2626'} name={proof.valid ? 'shield-checkmark' : 'close-circle'} size={20} />
        <Text className={`text-base font-bold ${proof.valid ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'}`}>
          {title}: {proof.valid ? 'VALID' : 'REJECTED'}
        </Text>
      </View>
      <Text className="text-sm text-neutral-700 dark:text-neutral-300">
        ML-DSA-65 (FIPS 204): {proof.mlDsa ? 'verifies' : 'fails'} · SLH-DSA-SHA2-128s (FIPS 205): {proof.slhDsa ? 'verifies' : 'fails'} ·{' '}
        {proof.verifyMs} ms on this phone
      </Text>
    </View>
  )
}

export default function ProofScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const env = getProofEnvelope(id)
  const proof = useMemo(() => (env ? verifyEnvelope(env) : null), [env])
  const [tampered, setTampered] = useState<{ proof: Proof; change: string } | null>(null)

  if (!env || !proof) {
    return (
      <ShellUiPage centered>
        <Text className="text-center text-neutral-500">This proof is no longer in memory. Run the check again.</Text>
      </ShellUiPage>
    )
  }
  const payload = JSON.parse(env.payload) as { as_of: string; kind: string; sources: Source[] }

  function tamper() {
    if (!env) return
    // Change the first digit in the signed payload by one, as a man-in-the-middle would.
    const i = env.payload.search(/[0-9]/)
    const old = env.payload[i]
    const neu = old === '9' ? '8' : String(Number(old) + 1)
    const forged = { ...env, payload: env.payload.slice(0, i) + neu + env.payload.slice(i + 1) }
    setTampered({ change: `character ${i}: "${old}" changed to "${neu}"`, proof: verifyEnvelope(forged) })
  }

  return (
    <ShellUiPage>
      <Text className="pt-2 text-base leading-6 text-neutral-700 dark:text-neutral-300">
        Bagcheck never ships a Coingecko key in the app: a small backend holds it. So you should not have to trust that
        backend. Each answer carries a qstate hybrid post-quantum signature, and this phone checks it against a key built
        into the APK before showing anything.
      </Text>
      <Result proof={proof} title="This answer" />

      <Card className="gap-2 p-4">
        <Card.Title className="text-base font-bold">Signature</Card.Title>
        <Row label="Scheme" value={ORACLE_SUITE_NAME} />
        <Row label="Library" value="qstate (Rust, crates.io), WASM on the oracle" />
        <Row label="Pinned key" value={`${ORACLE_KEY_FINGERPRINT.slice(0, 16)}...`} />
        <Row label="Signature size" value={`${proof.signatureBytes.toLocaleString('en-US')} bytes`} />
        <Row label="Signed payload" value={`${env.payload.length.toLocaleString('en-US')} bytes`} />
        <Row label="Signing time (oracle)" value={`${proof.signMs} ms`} />
        <Row label="Signed at" value={payload.as_of} />
      </Card>

      <Card className="gap-2 p-4">
        <Card.Title className="text-base font-bold">What the oracle read</Card.Title>
        {payload.sources.map((s, i) => (
          <Text className="text-xs text-neutral-700 dark:text-neutral-300" key={i}>
            {s.name}: {s.path} ({String(s.status)})
          </Text>
        ))}
      </Card>

      <View className="gap-2">
        <Text className="text-base font-bold text-neutral-900 dark:text-neutral-100">Tamper test</Text>
        <Text className="text-sm text-neutral-600 dark:text-neutral-400">
          Change one character of the signed answer and verify again.
        </Text>
        <Button accessibilityLabel="Tamper with one character" variant="outline" onPress={tamper}>
          Tamper with one character
        </Button>
        {tampered ? (
          <>
            <Text className="text-xs text-neutral-500">{tampered.change}</Text>
            <Result proof={tampered.proof} title="Tampered answer" />
          </>
        ) : null}
      </View>
      <Text className="text-center text-xs text-sky-600" onPress={() => void Linking.openURL(`${ORACLE_URL}/api/key`)}>
        Oracle public key: {ORACLE_URL}/api/key
      </Text>
    </ShellUiPage>
  )
}
