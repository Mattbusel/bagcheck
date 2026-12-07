// Build the signed "check" payload for one mint: Coingecko onchain data + the mint account read
// from Solana, scored for how hard it would be to sell.
import { cg, num } from "./cg.js";
import { getMint } from "./sol.js";
import { EXIT_SIZES, flagsFor, flowFromTrades, impactPct, verdictFor } from "./exit.js";

const round = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

export async function buildCheck(mint, { now = new Date() } = {}) {
  const sources = [];
  const [tok, info, chain] = await Promise.all([cg.token(mint), cg.tokenInfo(mint), getMint(mint).catch((e) => ({ error: String(e.message || e) }))]);
  sources.push({ name: "coingecko", path: tok.path, status: tok.status }, { name: "coingecko", path: info.path, status: info.status });
  sources.push({ name: "solana-rpc", path: `getAccountInfo(${mint}, jsonParsed)`, status: chain.error ? "error" : "ok", slot: chain.slot ?? null });
  if (tok.status !== 200 || !tok.body?.data) return { notFound: true, status: tok.status, sources };

  const a = tok.body.data.attributes;
  const pools = (tok.body.included ?? [])
    .filter((x) => x.type === "pool")
    .map((p) => {
      const pa = p.attributes;
      const h24 = pa.transactions?.h24 ?? {};
      return {
        address: pa.address,
        name: pa.name,
        dex: p.relationships?.dex?.data?.id ?? null,
        reserve_usd: round(num(pa.reserve_in_usd)),
        created_at: pa.pool_created_at ?? null,
        volume24_usd: round(num(pa.volume_usd?.h24)),
        buys24: h24.buys ?? null,
        sells24: h24.sells ?? null,
        buyers24: h24.buyers ?? null,
        sellers24: h24.sellers ?? null,
        price_change24_pct: num(pa.price_change_percentage?.h24),
      };
    })
    .sort((x, y) => (y.reserve_usd ?? 0) - (x.reserve_usd ?? 0));
  const deepest = pools[0] ?? null;

  let flow = null;
  if (deepest) {
    const tr = await cg.poolTrades(deepest.address);
    sources.push({ name: "coingecko", path: tr.path, status: tr.status });
    if (tr.status === 200) flow = { pool: deepest.address, ...flowFromTrades(tr.body?.data) };
  }

  const ia = info.status === 200 ? info.body?.data?.attributes ?? {} : {};
  const liquidity = num(a.total_reserve_in_usd);
  const token = {
    mint,
    name: a.name,
    symbol: a.symbol,
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    decimals: a.decimals,
    coingecko_coin_id: a.coingecko_coin_id ?? null,
    price_usd: num(a.price_usd),
    fdv_usd: round(num(a.fdv_usd)),
    market_cap_usd: round(num(a.market_cap_usd)),
    liquidity_usd: round(liquidity),
    volume24_usd: round(num(a.volume_usd?.h24)),
    gt_score: round(num(ia.gt_score), 1),
    gt_verified: ia.gt_verified ?? null,
  };
  const holders = {
    count: ia.holders?.count ?? null,
    top10_pct: round(num(ia.holders?.distribution_percentage?.top_10)),
    developer_pct: round(num(ia.developer_holding_percentage)),
  };
  const facts = {
    liquidity_usd: liquidity,
    holders_top10_pct: holders.top10_pct,
    cg_mint_authority: ia.mint_authority ?? null,
    cg_freeze_authority: ia.freeze_authority ?? null,
    is_honeypot: ia.is_honeypot ?? null,
    deepest_pool_created_at: deepest?.created_at ?? null,
    sell_share_pct: flow?.sell_share_pct ?? null,
    flow_trades: flow?.trades ?? 0,
  };
  const controls = chain.controls ?? null;
  const flags = flagsFor(facts, controls, now, 1000);
  const exit = {
    model: "constant-product estimate over all DEX liquidity (router split) and over the deepest pool",
    sizes: EXIT_SIZES.map((usd) => ({
      usd,
      impact_pct: round(impactPct(usd, liquidity ?? 0)),
      deepest_pool_impact_pct: deepest ? round(impactPct(usd, deepest.reserve_usd ?? 0)) : null,
    })),
  };
  return {
    payload: {
      kind: "check",
      as_of: now.toISOString(),
      token,
      holders,
      authorities: {
        coingecko: { mint_authority: ia.mint_authority ?? null, freeze_authority: ia.freeze_authority ?? null, is_honeypot: ia.is_honeypot ?? null },
        chain: controls,
      },
      pools: pools.slice(0, 3),
      recent_flow: flow,
      exit,
      flags,
      verdict: verdictFor(flags),
      sources,
      attribution: "Market data: CoinGecko (GeckoTerminal onchain API). Mint controls: Solana mainnet.",
    },
  };
}
