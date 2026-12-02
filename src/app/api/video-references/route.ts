import { NextResponse } from "next/server";
import { maxReplicateVideoBytes } from "@/lib/video/replicate";
import {
  deleteVideoReference,
  saveVideoReference,
  VideoReferenceAssetError,
} from "@/server/lib/video/reference-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > maxReplicateVideoBytes + 1024 * 1024) {
      return NextResponse.json({ error: "参考视频不能超过 250MB，请压缩后重试。" }, { status: 413 });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "没有收到参考视频，请重新选择文件。" }, { status: 400 });
    }
    return NextResponse.json(await saveVideoReference(file), { status: 201 });
  } catch (error) {
    if (error instanceof VideoReferenceAssetError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "参考视频上传失败，请检查文件后重试。" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const referenceId = new URL(request.url).searchParams.get("id");
  if (!referenceId) return NextResponse.json({ error: "缺少参考视频编号。" }, { status: 400 });
  const deleted = await deleteVideoReference(referenceId);
  return NextResponse.json({ deleted });
}
