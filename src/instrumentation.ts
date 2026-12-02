export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const caPath = process.env.NODE_EXTRA_CA_CERTS;
  if (!caPath || !process.env.TK_SUPABASE_URL) return;

  // Node reads extra CAs before --env-file is applied. Honour the same operator
  // setting when bootstrapping the private Symphony gateway from that file.
  const tls = process.getBuiltinModule("tls") as typeof import("node:tls");
  if (typeof tls.setDefaultCACertificates !== "function" || tls.getCACertificates("extra").length) return;
  const { readFile } = process.getBuiltinModule("fs/promises") as typeof import("node:fs/promises");
  const pem = await readFile(caPath, "utf8");
  const certificates = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  if (!certificates?.length) throw new Error("NODE_EXTRA_CA_CERTS 未包含有效的 PEM 证书");
  tls.setDefaultCACertificates([...tls.getCACertificates(), ...certificates]);
}
