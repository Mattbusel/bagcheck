import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'

import { ago, formatPct, formatPrice, formatUsd, impactPct, shortAddress } from '@/features/check/exit-math'
import { Attribution, FlagRow, ProofBadge, Stat, VerdictBadge } from '@/features/check/ui/check-ui'
import { fetchCheck } from '@/features/oracle/oracle-client'
import type { CheckPayload } from '@/features/oracle/oracle-types'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useWatchItems, watchToken } from '@/features/watch/watch-store'
import { formatError } from '@/features/wallet/util/format-error'

const SIZES = [100, 1000, 10000]

export default function TokenCheckScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const q = useQuery({ queryFn: () => fetchCheck(mint), queryKey: ['check', mint], staleTime: 60_000 })

  if (q.isPending) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-white dark:bg-black">
        <ActivityIndicator size="large" />
        <Text className="text-neutral-500">Checking {shortAddress(mint)}...</Text>
        <Text className="text-xs text-neutral-400">Coingecko onchain data, the mint account, then a signature check</Text>
      </View>
    )
  }
  if (q.isError) {
    return (
      <ShellUiPage centered>
        <Text className="text-center text-lg font-semibold text-neutral-900 dark:text-neutral-100">No answer for this token</Text>
        <Text className="text-center text-neutral-600 dark:text-neutral-400">{formatError(q.error)}</Text>
        <Button variant="outline" onPress={() => void q.refetch()}>
          Try again
        </Button>
      </ShellUiPage>
    )
  }
  return <CheckResult data={q.data.payload} proof={q.data.proof} proofId={q.data.proofId} />
}

