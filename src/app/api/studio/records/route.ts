import { createHash } from "node:crypto";
import { readRecords } from "@/server/lib/creative/records";
import { readVideoRecords } from "@/server/lib/video/records";
import { mergeStudioRecords } from "@/lib/studio/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const [images, videos] = await Promise.all([readRecords(), readVideoRecords()]);
  const body = JSON.stringify({ records: mergeStudioRecords(images, videos) });
  const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
  const headers = { "Cache-Control": "private, no-store, max-age=0", ETag: etag };
  if (request.headers.get("if-none-match")?.split(",").some(value => value.trim() === etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
}
