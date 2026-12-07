// Coingecko API client for the Bagcheck oracle. The key lives only in the server environment
// (CG_PRO_API_KEY on Vercel); it never reaches the app or a response.

const NETWORK = "solana";

function endpoint() {
  if (process.env.CG_PRO_API_KEY) return { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key", key: process.env.CG_PRO_API_KEY };
  if (process.env.CG_DEMO_API_KEY) return { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key", key: process.env.CG_DEMO_API_KEY };
  throw new Error("Set CG_PRO_API_KEY or CG_DEMO_API_KEY");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET a Coingecko path. Returns { status, body, path } (path is recorded in the signed payload, without the key). */
export async function cgGet(path, params = {}) {
  const { base, header, key } = endpoint();
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const shown = path + (qs ? "?" + qs : "");
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(base + shown, { headers: { [header]: key, accept: "application/json" } });
    if (res.status === 429 || res.status >= 500) {
      last = res.status;
      await sleep(800 * (attempt + 1));
      continue;
    }
    const body = res.status === 200 ? await res.json() : null;
    return { status: res.status, body, path: shown };
  }
  return { status: last, body: null, path: shown };
}

export const cg = {
  token: (mint) => cgGet(`/onchain/networks/${NETWORK}/tokens/${mint}`, { include: "top_pools" }),
  tokenInfo: (mint) => cgGet(`/onchain/networks/${NETWORK}/tokens/${mint}/info`),
  poolTrades: (pool) => cgGet(`/onchain/networks/${NETWORK}/pools/${pool}/trades`),
  multi: (mints) => cgGet(`/onchain/networks/${NETWORK}/tokens/multi/${mints.join(",")}`, { include: "top_pools" }),
};

export const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));
