// Build the signed "bags" payload for a wallet: every holding priced with Coingecko onchain data,
// with an exit estimate for selling the whole position and the mint's issuer controls.
import { cg, num } from "./cg.js";
import { getHoldings, getMints, WSOL } from "./sol.js";
import { flagsFor, impactPct, verdictFor } from "./exit.js";

const round = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const MAX_PRICED = 60;

export async function buildBags(owner, { now = new Date() } = {}) {
  const sources = [];
  const { slot, holdings } = await getHoldings(owner);
  sources.push({ name: "solana-rpc", path: `getTokenAccountsByOwner(${owner}) x2 programs + getBalance`, status: "ok", slot });

  // Price every mint (30 per Coingecko multi call), cap the work for spam-heavy wallets.
  const mints = holdings.map((h) => h.mint).slice(0, MAX_PRICED);
  const priced = {};
  const pools = {};
  for (let i = 0; i < mints.length; i += 30) {
    const r = await cg.multi(mints.slice(i, i + 30));
    sources.push({ name: "coingecko", path: r.path.length > 160 ? r.path.slice(0, 160) + "..." : r.path, status: r.status });
    if (r.status !== 200) continue;
    for (const p of r.body?.included ?? []) if (p.type === "pool") pools[p.id] = p.attributes;
    for (const d of r.body?.data ?? []) priced[d.attributes.address] = d;
  }
  const pricedMints = Object.keys(priced);
  const controls = pricedMints.length ? await getMints(pricedMints).catch(() => ({})) : {};
  if (pricedMints.length) sources.push({ name: "solana-rpc", path: `getMultipleAccounts(${pricedMints.length} mints, jsonParsed)`, status: "ok" });

  const bags = [];
  let unpriced = 0;
  for (const h of holdings) {
    const d = priced[h.mint];
    const price = d ? num(d.attributes.price_usd) : null;
    if (!d || !(price > 0)) {
      unpriced++;
      continue;
    }
    const a = d.attributes;
    const L = num(a.total_reserve_in_usd) ?? 0;
    const value = h.amount * price;
    const top = (d.relationships?.top_pools?.data ?? []).map((x) => pools[x.id]).filter(Boolean);
    const deepest = top.sort((x, y) => num(y.reserve_in_usd) - num(x.reserve_in_usd))[0];
    const chain = h.native ? null : controls[h.mint] ?? null;
    const flags = h.native
      ? []
      : flagsFor({ liquidity_usd: L, deepest_pool_created_at: deepest?.pool_created_at ?? null }, chain, now, Math.max(value, 1));
    if (h.frozen) flags.unshift({ level: "high", code: "frozen_account", text: "Your token account for this mint is frozen right now: you cannot sell." });
    bags.push({
      mint: h.mint,
      native: Boolean(h.native),
      symbol: h.native ? "SOL" : a.symbol,
      name: h.native ? "Solana" : a.name,
      image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
      amount: h.amount,
      price_usd: price,
      value_usd: round(value),
      liquidity_usd: round(L),
      exit_all_impact_pct: round(impactPct(value, L)),
      // What selling the whole bag would return under the same constant-product estimate.
      exit_value_usd: round(value * (1 - impactPct(value, L) / 100)),
      deepest_pool: deepest ? { name: deepest.name, address: deepest.address, reserve_usd: round(num(deepest.reserve_in_usd)) } : null,
      flags,
      verdict: verdictFor(flags),
    });
  }
  bags.sort((x, y) => y.value_usd - x.value_usd);
  return {
    payload: {
      kind: "bags",
      as_of: now.toISOString(),
      owner,
      total_usd: round(bags.reduce((s, b) => s + b.value_usd, 0)),
      total_exit_usd: round(bags.reduce((s, b) => s + b.exit_value_usd, 0)),
      bags,
      unpriced_tokens: unpriced,
      sources,
      attribution: "Market data: CoinGecko (GeckoTerminal onchain API). Holdings and mint controls: Solana mainnet.",
    },
  };
}

export { WSOL };
