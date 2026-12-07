#!/usr/bin/env node
// Local runner: node scripts/cli.js check <mint> | bags <owner> | key
// Reads CG_PRO_API_KEY / CG_DEMO_API_KEY and BAGCHECK_QSTATE_SEED from the environment or oracle/.env.
import { existsSync, readFileSync } from "node:fs";
import { buildCheck } from "../lib/check.js";
import { buildBags } from "../lib/bags.js";
import { envelope, publicKey, verifyEnvelope } from "../lib/sign.js";
import { verifyHybrid } from "../lib/pqverify.js";

const envFile = new URL("../.env", import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === "key") {
  console.log(JSON.stringify(publicKey(), null, 1));
  process.exit(0);
}
const r = cmd === "check" ? await buildCheck(arg) : cmd === "bags" ? await buildBags(arg) : null;
if (!r) {
  console.error("usage: cli.js check <mint> | bags <owner> | key");
  process.exit(2);
}
if (r.notFound) {
  console.error("not found on Coingecko", r.status);
  process.exit(1);
}
const env = envelope(r.payload);
const pk = Buffer.from(publicKey().public_key_b64, "base64");
const t0 = Date.now();
const js = verifyHybrid(pk, new TextEncoder().encode(env.payload), env.context, Buffer.from(env.sig, "base64"));
console.error(`signed in ${env.sign_ms} ms; wasm verify ${verifyEnvelope(env)}; noble verify ${JSON.stringify(js)} in ${Date.now() - t0} ms; envelope ${JSON.stringify(env).length} bytes`);
console.log(JSON.stringify(JSON.parse(env.payload), null, 1));
