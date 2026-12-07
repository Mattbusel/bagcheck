import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Button } from 'heroui-native/button'
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'

import { formatPct, formatUsd } from '@/features/check/exit-math'
import { Attribution, ProofBadge, VerdictBadge } from '@/features/check/ui/check-ui'
import { fetchBags } from '@/features/oracle/oracle-client'
import type { Bag } from '@/features/oracle/oracle-types'
import { formatError } from '@/features/wallet/util/format-error'
import { watchMany } from '@/features/watch/watch-store'

function BagRow({ bag }: { bag: Bag }) {
  return (
    <Pressable
      accessibilityLabel={`Bag ${bag.symbol}`}
      className="gap-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
      onPress={() => router.push(`/token/${bag.mint}`)}
    >
      <View className="flex-row items-center gap-3">
        {bag.image ? <Image className="h-9 w-9 rounded-full" source={{ uri: bag.image }} /> : <View className="h-9 w-9 rounded-full bg-neutral-200" />}
        <View className="flex-1">
          <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100" numberOfLines={1}>
            {bag.symbol}
          </Text>
          <Text className="text-xs text-neutral-500" numberOfLines={1}>
            {bag.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} · liquidity {formatUsd(bag.liquidity_usd)}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{formatUsd(bag.value_usd)}</Text>
          <Text className={`text-xs ${bag.exit_all_impact_pct > 10 ? 'text-red-600' : bag.exit_all_impact_pct > 3 ? 'text-amber-600' : 'text-neutral-500'}`}>
            sell all: {formatPct(bag.exit_all_impact_pct, bag.exit_all_impact_pct < 1 ? 2 : 1)} impact
          </Text>
        </View>
      </View>
      {bag.native ? null : (
        <View className="flex-row items-center gap-2">
          <VerdictBadge level={bag.verdict.level} title={bag.verdict.title} />
          {bag.flags[0] ? (
            <Text className="flex-1 text-xs text-neutral-600 dark:text-neutral-400" numberOfLines={2}>
              {bag.flags[0].text}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  )
}

export function BagsList({ owner, label }: { owner: string; label: string }) {
  const q = useQuery({ queryFn: () => fetchBags(owner), queryKey: ['bags', owner], staleTime: 30_000 })

  if (q.isPending) {
    return (
      <View className="items-center gap-2 py-8">
        <ActivityIndicator />
        <Text className="text-neutral-500">Reading the wallet from Solana and pricing it with Coingecko...</Text>
      </View>
    )
  }
  if (q.isError) {
    return (
      <View className="gap-3">
        <Text className="text-red-600">{formatError(q.error)}</Text>
        <Button variant="outline" onPress={() => void q.refetch()}>
          Try again
        </Button>
      </View>
    )
  }
  const p = q.data.payload
  const lost = p.total_usd > 0 ? ((p.total_usd - p.total_exit_usd) / p.total_usd) * 100 : 0
  const tokens = p.bags.filter((b) => !b.native)

  return (
    <View className="gap-4">
      <View className="gap-1 rounded-2xl bg-neutral-100 p-4 dark:bg-neutral-900">
        <Text className="text-xs font-semibold text-neutral-500">{label}</Text>
        <Text className="text-sm text-neutral-600 dark:text-neutral-400">Screen value</Text>
        <Text className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">{formatUsd(p.total_usd)}</Text>
        <Text className="text-sm text-neutral-600 dark:text-neutral-400">
          If you sold every bag now: about <Text className="font-bold">{formatUsd(p.total_exit_usd)}</Text>
          {lost >= 0.1 ? ` (${formatPct(lost)} lost to thin liquidity)` : ''}
        </Text>
      </View>
      {p.bags.length === 0 ? (
        <Text className="text-neutral-600 dark:text-neutral-400">No priced tokens or SOL in this wallet on mainnet yet.</Text>
      ) : (
        p.bags.map((b) => <BagRow bag={b} key={b.mint} />)
      )}
      {p.unpriced_tokens > 0 ? (
        <Text className="text-xs text-neutral-500">
          {p.unpriced_tokens} more {p.unpriced_tokens === 1 ? 'token has' : 'tokens have'} no DEX price on Coingecko (usually airdropped spam), so
          their exit value is zero.
        </Text>
      ) : null}
      {tokens.length ? (
        <Button
          accessibilityLabel="Watch every bag"
          variant="outline"
          onPress={() => {
            watchMany(
              tokens.map((b) => ({
                at: p.as_of,
                flag_codes: b.flags.map((f) => f.code),
                image: b.image,
                liquidity_usd: b.liquidity_usd,
                mint: b.mint,
                name: b.name,
                price_usd: b.price_usd,
                sizeUsd: Math.max(1, Math.round(b.value_usd)),
                symbol: b.symbol,
                verdict_level: b.verdict.level,
                verdict_title: b.verdict.title,
              })),
            )
            router.push('/watch')
          }}
        >
          {`Watch every bag at its size (${tokens.length})`}
        </Button>
      ) : null}
      <ProofBadge proof={q.data.proof} proofId={q.data.proofId} />
      <Attribution />
    </View>
  )
}
