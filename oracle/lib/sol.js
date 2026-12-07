// Solana mainnet reads: mint accounts (authorities + Token-2022 extensions) and wallet holdings.

const RPC = () => process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const WSOL = "So11111111111111111111111111111111111111112";

export async function rpc(method, params) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(RPC(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (res.status === 429 || res.status >= 500) {
      last = new Error(`Solana RPC ${res.status} on ${method}`);
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      continue;
    }
    const j = await res.json();
    if (j.error) throw new Error(`Solana RPC ${method}: ${j.error.message}`);
    return j.result;
  }
  throw last;
}

/** Summarise a jsonParsed mint account: who can mint, freeze, move or block transfers. */
export function mintControls(account) {
  if (!account) return null;
  const parsed = account.data?.parsed;
  if (!parsed || parsed.type !== "mint") return null;
  const info = parsed.info;
  const ext = info.extensions ?? [];
  const find = (name) => ext.find((e) => e.extension === name);
  const fee = find("transferFeeConfig")?.state;
  const feeBps = fee ? Math.max(Number(fee.newerTransferFee?.transferFeeBasisPoints ?? 0), Number(fee.olderTransferFee?.transferFeeBasisPoints ?? 0)) : 0;
  const hook = find("transferHook")?.state?.programId ?? null;
  const pausable = ext.find((e) => /pausable/i.test(e.extension));
  return {
    program: account.owner === TOKEN_2022_PROGRAM ? "token-2022" : account.owner === TOKEN_PROGRAM ? "spl-token" : account.owner,
    decimals: info.decimals,
    supply: info.supply,
    mint_authority: info.mintAuthority ?? null,
    freeze_authority: info.freezeAuthority ?? null,
    extensions: ext.map((e) => e.extension).sort(),
    permanent_delegate: find("permanentDelegate")?.state?.delegate ?? null,
    transfer_fee_bps: feeBps,
    transfer_hook_program: hook,
    non_transferable: Boolean(find("nonTransferable")),
    paused: Boolean(pausable?.state?.paused),
  };
}

export async function getMint(mint) {
  const r = await rpc("getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }]);
  return { slot: r?.context?.slot ?? null, controls: mintControls(r?.value) };
}

export async function getMints(mints) {
  const out = {};
  for (let i = 0; i < mints.length; i += 100) {
    const chunk = mints.slice(i, i + 100);
    const r = await rpc("getMultipleAccounts", [chunk, { encoding: "jsonParsed", commitment: "confirmed" }]);
    chunk.forEach((m, k) => (out[m] = mintControls(r.value[k])));
  }
  return out;
}

/** Every token the wallet holds (both token programs) plus native SOL. */
export async function getHoldings(owner) {
  const [a, b, bal] = await Promise.all([
    rpc("getTokenAccountsByOwner", [owner, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }]),
    rpc("getTokenAccountsByOwner", [owner, { programId: TOKEN_2022_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }]),
    rpc("getBalance", [owner, { commitment: "confirmed" }]),
  ]);
  const byMint = new Map();
  for (const acc of [...(a?.value ?? []), ...(b?.value ?? [])]) {
    const info = acc.account?.data?.parsed?.info;
    if (!info) continue;
    const amt = Number(info.tokenAmount?.uiAmountString ?? 0);
    if (!(amt > 0)) continue;
    const prev = byMint.get(info.mint);
    byMint.set(info.mint, { mint: info.mint, amount: (prev?.amount ?? 0) + amt, frozen: (prev?.frozen ?? false) || info.state === "frozen" });
  }
  const sol = Number(bal?.value ?? 0) / 1e9;
  if (sol > 0) {
    const prev = byMint.get(WSOL);
    byMint.set(WSOL, { mint: WSOL, amount: (prev?.amount ?? 0) + sol, frozen: false, native: true });
  }
  return { slot: bal?.context?.slot ?? null, holdings: [...byMint.values()] };
}

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isAddress = (s) => typeof s === "string" && B58.test(s);
