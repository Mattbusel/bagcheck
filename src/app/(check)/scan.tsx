import { CameraView, useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useRef, useState } from 'react'
import { Text, View } from 'react-native'

import { parseAddress } from '@/features/check/parse-address'

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions()
  const [hint, setHint] = useState('Point at a token QR code, a Solana Pay code or a token link.')
  const handled = useRef(false)

  if (!permission) {
    return <View className="flex-1 bg-black" />
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-white p-6 dark:bg-black">
        <Text className="text-center text-base text-neutral-700 dark:text-neutral-300">
          Bagcheck uses the camera only to read QR codes. Nothing is recorded or uploaded.
        </Text>
        <Button onPress={() => void requestPermission()}>Allow camera</Button>
      </View>
    )
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        facing="back"
        onBarcodeScanned={({ data }) => {
          if (handled.current) return
          const mint = parseAddress(data)
          if (!mint) {
            setHint('That QR code has no Solana address in it. Try another.')
            return
          }
          handled.current = true
          router.replace(`/token/${mint}`)
        }}
        style={{ flex: 1 }}
      />
      <View className="absolute inset-x-0 bottom-0 bg-black/70 p-5">
        <Text className="text-center text-base text-white">{hint}</Text>
      </View>
    </View>
  )
}