function CheckResult({ data, proof, proofId }: { data: CheckPayload; proof: Parameters<typeof ProofBadge>[0]['proof']; proofId: string }) {
  const [size, setSize] = useState(1000)
  const watched = useWatchItems().some((x) => x.mint === data.token.mint)
  const t = data.token
  const deepest = data.pools[0]
  const imp = impactPct(size, t.liquidity_usd)
  const impDeep = deepest ? impactPct(size, deepest.reserve_usd) : null
  const chain = data.authorities.chain
  const liqToFdv = t.liquidity_usd && t.fdv_usd ? (t.liquidity_usd / t.fdv_usd) * 100 : null

  return (
    <ShellUiPage>
      <View className="flex-row items-center gap-3 pt-2">
        {t.image ? <Image className="h-14 w-14 rounded-full" source={{ uri: t.image }} /> : <View className="h-14 w-14 rounded-full bg-neutral-200" />}
        <View className="flex-1">
          <Text className="text-2xl font-bold text-neutral-900 dark:text-neutral-50" numberOfLines={1}>
            {t.name}
          </Text>
          <Text className="text-neutral-500">
            {t.symbol} · {formatPrice(t.price_usd)}
            {deepest?.price_change24_pct !== null && deepest?.price_change24_pct !== undefined ? ` · ${deepest.price_change24_pct > 0 ? '+' : ''}${formatPct(deepest.price_change24_pct)} 24h` : ''}
          </Text>
        </View>
      </View>

      <View className="gap-2">
        <VerdictBadge large level={data.verdict.level} title={data.verdict.title} />
        <Text className="text-base text-neutral-700 dark:text-neutral-300">{data.verdict.summary}</Text>
      </View>

      <Card className="gap-3 p-4">
        <Card.Title className="text-lg font-bold">If you sell</Card.Title>
        <View className="flex-row gap-2">
          {SIZES.map((s) => (
            <Pressable
              accessibilityLabel={`Sell ${formatUsd(s)}`}
              className={`flex-1 items-center rounded-lg border py-2 ${s === size ? 'border-sky-500 bg-sky-50 dark:bg-sky-950' : 'border-neutral-300 dark:border-neutral-700'}`}
              key={s}
              onPress={() => setSize(s)}
            >
              <Text className="font-semibold text-neutral-900 dark:text-neutral-100">{formatUsd(s)}</Text>
            </Pressable>
          ))}
        </View>
        <Text className="text-[15px] leading-6 text-neutral-800 dark:text-neutral-200">
          Selling {formatUsd(size)} moves the price about <Text className="font-bold">{formatPct(imp, 2)}</Text> if a router
          splits it across all {formatUsd(t.liquidity_usd)} of DEX liquidity, so you get back about{' '}
          <Text className="font-bold">{formatUsd(size * (1 - imp / 100))}</Text>.
        </Text>
        {deepest && impDeep !== null ? (
          <Text className="text-sm text-neutral-500">
            Through the deepest pool alone ({deepest.name} on {deepest.dex ?? 'a DEX'}, {formatUsd(deepest.reserve_usd)}):{' '}
            {formatPct(impDeep, 2)}.
          </Text>
        ) : null}
        <Text className="text-xs text-neutral-400">Constant-product estimate from pool reserves. Centralized exchanges not counted.</Text>
      </Card>

      <View className="gap-3">
        <Text className="text-lg font-bold text-neutral-900 dark:text-neutral-100">What could stop your exit</Text>
        {data.flags.length ? (
          data.flags.map((f) => <FlagRow flag={f} key={f.code} />)
        ) : (
          <FlagRow flag={{ code: 'none', level: 'info', text: 'Nothing found: no freeze or mint authority, no Token-2022 traps, and enough liquidity for a $1K exit.' }} />
        )}
      </View>

      <View className="flex-row flex-wrap gap-2">
        <Stat label="DEX liquidity" value={formatUsd(t.liquidity_usd)} sub={liqToFdv !== null ? `${formatPct(liqToFdv, 2)} of FDV` : undefined} />
        <Stat label="FDV" value={formatUsd(t.fdv_usd)} />
        <Stat label="24h volume" value={formatUsd(t.volume24_usd)} />
        <Stat
          label="Holders"
          value={data.holders.count !== null ? data.holders.count.toLocaleString('en-US') : 'n/a'}
          sub={data.holders.top10_pct !== null ? `top 10 hold ${formatPct(data.holders.top10_pct)}` : undefined}
        />
        {deepest ? <Stat label="Deepest pool" value={deepest.name} sub={`${deepest.dex ?? ''} · opened ${ago(deepest.created_at)}`} /> : null}
        {data.recent_flow ? (
          <Stat
            label={`Last ${data.recent_flow.trades} trades`}
            value={data.recent_flow.sell_share_pct !== null ? `${formatPct(data.recent_flow.sell_share_pct, 0)} sells` : 'n/a'}
            sub={`${formatUsd(data.recent_flow.sell_usd)} sold, ${formatUsd(data.recent_flow.buy_usd)} bought`}
          />
        ) : null}
      </View>

      <Card className="gap-1 p-4">
        <Card.Title className="text-base font-bold">Mint account (read from Solana)</Card.Title>
        {chain ? (
          <>
            <Text className="text-sm text-neutral-700 dark:text-neutral-300">Program: {chain.program}</Text>
            <Text className="text-sm text-neutral-700 dark:text-neutral-300">
              Mint authority: {chain.mint_authority ? shortAddress(chain.mint_authority) : 'none (fixed supply)'}
            </Text>
            <Text className="text-sm text-neutral-700 dark:text-neutral-300">
              Freeze authority: {chain.freeze_authority ? shortAddress(chain.freeze_authority) : 'none'}
            </Text>
            <Text className="text-sm text-neutral-700 dark:text-neutral-300">
              Token-2022 extensions: {chain.extensions.length ? chain.extensions.join(', ') : 'none'}
            </Text>
          </>
        ) : (
          <Text className="text-sm text-neutral-500">The mint account could not be read just now; flags use Coingecko&apos;s labels.</Text>
        )}
      </Card>

      {watched ? (
        <Button isDisabled variant="outline">
          Watching this exit
        </Button>
      ) : (
        <Button
          accessibilityLabel="Watch this exit"
          onPress={() => {
            watchToken(data, size)
            router.push('/watch')
          }}
        >
          {`Watch this exit at ${formatUsd(size)}`}
        </Button>
      )}

      <ProofBadge proof={proof} proofId={proofId} />
      <Text className="text-center text-xs text-neutral-400">
        Checked {ago(data.as_of)} · {shortAddress(t.mint)}
      </Text>
      <Attribution />
    </ShellUiPage>
  )
}
