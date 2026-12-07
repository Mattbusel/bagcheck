import { test } from "node:test";
import assert from "node:assert/strict";
import { flagsFor, flowFromTrades, impactPct, verdictFor } from "../lib/exit.js";

test("impact model: selling v into L of constant-product liquidity", () => {
  assert.equal(impactPct(1000, 2000), 50); // v / (L/2 + v) = 1000 / 2000
  assert.ok(Math.abs(impactPct(1000, 1_000_000) - 0.1996) < 1e-3);
  assert.equal(impactPct(100, 0), 100);
});

const clean = { liquidity_usd: 5_000_000, holders_top10_pct: 20, cg_mint_authority: "no", cg_freeze_authority: "no", is_honeypot: "no", deepest_pool_created_at: "2024-01-01T00:00:00Z", sell_share_pct: 50, flow_trades: 300 };
const now = new Date("2026-12-07T12:00:00Z");

test("deep, renounced token is an easy exit", () => {
  const chain = { mint_authority: null, freeze_authority: null, permanent_delegate: null, transfer_hook_program: null, transfer_fee_bps: 0, non_transferable: false, paused: false };
  const f = flagsFor(clean, chain, now);
  assert.deepEqual(f, []);
  assert.equal(verdictFor(f).level, "clear");
});

test("issuer controls read from chain override Coingecko labels", () => {
  const chain = { mint_authority: "Auth111", freeze_authority: "Frz111", permanent_delegate: "Del111", transfer_hook_program: null, transfer_fee_bps: 150, non_transferable: false, paused: false };
  const codes = flagsFor(clean, chain, now).map((x) => x.code);
  assert.ok(codes.includes("freeze_authority") && codes.includes("permanent_delegate") && codes.includes("mint_authority") && codes.includes("transfer_fee"));
  assert.equal(verdictFor(flagsFor(clean, chain, now)).level, "danger");
});

test("thin and young pools are flagged with the position size", () => {
  const t = { ...clean, liquidity_usd: 60_000, deepest_pool_created_at: "2026-12-06T12:00:00Z", sell_share_pct: 72 };
  const f = flagsFor(t, null, now, 1000);
  const codes = f.map((x) => x.code);
  assert.ok(codes.includes("thin_impact"), codes.join());
  assert.ok(codes.includes("young_pool"));
  assert.ok(codes.includes("sell_pressure"));
  assert.match(f.find((x) => x.code === "thin_impact").text, /Selling \$1\.0K would move the price about 3\.2%/);
  assert.equal(verdictFor(f).level, "caution");
});

test("tiny liquidity is always a hard exit", () => {
  const f = flagsFor({ ...clean, liquidity_usd: 4000 }, null, now);
  assert.equal(f[0].code, "tiny_liquidity");
  assert.equal(verdictFor(f).title, "Hard to exit");
});

test("trade flow splits buy and sell volume", () => {
  const f = flowFromTrades([
    { attributes: { kind: "buy", volume_in_usd: "10", block_timestamp: "2026-12-07T10:00:00Z" } },
    { attributes: { kind: "sell", volume_in_usd: "30", block_timestamp: "2026-12-07T09:00:00Z" } },
  ]);
  assert.deepEqual([f.trades, f.buy_usd, f.sell_usd, f.sell_share_pct, f.from, f.to], [2, 10, 30, 75, "2026-12-07T09:00:00Z", "2026-12-07T10:00:00Z"]);
});
