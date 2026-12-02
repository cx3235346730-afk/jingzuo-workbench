import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { NextRequest } from "next/server";
import { officeOrigin, officeHostOrigin } from "@/lib/chuhaijiang/office";

export const endpoint = new URL("https://mcp.gateway.chuhaijiang.com/mcp/oauth");
export const cookieName = "jingzuo_chuhaijiang";
export const officeFlowCookie = "jingzuo_chj_office_setup";
export const lifetime = 30 * 24 * 60 * 60;
export const callbackPath = "/callback";
const random = () => randomBytes(32).toString("base64url");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

let database: DatabaseSync | undefined;
export function connectionDatabase() {
  if (database) return database;
  const directory = path.join(homedir(), ".jingzuo-workbench");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(path.join(directory, "chuhaijiang.sqlite"));
  connection.exec(`PRAGMA busy_timeout=3000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, origin TEXT NOT NULL, expires INTEGER NOT NULL,
      state TEXT, deadline INTEGER, verifier TEXT, client TEXT, tokens TEXT
    );
    CREATE TABLE IF NOT EXISTS office_grants (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
      code_hash TEXT UNIQUE, deadline INTEGER NOT NULL, device_hash TEXT UNIQUE, device_owner TEXT
    );
    CREATE TABLE IF NOT EXISTS office_sharing (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('reports','publish'))
    );
    CREATE TABLE IF NOT EXISTS publish_items (
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      batch TEXT NOT NULL, item_id TEXT NOT NULL, created INTEGER NOT NULL,
      plan TEXT NOT NULL, result TEXT NOT NULL, attempt TEXT,
      PRIMARY KEY(session_id,batch,item_id)
    )`);
  database = connection;
  return database;
}
const db = connectionDatabase;

export function webOrigin(request: NextRequest) {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const protocol = request.nextUrl.protocol;
  const origin = new URL(protocol + "//" + host);
  return origin.origin;
}

export type Session = { id: string; origin: string; state: string | null; verifier: string | null; client: string | null; tokens: string | null };
export function readSession(request: NextRequest, owner: string, name = cookieName, storage = db()) {
  const token = request.cookies.get(name)?.value;
  if (!token || !/^[0-9A-Za-z_-]{43}$/.test(token)) return;
  if (name === cookieName && webOrigin(request) === officeOrigin) {
    return storage.prepare("SELECT s.* FROM sessions s JOIN office_grants g ON g.session_id=s.id WHERE g.device_hash=? AND g.device_owner=? AND s.expires>?")
      .get(digest(token), owner, Date.now()) as Session | undefined;
  }
  return storage.prepare("SELECT * FROM sessions WHERE id=? AND owner=? AND origin=? AND expires>?")
    .get(digest(token), owner, webOrigin(request), Date.now()) as Session | undefined;
}

export function issueOfficeCode(session: Session, storage = db()) {
  if (session.origin !== officeHostOrigin || !session.tokens) throw new Error("Office setup needs a completed host sign-in");
  const code = randomBytes(6).toString("hex").toUpperCase();
  storage.prepare("INSERT INTO office_grants(session_id,code_hash,deadline) VALUES (?,?,?)")
    .run(session.id, digest(code), Date.now()+10*60_000);
  return code.match(/.{4}/g)!.join("-");
}

export function redeemOfficeCode(input: string, owner: string, storage = db()) {
  const code = input.replace(/[\s-]/g,"").toUpperCase();
  if (!/^[A-F0-9]{12}$/.test(code)) return;
  const token = random();
  const now = Date.now();
  const result = storage.prepare(`UPDATE office_grants SET device_hash=?,device_owner=?,code_hash=NULL
    WHERE code_hash=? AND deadline>? AND device_hash IS NULL
    AND EXISTS (SELECT 1 FROM sessions s WHERE s.id=office_grants.session_id AND s.expires>? AND s.tokens IS NOT NULL)`)
    .run(digest(token), owner, digest(code), now, now);
  return result.changes === 1 ? token : undefined;
}

export function startSession(origin: string, owner: string) {
  const token = random();
  const id = digest(token);
  const state = random();
  const now = Date.now();
  db().prepare("DELETE FROM sessions WHERE id IN (SELECT session_id FROM office_grants WHERE device_hash IS NULL AND deadline<=?)").run(now);
  db().prepare("DELETE FROM sessions WHERE expires<=? OR (tokens IS NULL AND deadline<=?)").run(now, now);
  db().prepare("INSERT INTO sessions (id,owner,origin,expires,state,deadline) VALUES (?,?,?,?,?,?)")
    .run(id, owner, origin, now + lifetime * 1000, state, now + 10 * 60_000);
  return { token, session: { id, origin, state, verifier: null, client: null, tokens: null } satisfies Session };
}

export function consumeState(session: Session, state: string) {
  return db().prepare("UPDATE sessions SET state=NULL WHERE id=? AND state=? AND deadline>?")
    .run(session.id, state, Date.now()).changes === 1;
}
export function forgetSession(session: Session) {
  db().prepare("DELETE FROM sessions WHERE id=?").run(session.id);
}

export function oauthProvider(session: Session, redirect?: (url: URL) => void): OAuthClientProvider {
  function save(field: "client" | "tokens" | "verifier", value: string | null) {
    db().prepare(`UPDATE sessions SET ${field}=? WHERE id=?`).run(value, session.id);
    session[field] = value;
  }
  const redirectUrl = session.origin + callbackPath;
  return {
    redirectUrl,
    clientMetadata: { client_name: "跨境电商视觉创作工作台", redirect_uris: [redirectUrl],
      grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "mcp.full" },
    state: () => session.state ?? "",
    clientInformation: () => session.client ? JSON.parse(session.client) as OAuthClientInformationMixed : undefined,
    saveClientInformation: value => save("client", JSON.stringify(value)),
    tokens: () => session.tokens ? JSON.parse(session.tokens) as OAuthTokens : undefined,
    saveTokens: value => save("tokens", JSON.stringify(value)),
    saveCodeVerifier: value => save("verifier", value),
    codeVerifier: () => { if (!session.verifier) throw new Error("Missing OAuth verifier"); return session.verifier; },
    redirectToAuthorization: url => { if (redirect) redirect(url); },
    invalidateCredentials: scope => {
      if (scope === "all" || scope === "tokens") save("tokens", null);
      if (scope === "all" || scope === "client") save("client", null);
      if (scope === "all" || scope === "verifier") save("verifier", null);
    },
  };
}
