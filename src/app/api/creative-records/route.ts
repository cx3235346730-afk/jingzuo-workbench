import { NextResponse } from "next/server";
import { stripVideoProviderLinks } from "@/lib/video/public-record";
import { normalizeRecord, prependRecords, readRecords } from "@/server/lib/creative/records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  return NextResponse.json(stripVideoProviderLinks({ records: await readRecords() }), { headers: NO_STORE });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { records?: unknown[] };
    const incoming = Array.isArray(body.records) ? body.records.map(normalizeRecord).filter((record): record is NonNullable<typeof record> => Boolean(record)) : [];

    if (!incoming.length) {
      return NextResponse.json({ error: "没有可保存的作品记录。" }, { status: 400 });
    }

    const saved = await prependRecords(incoming);
    return NextResponse.json(stripVideoProviderLinks({ saved }));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "作品记录保存失败。" }, { status: 500 });
  }
}
