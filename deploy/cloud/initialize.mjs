import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { access, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const domain = process.argv[2];
if (!domain || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)) throw new Error("Usage: node deploy/cloud/initialize.mjs <public-hostname> (no scheme or path)");
const directory = new URL("./", import.meta.url);
for (const name of ["cloud.env", "app.env", "access.txt"]) {
  if (await access(new URL(name, directory)).then(() => true, () => false)) throw new Error(`${name} already exists; initialization never replaces existing secrets.`);
}
const password = randomBytes(24).toString("base64url");
const hash = execFileSync("docker", ["run", "--rm", "-i", "caddy:2", "caddy", "hash-password"], { input: `${password}\n`, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], timeout: 120_000 }).trim();
if (!hash.startsWith("$2")) throw new Error("Caddy did not return a bcrypt password hash.");
const gatewayPassword = randomBytes(24).toString("base64url");
const values = {
  SITE_DOMAIN: domain, WORKBENCH_USER: "studio", WORKBENCH_PASSWORD_HASH: hash,
  POSTGRES_PASSWORD: randomBytes(32).toString("hex"), REDIS_PASSWORD: randomBytes(32).toString("hex"),
  GATEWAY_ADMIN_EMAIL: "admin@sub2api.local", GATEWAY_ADMIN_PASSWORD: gatewayPassword,
  JWT_SECRET: randomBytes(32).toString("hex"), TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
};
await writeFile(new URL("cloud.env", directory), Object.entries(values).map(([key, value]) => `${key}='${value}'`).join("\n") + "\n", { flag: "wx", mode: 0o600 });
await writeFile(new URL("app.env", directory), await readFile(new URL("app.env.example", directory)), { flag: "wx", mode: 0o600 });
await writeFile(new URL("access.txt", directory), `Website: https://${domain}\nWorkspace user: studio\nWorkspace password: ${password}\nGateway administrator: admin@sub2api.local\nGateway password: ${gatewayPassword}\n`, { flag: "wx", mode: 0o600 });
console.log(`Initialized ${fileURLToPath(directory)}. Passwords are stored only in access.txt (owner readable).`);
