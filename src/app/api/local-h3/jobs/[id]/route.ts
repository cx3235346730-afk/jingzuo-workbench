import { NextResponse } from "next/server";
import { cancelH3Job, getH3Job, H3HttpError } from "@/server/lib/video/local-h3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
type Context = { params: Promise<{ id: string }> };

async function respond(context: Context, cancel = false) {
  try {
    const { id } = await context.params;
    const job = await (cancel ? cancelH3Job(id) : getH3Job(id));
    return NextResponse.json({ job }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "H3 状态读取失败。" }, { status: error instanceof H3HttpError ? error.status : 500 });
  }
}

export async function GET(_request: Request, context: Context) { return respond(context); }
export async function DELETE(_request: Request, context: Context) { return respond(context, true); }
