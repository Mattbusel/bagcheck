import { publicKey } from "../lib/sign.js";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=3600");
  return res.status(200).json({
    ...publicKey(),
    signed_message: "UTF-8 bytes of envelope.payload",
    library: "qstate (crates.io/crates/qstate, github.com/Mattbusel/qstate), WebAssembly build",
  });
}
