import { NextResponse } from "next/server";
import {
  externalizeWorkspaceAssets,
  getMaxWorkspaceBytes,
  normalizeWorkspace,
  readWorkspace,
  saveWorkspace,
  type WorkspaceState,
} from "@/server/lib/workspace/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  const workspace = await readWorkspace();
  return NextResponse.json(workspace, { headers: NO_STORE });
}

export async function PUT(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > getMaxWorkspaceBytes()) {
    return NextResponse.json({ error: "工作区数据过大，请清理较早的图片附件后重试。" }, { status: 413 });
  }

  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > getMaxWorkspaceBytes()) {
      return NextResponse.json({ error: "工作区数据过大，请清理较早的图片附件后重试。" }, { status: 413 });
    }

    const body = JSON.parse(rawBody) as WorkspaceState;
    const prepared = (await externalizeWorkspaceAssets(normalizeWorkspace(body))) as WorkspaceState;
    const saved = await saveWorkspace(prepared);

    return NextResponse.json(saved, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof SyntaxError ? "工作区数据格式无效。" : error instanceof Error ? error.message : "工作区保存失败。";
    return NextResponse.json({ error: message }, { status: error instanceof SyntaxError ? 400 : 500 });
  }
}
