# Bagcheck

**Can you actually sell it?** Bagcheck is a native Android app for Solana Seeker that checks the exit on any Solana token before you buy, prices your wallet at what you would really get if you sold, and pings you when an exit gets thinner.

- **Scan or paste** a token (QR code, Solana Pay code, pump.fun / Jupiter / DexScreener link or mint address). Bagcheck reads Coingecko's onchain data and the mint account on Solana and answers in plain words: *Easy to exit*, *Exit with care* or *Hard to exit*, with the reasons.
- **Bags:** connect your wallet with Mobile Wallet Adapter and sign in (Sign-In With Solana, verified on the phone). Every holding is priced with Coingecko and shown twice: the screen value, and what selling it would return given the DEX liquidity behind it.
- **Watch:** one tap watches an exit at your size. A background task re-checks it (about every 15 minutes, when Android allows) and sends a notification when liquidity drops 25%+, the verdict gets worse, a new issuer control appears, or the price moves 20%.
- **Signed answers:** the app never holds a Coingecko key; a small backend does. So you don't have to trust that backend, every answer carries a post-quantum hybrid signature from [qstate](https://github.com/Mattbusel/qstate) that the phone verifies against a key pinned in the APK before it shows a number. Change one character and it is rejected (there is a tamper test in the app).

