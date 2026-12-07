import { buildCheck } from "../lib/check.js";
import { envelope } from "../lib/sign.js";
import { isAddress } from "../lib/sol.js";

export default async function handler(req, res) {
  const mint = String(req.query.mint ?? "").trim();
  if (!isAddress(mint)) return res.status(400).json({ error: "mint must be a Solana address" });
  try {
    const r = await buildCheck(mint);
    if (r.notFound) return res.status(404).json({ error: "Coingecko has no onchain data for this mint on Solana", status: r.status });
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
    return res.status(200).json(envelope(r.payload));
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
