#!/usr/bin/env bash
# Runs inside reactivecircus/android-emulator-runner: installs Solana Mobile's Fake Wallet and the
# Bagcheck release APK, drives the app with Maestro (check, proof + tamper test, watch + alert,
# connect + Sign-In With Solana through Mobile Wallet Adapter, wallet lookup) and records the screen.
set -u
cd "$(dirname "$0")/.."
OUT=e2e/out
mkdir -p "$OUT"

adb wait-for-device
adb install -r -g dist/fakewallet.apk
adb install -r -g dist/bagcheck.apk
adb shell svc power stayon true
# The software-rendered emulator's Pixel Launcher tends to ANR over the app; nothing here needs the home screen.
sleep 20
adb shell pm disable-user --user 0 com.google.android.apps.nexuslauncher || true
adb shell input keyevent KEYCODE_WAKEUP
adb logcat -c
adb logcat -v time > "$OUT/logcat-full.txt" 2>&1 &
LOGCAT=$!
# Launch check: is the app still alive 20 s after start?
adb shell am start -W -n com.tensorust.bagcheck/.MainActivity > "$OUT/launch.txt" 2>&1
sleep 20
echo "pid after 20s: $(adb shell pidof com.tensorust.bagcheck)" >> "$OUT/launch.txt"
adb exec-out screencap -p > "$OUT/shot-0-launch.png"
adb logcat -d -b crash > "$OUT/crash.txt" 2>&1
adb shell settings put system screen_off_timeout 1800000
{ adb shell wm size; adb shell getprop ro.build.version.release; } > "$OUT/device.txt"

# Warm up Maestro's driver before recording starts.
maestro --version > "$OUT/maestro-version.txt" 2>&1

# Record in segments (screenrecord stops at 180 s).
( for i in 1 2 3 4 5; do adb shell screenrecord --bit-rate 8000000 --time-limit 175 /sdcard/demo$i.mp4; done ) &
REC=$!
sleep 2

dump() {
  adb exec-out uiautomator dump /dev/tty > "$OUT/ui-$1.xml" 2>/dev/null
  adb exec-out screencap -p > "$OUT/shot-$1.png"
}

for f in 1-check 2-hard 3-connect 4-authorize 5-signin 6-approve 7-lookup 8-end; do
  date -u +"%H:%M:%S start $f" >> "$OUT/steps.txt"
  maestro test "e2e/flows/$f.yaml" --debug-output "$OUT/maestro-$f" > "$OUT/maestro-$f.log" 2>&1
  echo "$f exit $?" >> "$OUT/steps.txt"
  dump "$f"
done

kill $REC 2>/dev/null
adb shell pkill -INT screenrecord
sleep 5
for i in 1 2 3 4 5; do adb pull /sdcard/demo$i.mp4 "$OUT/" 2>/dev/null; done
adb logcat -d -b crash >> "$OUT/crash.txt" 2>&1
kill $LOGCAT 2>/dev/null
cat "$OUT/steps.txt"
exit 0
