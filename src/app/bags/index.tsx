import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { BagsList } from '@/features/bags/bags-list'
import { acceptSignIn, clearSession, useSession } from '@/features/bags/session-store'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { isAddress, parseAddress } from '@/features/check/parse-address'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { createSignInSession } from '@/features/wallet/util/create-sign-in-session'
import { executeWalletSignIn } from '@/features/wallet/util/execute-wallet-sign-in'
import { formatError } from '@/features/wallet/util/format-error'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'

const SIGN_IN_STATEMENT =
  'Sign in to Bagcheck. This proves the wallet is yours so Bagcheck can size exit alerts to your real positions. No transaction, no fee.'

function WatchOnlyLookup() {
  const [text, setText] = useState('')
  const [owner, setOwner] = useState<string | null>(null)
  return (
    <View className="gap-3">
      <Text className="text-sm font-semibold text-neutral-500">OR LOOK UP ANY WALLET (WATCH-ONLY)</Text>
      <Input
        accessibilityLabel="Wallet address"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setText}
        placeholder="Solana wallet address"
        value={text}
      />
      <Button
        accessibilityLabel="Look up wallet"
        isDisabled={!parseAddress(text)}
        variant="outline"
        onPress={() => {
          const a = parseAddress(text)
          if (a && isAddress(a)) setOwner(a)
        }}
      >
        Look up
      </Button>
      {owner ? <BagsList label={`WATCH-ONLY · ${owner.slice(0, 4)}...${owner.slice(-4)}`} owner={owner} /> : null}
    </View>
  )
}

export default function BagsScreen() {
  const wallet = useMobileWallet()
  const { account, connect, signIn } = wallet
  const { cluster } = useAppCluster()
  const session = useSession()
  const signedIn = Boolean(account && session && session.address === String(account.address))

  const signInMutation = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error('Connect a wallet first.')
      const result = await executeWalletSignIn({
        account,
        cluster: cluster.id,
        session: createSignInSession(),
        signIn,
        statement: SIGN_IN_STATEMENT,
      })
      const check = acceptSignIn(account.address, new Uint8Array(result.signedMessage), new Uint8Array(result.signature))
      if (!check.ok) throw new Error(`The wallet returned a signature that does not verify for this address (${check.detail}).`)
      return true
    },
  })

  if (!account) {
    return (
      <ShellUiPage>
        <View className="gap-2 pt-2">
          <Text className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">What are your bags really worth?</Text>
          <Text className="text-base leading-6 text-neutral-600 dark:text-neutral-400">
            Connect your wallet. Bagcheck prices every token you hold with Coingecko and shows what you would actually get
            if you sold, bag by bag, plus anything that could stop the sale.
          </Text>
        </View>
        <WalletUiConnectButton connect={connect} size="lg">
          Connect wallet
        </WalletUiConnectButton>
        <WatchOnlyLookup />
      </ShellUiPage>
    )
  }

  return (
    <ShellUiPage>
      <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />
      {signedIn ? (
        <>
          <View className="flex-row items-center gap-2">
            <Ionicons color="#059669" name="checkmark-done-circle" size={20} />
            <Text className="flex-1 text-sm text-neutral-700 dark:text-neutral-300">
              Signed in. Your wallet&apos;s signature was verified on this phone.
            </Text>
            <Text className="text-sm text-sky-600" onPress={clearSession}>
              Sign out
            </Text>
          </View>
          <BagsList label="YOUR WALLET (MAINNET)" owner={String(account.address)} />
        </>
      ) : (
        <View className="gap-3">
          <Text className="text-base leading-6 text-neutral-700 dark:text-neutral-300">
            Sign in with your wallet to prove it is yours. It is a message signature: no transaction and no fee.
          </Text>
          <Button accessibilityLabel="Sign in with wallet" isDisabled={signInMutation.isPending} size="lg" onPress={() => signInMutation.mutate()}>
            {signInMutation.isPending ? 'Waiting for your wallet...' : 'Sign in with wallet'}
          </Button>
          {signInMutation.isError ? <Text className="text-sm text-red-600">{formatError(signInMutation.error)}</Text> : null}
        </View>
      )}
      <WatchOnlyLookup />
    </ShellUiPage>
  )
}
