import type { NextApiRequest, NextApiResponse } from "next";
import { request as httpRequest, type OutgoingHttpHeaders } from "node:http";
import { pipeline } from "node:stream/promises";
import { officeWebsitePort, sharedOfficeOrigin } from "@/lib/chuhaijiang/office";
import { isDirectOfficeClient, officeProxyKey } from "@/server/lib/chuhaijiang/office-network";

export const config = { api: { bodyParser: false, responseLimit: false } };

// Pages API routes retain the actual TCP peer for the office subnet check.
// The loopback request runs the existing report and publishing authorization.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!isDirectOfficeClient(req)) return res.status(403).json({error:{message:"请从办公室网络访问网站。"}});
  const parts = req.query.parts;
  const batch = Array.isArray(parts) && parts.length === 1 && parts[0] === "batch-publish";
  if (parts !== undefined && !batch) return res.status(404).end();
  if (!(req.method === "GET" || req.method === "POST" || (batch && req.method === "PUT"))) return res.status(405).end();
  const proof = officeProxyKey();
  if (!proof) return res.status(503).json({error:{message:"办公室共享尚未配置，请联系工作台主机管理员。"}});
  const query = new URLSearchParams();
  for (const key of ["view", "batch", "id"]) {
    const value = req.query[key];
    if (typeof value === "string") query.set(key, value);
  }
  const headers: OutgoingHttpHeaders = {
    host: new URL(sharedOfficeOrigin).host, origin: sharedOfficeOrigin, "x-jingzuo-office": proof,
    "x-forwarded-for": req.socket.remoteAddress, "x-forwarded-proto": "http",
  };
  for (const key of ["content-type", "content-length"] as const) {
    if (req.headers[key] !== undefined) headers[key] = req.headers[key];
  }
  const upstream = httpRequest({
    hostname:"127.0.0.1", port:officeWebsitePort, method:req.method, headers,
    path:"/api/chuhaijiang" + (batch ? "/batch-publish" : "") + (query.size ? "?" + query : ""),
  });
  const stop = () => upstream.destroy();
  res.once("close", stop);
  try {
    await new Promise<void>((resolve,reject) => {
      upstream.once("error",reject);
      upstream.once("response", reply => {
        res.status(reply.statusCode ?? 502);
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        pipeline(reply,res).then(resolve,reject);
      });
      req.pipe(upstream);
    });
  } catch {
    if (!res.headersSent && !res.destroyed) res.status(502).json({error:{message:"出海匠暂时无法访问，请稍后刷新。"}});
  } finally { res.off("close",stop); upstream.destroy(); }
}
