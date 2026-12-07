import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation, useQuery } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Image, Pressable, Text, View } from 'react-native'

import { ago, formatPct, formatUsd } from '@/features/check/exit-math'
import { Attribution, VerdictBadge } from '@/features/check/ui/check-ui'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { formatError } from '@/features/wallet/util/format-error'
import { unwatch, useWatchItems, type WatchItem } from '@/features/watch/watch-store'
import { alertsFor, ensureBackgroundTask, runChecks } from '@/features/watch/watch-task'

function WatchRow({ item }: { item: WatchItem }) {
  const b = item.baseline
  const n = item.last
  const liqChange = b.liquidity_usd && n.liquidity_usd !== null ? ((n.liquidity_usd - b.liquidity_usd) / b.liquidity_usd) * 100 : null
  const reasons = alertsFor(item)
  return (
    <Pressable
      accessibilityLabel={`Watched ${item.symbol}`}
      className={`gap-2 rounded-xl border p-3 ${reasons.length ? 'border-red-400' : 'border-neutral-200 dark:border-neutral-800'}`}
      onPress={() => router.push(`/token/${item.mint}`)}
    >
      <View className="flex-row items-center gap-3">
        {item.image ? <Image className="h-9 w-9 rounded-full" source={{ uri: item.image }} /> : <View className="h-9 w-9 rounded-full bg-neutral-200" />}
        <View className="flex-1">
          <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{item.symbol}</Text>
          <Text className="text-xs text-neutral-500">
            your size {formatUsd(item.sizeUsd)} · checked {ago(n.at)}
          </Text>
        </View>
        <Pressable accessibilityLabel={`Stop watching ${item.symbol}`} hitSlop={10} onPress={() => unwatch(item.mint)}>
          <Ionicons color="#9CA3AF" name="close" size={20} />
        </Pressable>
      </View>
      <View className="flex-row items-center gap-2">
        <VerdictBadge level={n.verdict_level} title={n.verdict_title} />
        <Text className="flex-1 text-xs text-neutral-600 dark:text-neutral-400">
          selling {formatUsd(item.sizeUsd)}: {formatPct(n.impact_pct, 2)} impact · liquidity {formatUsd(n.liquidity_usd)}
          {liqChange !== null && Math.abs(liqChange) >= 0.1 ? ` (${liqChange > 0 ? '+' : ''}${formatPct(liqChange)})` : ''}
        </Text>
      </View>
      {reasons.length ? <Text className="text-sm font-semibold text-red-600">Alert: {reasons.join('; ')}</Text> : null}
    </Pressable>
  )
}

export default function WatchScreen() {
  const items = useWatchItems()
  const perm = useQuery({ queryFn: () => Notifications.getPermissionsAsync(), queryKey: ['notif-perm'] })
  const bg = useQuery({ queryFn: () => ensureBackgroundTask(), queryKey: ['bg-task'] })
  const run = useMutation({ mutationFn: () => runChecks(true) })

  return (
    <ShellUiPage>
      <Text className="pt-2 text-base leading-6 text-neutral-700 dark:text-neutral-300">
        Bagcheck re-checks every watched token in the background, about every 15 minutes when Android allows, and notifies
        you when your exit gets worse: liquidity down 25% or more, a worse verdict, a new issuer control, or a 20% price
        move. Each re-check is a fresh, signed answer verified on this phone.
      </Text>

      {perm.data && !perm.data.granted ? (
        <Button
          accessibilityLabel="Allow notifications"
          variant="outline"
          onPress={async () => {
            await Notifications.requestPermissionsAsync()
            void perm.refetch()
          }}
        >
          Allow notifications
        </Button>
      ) : null}

      <View className="flex-row items-center gap-2">
        <Ionicons color={bg.data ? '#059669' : '#9CA3AF'} name="sync-circle" size={18} />
        <Text className="text-xs text-neutral-500">
          {bg.data ? 'Background checks scheduled' : 'Background checks unavailable on this device right now'} ·{' '}
          {perm.data?.granted ? 'notifications on' : 'notifications off'}
        </Text>
      </View>

      {items.length === 0 ? (
        <Text className="text-neutral-600 dark:text-neutral-400">
          Nothing watched yet. Check a token and tap &quot;Watch this exit&quot;, or watch every bag from the Bags tab.
        </Text>
      ) : (
        <>
          <Button accessibilityLabel="Check now" isDisabled={run.isPending} onPress={() => run.mutate()}>
            {run.isPending ? 'Checking...' : `Check all ${items.length} now`}
          </Button>
          {run.data ? (
            <Text className="text-xs text-neutral-500">
              {run.data.checked} checked, {run.data.alerts} new {run.data.alerts === 1 ? 'alert' : 'alerts'}
              {run.data.failed ? `, ${run.data.failed} failed` : ''}
            </Text>
          ) : null}
          {run.isError ? <Text className="text-sm text-red-600">{formatError(run.error)}</Text> : null}
          {items.map((i) => (
            <WatchRow item={i} key={i.mint} />
          ))}
        </>
      )}
      <Attribution />
    </ShellUiPage>
  )
}
