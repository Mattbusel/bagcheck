import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

export default function CheckLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle foregroundColor={foregroundColor} icon="scan-circle-outline" tintColor={tintColor} title="Bagcheck" />
          ),
          title: 'Bagcheck',
        }}
      />
      <Stack.Screen name="scan" options={{ title: 'Scan a token' }} />
      <Stack.Screen name="token/[mint]" options={{ title: 'Exit check' }} />
      <Stack.Screen name="proof" options={{ title: 'Signature proof' }} />
    </Stack>
  )
}
