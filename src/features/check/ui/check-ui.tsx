import Ionicons from '@expo/vector-icons/Ionicons'
import { Link } from 'expo-router'
import { Linking, Pressable, Text, View } from 'react-native'

import type { Flag, Proof, VerdictLevel } from '@/features/oracle/oracle-types'

const VERDICT_STYLE: Record<VerdictLevel, { bg: string; fg: string; icon: 'checkmark-circle' | 'alert-circle' | 'close-circle' }> = {
  clear: { bg: 'bg-emerald-100 dark:bg-emerald-950', fg: 'text-emerald-800 dark:text-emerald-300', icon: 'checkmark-circle' },
  caution: { bg: 'bg-amber-100 dark:bg-amber-950', fg: 'text-amber-800 dark:text-amber-300', icon: 'alert-circle' },
  danger: { bg: 'bg-red-100 dark:bg-red-950', fg: 'text-red-800 dark:text-red-300', icon: 'close-circle' },
}
const ICON_COLOR: Record<VerdictLevel, string> = { clear: '#059669', caution: '#D97706', danger: '#DC2626' }

export function VerdictBadge({ level, title, large }: { level: VerdictLevel; title: string; large?: boolean }) {
  const s = VERDICT_STYLE[level]
  return (
    <View className={`flex-row items-center gap-2 self-start rounded-full px-3 ${large ? 'py-2' : 'py-1'} ${s.bg}`}>
      <Ionicons color={ICON_COLOR[level]} name={s.icon} size={large ? 20 : 14} />
      <Text className={`font-semibold ${large ? 'text-base' : 'text-xs'} ${s.fg}`}>{title}</Text>
    </View>
  )
}

const FLAG_COLOR = { high: '#DC2626', medium: '#D97706', info: '#6B7280' }

export function FlagRow({ flag }: { flag: Flag }) {
  return (
    <View className="flex-row gap-2">
      <Ionicons
        color={FLAG_COLOR[flag.level]}
        name={flag.level === 'high' ? 'warning' : flag.level === 'medium' ? 'alert-circle-outline' : 'information-circle-outline'}
        size={18}
        style={{ marginTop: 2 }}
      />
      <Text className="flex-1 text-[15px] leading-6 text-neutral-800 dark:text-neutral-200">{flag.text}</Text>
    </View>
  )
}

export function ProofBadge({ proof, proofId }: { proof: Proof; proofId: string }) {
  return (
    <Link asChild href={{ pathname: '/proof', params: { id: proofId } }}>
      <Pressable
        accessibilityLabel="Signature proof"
        className="flex-row items-center gap-2 rounded-xl border border-emerald-300 px-3 py-2 dark:border-emerald-800"
      >
        <Ionicons color="#059669" name="shield-checkmark" size={18} />
        <Text className="flex-1 text-xs text-neutral-700 dark:text-neutral-300">
          Signed by the Bagcheck oracle and verified on this phone (post-quantum ML-DSA-65 + SLH-DSA, {proof.verifyMs} ms)
        </Text>
        <Ionicons color="#9CA3AF" name="chevron-forward" size={16} />
      </Pressable>
    </Link>
  )
}

export function Attribution() {
  return (
    <Pressable onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}>
      <Text className="text-center text-xs text-neutral-500">
        Data provided by <Text className="font-semibold text-emerald-700 dark:text-emerald-400">CoinGecko</Text> ·
        Solana mainnet
      </Text>
    </Pressable>
  )
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View className="min-w-[45%] flex-1 gap-0.5 rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{value}</Text>
      {sub ? <Text className="text-xs text-neutral-500">{sub}</Text> : null}
    </View>
  )
}
