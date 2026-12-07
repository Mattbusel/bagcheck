// Exit-risk scoring. Pure functions over already-fetched data, so tests can run on fixtures.
//
// Price impact model: selling `v` USD of a token into constant-product liquidity holding L USD in
// total (L/2 on the token side) returns (L/2) * v / (L/2 + v), so the price impact is
// v / (L/2 + v). We apply it to the token's total DEX liquidity across all pools (as a router would
// split the order) and, separately, to the deepest single pool. Concentrated-liquidity pools can be
// deeper or shallower near the current price, so this is an estimate, and it ignores centralized
// exchange order books.

export const impactPct = (usd, liquidityUsd) => {
  if (!(liquidityUsd > 0)) return 100;
  return (usd / (liquidityUsd / 2 + usd)) * 100;
};

export const EXIT_SIZES = [100, 1000, 10000];

const usd = (x) =>
  x === null || x === undefined
    ? "n/a"
    : x >= 1e9
      ? `$${(x / 1e9).toFixed(2)}B`
      : x >= 1e6
        ? `$${(x / 1e6).toFixed(2)}M`
        : x >= 1e3
          ? `$${(x / 1e3).toFixed(1)}K`
          : `$${x.toFixed(2)}`;
const pct = (x, d = 1) => `${x.toFixed(d)}%`;

/**
 * Flags for one token. `t` = { liquidity_usd, holders_top10_pct, cg_mint_authority, cg_freeze_authority,
 * is_honeypot, deepest_pool_created_at, sell_share_pct, flow_trades }, `chain` = mintControls() or null,
 * `now` = Date for pool age.
 */
export function flagsFor(t, chain, now = new Date(), positionUsd = 1000) {
  const f = [];
  const add = (level, code, text) => f.push({ level, code, text });
  const L = t.liquidity_usd ?? 0;

  if (chain?.non_transferable) add("high", "non_transferable", "This token cannot be transferred at all, so it cannot be sold.");
  if (chain?.paused) add("high", "paused", "Transfers of this token are paused by its issuer right now.");
  if (t.is_honeypot === "yes") add("high", "honeypot", "Coingecko flags this token as a honeypot: buys go through, sells may not.");
  const freeze = chain ? chain.freeze_authority : t.cg_freeze_authority === "yes" ? "set" : null;
  if (freeze) add("high", "freeze_authority", "The issuer can freeze your tokens, which would stop you selling. Normal for regulated assets such as USDC or tokenized stocks, a red flag for a memecoin.");
  if (chain?.permanent_delegate) add("high", "permanent_delegate", "A permanent delegate can move or burn anyone's tokens of this mint, including yours.");
  if (chain?.transfer_hook_program) add("high", "transfer_hook", "A custom program runs on every transfer and can refuse a sale.");
  if (L < 10000) add("high", "tiny_liquidity", `Only ${usd(L)} of DEX liquidity in total.`);

  const imp = impactPct(positionUsd, L);
  if (L >= 10000) {
    if (imp > 10) add("high", "deep_impact", `Selling ${usd(positionUsd)} would move the price about ${pct(imp)}.`);
    else if (imp > 3) add("medium", "thin_impact", `Selling ${usd(positionUsd)} would move the price about ${pct(imp)}.`);
  }

  const mintAuth = chain ? chain.mint_authority : t.cg_mint_authority === "yes" ? "set" : null;
  if (mintAuth) add("medium", "mint_authority", "Supply is not fixed: the mint authority can create more tokens.");
  if (chain?.transfer_fee_bps > 0) add("medium", "transfer_fee", `Every transfer, including your sale, pays a ${pct(chain.transfer_fee_bps / 100, 2)} fee to the issuer.`);
  if (t.holders_top10_pct !== null && t.holders_top10_pct !== undefined && t.holders_top10_pct > 50)
    add("medium", "concentrated", `The top 10 wallets hold ${pct(t.holders_top10_pct)} of supply (pools and exchanges included).`);
  if (t.deepest_pool_created_at) {
    const hours = (now - new Date(t.deepest_pool_created_at)) / 36e5;
    if (hours >= 0 && hours < 72) add("medium", "young_pool", `The deepest pool is only ${hours < 24 ? Math.max(1, Math.round(hours)) + " hours" : Math.round(hours / 24) + " days"} old.`);
  }
  if (t.sell_share_pct !== null && t.sell_share_pct !== undefined && t.flow_trades >= 20 && t.sell_share_pct > 60)
    add("medium", "sell_pressure", `Sellers are winning: ${pct(t.sell_share_pct, 0)} of recent trade volume in the deepest pool was sells.`);
  return f;
}

export function verdictFor(flags) {
  const high = flags.filter((x) => x.level === "high").length;
  const med = flags.filter((x) => x.level === "medium").length;
  if (high) return { level: "danger", title: "Hard to exit", summary: `${high} serious ${high === 1 ? "problem" : "problems"} for anyone who wants to sell.` };
  if (med) return { level: "caution", title: "Exit with care", summary: `${med} ${med === 1 ? "thing" : "things"} to know before you size in.` };
  return { level: "clear", title: "Easy to exit", summary: "Deep enough liquidity and no issuer controls over your tokens." };
}

/** Buy/sell split of recent trades in one pool (Coingecko pool trades, newest first). */
export function flowFromTrades(trades) {
  let buy = 0, sell = 0, first = null, last = null;
  for (const t of trades ?? []) {
    const a = t.attributes ?? t;
    const v = Number(a.volume_in_usd ?? 0);
    if (a.kind === "buy") buy += v;
    else if (a.kind === "sell") sell += v;
    const ts = a.block_timestamp;
    if (ts) {
      if (!last || ts > last) last = ts;
      if (!first || ts < first) first = ts;
    }
  }
  const n = (trades ?? []).length;
  const total = buy + sell;
  return {
    trades: n,
    buy_usd: Math.round(buy * 100) / 100,
    sell_usd: Math.round(sell * 100) / 100,
    sell_share_pct: total > 0 ? Math.round((sell / total) * 1000) / 10 : null,
    from: first,
    to: last,
  };
}
