import type { NextApiRequest, NextApiResponse } from "next";
import { canvasGeminiCookie, canvasGeminiToken } from "@/server/lib/canvas/gemini-access";
import { isDirectOfficeClient } from "@/server/lib/chuhaijiang/office-network";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") return response.status(405).end();
  const peer = request.socket.remoteAddress?.replace(/^::ffff:/, "");
  const local = peer === "::1" || peer === "127.0.0.1" || peer === request.socket.localAddress?.replace(/^::ffff:/, "");
  const token = canvasGeminiToken();
  const site = request.headers["sec-fetch-site"];
  if (token && local && isDirectOfficeClient(request) && (!site || site === "same-origin")) {
    response.setHeader("Set-Cookie", `${canvasGeminiCookie}=${token}; HttpOnly; SameSite=Strict; Path=/api/canvas`);
  }
  return response.status(204).end();
}
