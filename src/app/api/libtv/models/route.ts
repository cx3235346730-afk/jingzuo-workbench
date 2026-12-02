import { readCloudCatalog } from "@/server/lib/video/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await readCloudCatalog(), { headers: { "Cache-Control": "no-store" } });
}
