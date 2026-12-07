import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { parseAddress } from '@/features/check/parse-address'
import { Attribution } from '@/features/check/ui/check-ui'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

const EXAMPLES = [
  { label: 'SKR', mint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3' },
  { label: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
]

export default function CheckHome() {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  function go(input: string) {
    const mint = parseAddress(input)
    if (!mint) {
      setError('No Solana token address found in that text.')
      return
    }
    setError(null)
    router.push(`/token/${mint}`)
  }

  return (
    <ShellUiPage>
      <View className="gap-2 pt-2">
        <Text className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">Can you actually sell it?</Text>
        <Text className="text-base leading-6 text-neutral-600 dark:text-neutral-400">
          Scan or paste any Solana token. Bagcheck reads Coingecko&apos;s onchain market data and the mint account itself,
          then tells you in plain words how hard your exit would be.
        </Text>
      </View>

      <Button accessibilityLabel="Scan a QR code" size="lg" onPress={() => router.push('/scan')}>
        <View className="flex-row items-center justify-center gap-2">
          <Ionicons color="#FFFFFF" name="qr-code-outline" size={20} />
          <Button.Label>Scan a QR code</Button.Label>
        </View>
      </Button>

      <View className="gap-3">
        <Text className="text-sm font-semibold text-neutral-500">OR PASTE AN ADDRESS OR LINK</Text>
        <Input
          accessibilityLabel="Token address"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setText}
          onSubmitEditing={() => go(text)}
          placeholder="Mint address, pump.fun or Jupiter link"
          value={text}
        />
        <View className="flex-row gap-3">
          <Button
            className="flex-1"
            variant="outline"
            onPress={async () => {
              const clip = await Clipboard.getStringAsync()
              setText(clip)
              go(clip)
            }}
          >
            Paste
          </Button>
          <Button accessibilityLabel="Check token" className="flex-1" isDisabled={!text.trim()} onPress={() => go(text)}>
            Check
          </Button>
        </View>
        {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
      </View>

      <View className="gap-2">
        <Text className="text-sm font-semibold text-neutral-500">TRY ONE</Text>
        <View className="flex-row flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <Pressable
              accessibilityLabel={`Check ${e.label}`}
              className="rounded-full border border-neutral-300 px-4 py-2 dark:border-neutral-700"
              key={e.mint}
              onPress={() => router.push(`/token/${e.mint}`)}
            >
              <Text className="font-semibold text-neutral-800 dark:text-neutral-200">{e.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
        <Text className="text-sm text-neutral-600 dark:text-neutral-400">
          Every answer comes from the Bagcheck oracle with a post-quantum signature that this phone checks before showing a
          number. Tampered answers are thrown away.
        </Text>
      </View>
      <Attribution />
    </ShellUiPage>
  )
}
