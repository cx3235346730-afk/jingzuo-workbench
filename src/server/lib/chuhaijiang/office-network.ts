import { readFileSync } from "node:fs";
import path from "node:path";
import { isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import { isOfficeWebsiteHost, officeWebsitePort, sharedOfficeOrigin } from "@/lib/chuhaijiang/office";

export function officeProxyKey() {
  const base = process.env.LOCALAPPDATA;
  if (!base) return "";
  try {
    const key = readFileSync(path.join(base, "Jingzuo", "chuhaijiang-office", "private", "proxy.key"), "utf8").trim();
    return /^[a-f0-9]{64}$/.test(key) ? key : "";
  } catch { return ""; }
}

const officeSubnet = new URL(sharedOfficeOrigin).hostname.split(".").slice(0, 3).join(".") + ".";
const address = (value?: string) => value?.replace(/^::ffff:/i, "");

export function isDirectOfficeClient(request: IncomingMessage) {
  const peer = address(request.socket.remoteAddress);
  const host = request.headers.host;
  if (!peer || request.socket.localPort !== officeWebsitePort || !isOfficeWebsiteHost(host)) return false;
  const local = peer === "127.0.0.1" || peer === "::1";
  if (!local && !(isIP(peer) === 4 && peer.startsWith(officeSubnet))) return false;
  const forwarded = request.headers["x-forwarded-for"];
  // Next fills X-Forwarded-For with the peer address for direct connections.
  if (request.headers.forwarded || (forwarded !== undefined && (typeof forwarded !== "string" || address(forwarded) !== peer))) return false;
  if (request.headers["x-forwarded-host"] && request.headers["x-forwarded-host"] !== host) return false;
  return request.method === "GET" || request.headers.origin === "http://" + host;
}
