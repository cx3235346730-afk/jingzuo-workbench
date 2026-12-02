import { timingSafeEqual } from "node:crypto";
import { officeProxyKey } from "./office-network";
import type { DatabaseSync } from "node:sqlite";
import type { NextRequest } from "next/server";
import { officeHostOrigin, sharedOfficeOrigin, type OfficeScope } from "@/lib/chuhaijiang/office";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { connectionDatabase, webOrigin, type Session } from "./session";

export function isOfficeRequest(request: NextRequest) {
  if (webOrigin(request) !== sharedOfficeOrigin) return false;
  const proof = request.headers.get("x-jingzuo-office");
  const expected = proof && officeProxyKey();
  if (!expected || !proof || !/^[a-f0-9]{64}$/.test(proof) || !timingSafeEqual(Buffer.from(expected), Buffer.from(proof)))
    throw new VisualFlowError("FORBIDDEN", "请通过办公室工作台访问。", 403);
  return true;
}

export function configureOfficeShare(session: Session, scope: OfficeScope | "off", db: DatabaseSync = connectionDatabase()) {
  if (session.origin !== officeHostOrigin || !session.tokens) throw new VisualFlowError("FORBIDDEN", "请在已连接的主机工作台管理共享。", 403);
  if (scope === "off") {
    db.prepare("DELETE FROM office_sharing WHERE singleton=1 AND session_id=?").run(session.id);
  } else {
    db.prepare("INSERT INTO office_sharing(singleton,session_id,scope) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET session_id=excluded.session_id,scope=excluded.scope").run(session.id, scope);
  }
}

export function sharedConnection(db: DatabaseSync = connectionDatabase()) {
  return db.prepare(`SELECT s.*, g.scope FROM office_sharing g JOIN sessions s ON s.id=g.session_id
    WHERE g.singleton=1 AND s.origin=? AND s.tokens IS NOT NULL AND s.expires>?`).get(officeHostOrigin, Date.now()) as (Session & { scope: OfficeScope }) | undefined;
}

export function requireSharedConnection(publish = false) {
  const session = sharedConnection();
  if (!session) throw new VisualFlowError("UPSTREAM_AUTH_ERROR", "主机尚未共享出海匠连接，或授权已过期。", 401);
  if (publish && session.scope !== "publish") throw new VisualFlowError("FORBIDDEN", "办公室当前只开放了数据查看。", 403);
  return session;
}
