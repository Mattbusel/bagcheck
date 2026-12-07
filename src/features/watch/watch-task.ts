// Background re-checks of watched tokens. Android runs the task through WorkManager about every 15
// minutes (when the OS allows); "Check now" runs the same code in the foreground.
import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'

import { formatPct, formatUsd } from '@/features/check/exit-math'
import { fetchCheck } from '@/features/oracle/oracle-client'
import type { VerdictLevel } from '@/features/oracle/oracle-types'
import { getWatchItems, snapshotFrom, updateWatchItem, type WatchItem } from '@/features/watch/watch-store'

export const WATCH_TASK = 'bagcheck-watch-task'
export const ALERT_CHANNEL = 'exit-alerts'
const RANK: Record<VerdictLevel, number> = { clear: 0, caution: 1, danger: 2 }

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

TaskManager.defineTask(WATCH_TASK, async () => {
  try {
    await runChecks(false)
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function setupNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
      importance: Notifications.AndroidImportance.HIGH,
      name: 'Exit alerts',
    })
  }
}

export async function ensureBackgroundTask() {
  const status = await BackgroundTask.getStatusAsync()
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
    return false
  }
  if (!(await TaskManager.isTaskRegisteredAsync(WATCH_TASK))) {
    await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: 15 })
  }
  return true
}

/** Why this item deserves an alert now, compared with when the user started watching it. */
export function alertsFor(item: WatchItem): string[] {
  const out: string[] = []
  const b = item.baseline
  const n = item.last
  if (b.liquidity_usd && n.liquidity_usd !== null && n.liquidity_usd <= b.liquidity_usd * 0.75) {
    const drop = ((b.liquidity_usd - n.liquidity_usd) / b.liquidity_usd) * 100
    out.push(`liquidity down ${formatPct(drop, 0)} (${formatUsd(b.liquidity_usd)} to ${formatUsd(n.liquidity_usd)})`)
  }
  if (RANK[n.verdict_level] > RANK[b.verdict_level]) {
    out.push(`verdict went from "${b.verdict_title}" to "${n.verdict_title}"`)
  }
  const added = n.flag_codes.filter((c) => !b.flag_codes.includes(c))
  if (added.length) {
    out.push(`new: ${added.join(', ').replace(/_/g, ' ')}`)
  }
  if (b.price_usd && n.price_usd !== null && Math.abs(n.price_usd / b.price_usd - 1) >= 0.2) {
    out.push(`price ${n.price_usd > b.price_usd ? 'up' : 'down'} ${formatPct(Math.abs(n.price_usd / b.price_usd - 1) * 100, 0)}`)
  }
  return out
}

async function notify(title: string, body: string, data: Record<string, string>) {
  await Notifications.scheduleNotificationAsync({
    content: { body, data, title },
    trigger: Platform.OS === 'android' ? { channelId: ALERT_CHANNEL } : null,
  })
}

export type CheckRun = { checked: number; alerts: number; failed: number; lines: string[] }

export async function runChecks(manual: boolean): Promise<CheckRun> {
  const items = getWatchItems()
  const run: CheckRun = { checked: 0, alerts: 0, failed: 0, lines: [] }
  for (const item of items) {
    try {
      const r = await fetchCheck(item.mint)
      const last = snapshotFrom(r.payload, item.sizeUsd)
      const next = { ...item, last }
      const reasons = alertsFor(next)
      run.checked++
      const signature = reasons.join('|')
      const isNew = reasons.length > 0 && signature !== item.lastAlert
      updateWatchItem(item.mint, { last, lastAlert: reasons.length ? signature : null })
      run.lines.push(`${item.symbol}: selling ${formatUsd(item.sizeUsd)} moves the price ${formatPct(last.impact_pct, 2)}${reasons.length ? ' (' + reasons[0] + ')' : ''}`)
      if (isNew) {
        run.alerts++
        await notify(
          `${item.symbol}: your exit got worse`,
          `${reasons.join('; ')}. Selling ${formatUsd(item.sizeUsd)} now moves the price about ${formatPct(last.impact_pct)}.`,
          { mint: item.mint },
        )
      }
    } catch {
      run.failed++
    }
  }
  if (manual && items.length) {
    await notify(
      run.alerts ? `Bagcheck: ${run.alerts} exit ${run.alerts === 1 ? 'alert' : 'alerts'}` : `Bagcheck: ${run.checked} exits checked, nothing got worse`,
      run.lines.slice(0, 4).join('\n') || 'No answers from the oracle.',
      { mint: items[0].mint },
    )
  }
  return run
}