**APK:** see [Releases](https://github.com/Mattbusel/bagcheck/releases) · **Demo video:** linked in the release notes · **Oracle:** https://bagcheck-oracle.vercel.app/api/key

Built for Long Tail, the Coingecko API x Superteam Solana hackathon (Seeker Mobile Apps track). The whole project was written during the hackathon (repo created December 7, 2026), starting from the official `expo-kit-wallet` template (`npx solana-mobile@latest create`).

## What it checks

| Signal | Source | Why it matters for your exit |
| --- | --- | --- |
| Price impact of selling $100 / $1K / $10K (or your whole bag) | Coingecko token + pools (`total_reserve_in_usd`, pool `reserve_in_usd`) | The price on screen is not what you get. Estimated with a constant-product model across all DEX liquidity and through the deepest pool. |
| Freeze authority, mint authority | Solana mint account (`getAccountInfo`, jsonParsed), cross-checked with Coingecko token info | A freeze authority can stop you selling; a mint authority can dilute you. |
| Token-2022 permanent delegate, transfer hook, transfer fee, non-transferable, paused | Solana mint account extensions | Issuer controls that can move your tokens, block a sale or tax it. |
| Top-10 holder share, holder count, honeypot flag, GT score | Coingecko token info | Concentration and known traps. |
| Deepest pool age, 24h buys/sells | Coingecko pools | Young pools and one-sided flow. |
| Buy vs sell volume of the last 300 trades | Coingecko pool trades | Who is winning right now. |

Verdict: any serious problem (freeze authority, permanent delegate, transfer hook, non-transferable, paused, honeypot, under $10K of liquidity, or over 10% impact on $1K) is *Hard to exit*; any caution item (mint authority, transfer fee, top-10 over 50%, pool under 72 h old, 3-10% impact on $1K, sells over 60% of recent volume) is *Exit with care*; otherwise *Easy to exit*. The rules are in [`oracle/lib/exit.js`](oracle/lib/exit.js) with tests in [`oracle/test/exit.test.js`](oracle/test/exit.test.js).

## How Coingecko API is used

Coingecko data is the core of every screen. The oracle calls the Coingecko onchain (GeckoTerminal) API on Solana:

- `GET /onchain/networks/solana/tokens/{mint}?include=top_pools`: price, FDV, market cap, total DEX liquidity, 24h volume and the top pools with reserves, age, 24h transactions and price change.
- `GET /onchain/networks/solana/tokens/{mint}/info`: mint and freeze authority labels, holders and top-10 distribution, honeypot flag, GT score.
- `GET /onchain/networks/solana/pools/{pool}/trades`: the last 300 trades in the deepest pool, split into buy and sell volume.
- `GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools`: prices and liquidity for every token in a wallet, 30 at a time.

The key stays on the server ([`oracle/`](oracle), a Vercel function), never in the APK or this repo. Responses are cached for 60 s at the edge. Coingecko is credited on every screen that shows its data ("Data provided by CoinGecko").

## How Solana Mobile is used

- **Mobile Wallet Adapter** (via `@wallet-ui/react-native-kit`): connect, then **Sign-In With Solana**. The app verifies the wallet's Ed25519 signature itself before treating the wallet as yours. Works with any MWA wallet and with Solana Mobile's Fake Wallet.
- **Seeker features:** the account card shows the wallet's `.skr` domain and a *Seeker verified* badge when it holds a Seeker Genesis Token (`@solana-mobile/skr-domain`, `@solana-mobile/skr-genesis-token`). SKR is the first token in "Try one".
- **Solana onchain data:** holdings (`getTokenAccountsByOwner` for both token programs, `getBalance`) and mint accounts (`getAccountInfo`, `getMultipleAccounts`) on mainnet.
- **Phone-only features:** camera QR scanning (`expo-camera`), background re-checks (`expo-background-task`, WorkManager) and local notifications (`expo-notifications`) that open the token when tapped.

## Signed answers (qstate)

[qstate](https://github.com/Mattbusel/qstate) is Tensorust's Rust library for hybrid post-quantum signatures: FIPS 204 ML-DSA combined with FIPS 205 SLH-DSA, so a signature stands as long as either scheme does. Its CI validates both halves against NIST ACVP test vectors and fuzzes its decoders on every run; it supports 51 parameter suites (36 hybrid, 3 ML-DSA, 12 SLH-DSA).

- The oracle signs the exact JSON it returns with qstate's WebAssembly build, suite `ML-DSA-65 + SLH-DSA-SHA2-128s` (11,167-byte signature), context `bagcheck.oracle.v1`.
- The app verifies both halves in pure JavaScript with [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) ([`src/features/oracle/pq-verify.ts`](src/features/oracle/pq-verify.ts)) against the key pinned in [`oracle-key.ts`](src/features/oracle/oracle-key.ts), and discards anything that fails. The Proof screen shows the result, timings, every source the oracle read, and a one-character tamper test.
- Measured with `node oracle/scripts/cli.js check <mint>` on a desktop: signing about 390 ms (WASM), JavaScript verification of both halves about 25 ms.

Anyone can check an answer: `GET https://bagcheck-oracle.vercel.app/api/check?mint=...` returns `{payload, sig, suite, context, key}`; verify `sig` over the UTF-8 bytes of `payload` with the key from `/api/key` ([`oracle/lib/pqverify.js`](oracle/lib/pqverify.js) is a 40-line verifier).

## Run it

**Install the APK** from [Releases](https://github.com/Mattbusel/bagcheck/releases) on a Seeker or any Android 10+ phone or emulator. To try the wallet flow without a real wallet, install Solana Mobile's [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) (`fakewallet-v1-release.apk`). The app talks to the hosted oracle, so no setup is needed.

**Build the app** (Node 22, JDK 17, Android SDK):

```bash
npm install
npx expo prebuild -p android
cd android && ./gradlew assembleRelease     # android/app/build/outputs/apk/release/app-release.apk
# or a development build on a connected device: npm run android
```

**Run your own oracle** (point `ORACLE_URL` and the pinned key in `src/features/oracle/oracle-key.ts` at it):

```bash
cd oracle
cp .env.example .env        # CG_PRO_API_KEY or CG_DEMO_API_KEY, BAGCHECK_QSTATE_SEED (64 hex chars)
npm install && npm test
node scripts/cli.js key                         # your public key for oracle-key.ts
node scripts/cli.js check SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3
node scripts/cli.js bags <wallet address>
npx vercel deploy --prod                        # set the two env vars in Vercel first
```

**CI** ([`.github/workflows/android.yml`](.github/workflows/android.yml)): type-check, release APK build, then an Android 14 emulator run that installs the APK and Fake Wallet and drives the whole app with [Maestro](e2e/flows) (check, proof and tamper test, watch and alert, connect and Sign-In With Solana, wallet lookup) while recording the screen. The demo video is that recording.

## Project layout

```
src/app/(check)      Check tab: scan, paste, exit check, proof screen
src/app/bags         Bags tab: connect + Sign-In With Solana, wallet exit values, watch-only lookup
src/app/watch        Watch tab: watched exits, Check now, alert status
src/features/oracle  Oracle client, pinned key, on-device post-quantum verifier
src/features/watch   Watch store (MMKV) and background task + notifications
oracle/              Vercel functions: /api/check, /api/bags, /api/key (Coingecko + Solana RPC, qstate signing)
e2e/                 Maestro flows and the emulator recording script used in CI
```

## Limits

- Price impact is an estimate from pool reserves (constant-product); concentrated-liquidity pools can be deeper or shallower near the price, and centralized exchanges are not counted.
- Top-10 holder share includes pool and exchange wallets.
- Background checks run when Android schedules them (WorkManager, 15-minute minimum).
- Not investment advice.

License: Apache-2.0 ([LICENSE](LICENSE)). Built by [Tensorust](https://github.com/Mattbusel).
