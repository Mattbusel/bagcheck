import '../global.css'
import '@/features/watch/watch-task'

import Ionicons from '@expo/vector-icons/Ionicons'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ensureBackgroundTask, setupNotifications } from '@/features/watch/watch-task'

export default function Layout() {
  return (
    <AppProviders>
      <AppTabs />
    </AppProviders>
  )
}

function useAlertTaps() {
  useEffect(() => {
    void setupNotifications()
    void ensureBackgroundTask().catch(() => false)
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const mint = response.notification.request.content.data?.mint
      if (typeof mint === 'string' && mint) {
        router.push(`/token/${mint}`)
      }
    })
    return () => sub.remove()
  }, [])
}

function AppTabs() {
  const { backgroundColor, isDark, mutedColor, tintColor } = useTheme()
  useAlertTaps()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor },
        tabBarActiveTintColor: tintColor,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: mutedColor,
        tabBarStyle: {
          backgroundColor,
          borderTopColor: isDark ? '#1F2937' : '#E5E7EB',
        },
      }}
    >
      <Tabs.Screen
        name="(check)"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'scan-circle' : 'scan-circle-outline'} size={size} />
          ),
          title: 'Check',
        }}
      />
      <Tabs.Screen
        name="bags"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'wallet' : 'wallet-outline'} size={size} />
          ),
          title: 'Bags',
        }}
      />
      <Tabs.Screen
        name="watch"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'notifications' : 'notifications-outline'} size={size} />
          ),
          title: 'Watch',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'settings' : 'settings-outline'} size={size} />
          ),
          title: 'Settings',
        }}
      />
    </Tabs>
  )
}
