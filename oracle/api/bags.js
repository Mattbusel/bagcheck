import { buildBags } from "../lib/bags.js";
import { envelope } from "../lib/sign.js";
import { isAddress } from "../lib/sol.js";

export default async function handler(req, res) {
  const owner = String(req.query.owner ?? "").trim();
  if (!isAddress(owner)) return res.status(400).json({ error: "owner must be a Solana address" });
  try {
    const r = await buildBags(owner);
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
    return res.status(200).json(envelope(r.payload));
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
