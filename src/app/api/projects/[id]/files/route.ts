import { randomUUID } from "node:crypto";
import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getProject } from "@/lib/visualflow/repository";
import { fileCategorySchema } from "@/lib/visualflow/schemas";
import { requireSupabase, requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request, context: Context) {
  try {
    guardRequest(request, "files:upload", 15);
    const user = await requireUser();
    const { id } = await context.params;
    await getProject(user, id);
    const form = await request.formData();
    const categoryResult = fileCategorySchema.safeParse(form.get("category"));
    if (!categoryResult.success) throw new VisualFlowError("UPLOAD_INVALID", "请选择正确的素材类型", 400, false);
    const files = form.getAll("files").filter((value): value is File => value instanceof File);
    if (!files.length || files.length > 20) throw new VisualFlowError("UPLOAD_INVALID", "请选择 1 至 20 张图片", 400, false);
    const supabase = await requireSupabase();
    const created = [];

    for (const [index, file] of files.entries()) {
      if (!allowedTypes.has(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
        throw new VisualFlowError("UPLOAD_INVALID", `${file.name} 不是有效的 JPG、PNG 或 WebP 图片（最大 10MB）`, 400, false);
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100) || "image";
      const path = `${user.id}/${id}/${randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("visualflow-projects").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw new VisualFlowError("INTERNAL_ERROR", "素材上传失败，请确认私有存储桶迁移已执行", 500, true);
      const { data, error } = await supabase.from("project_files").insert({
        project_id: id,
        user_id: user.id,
        category: categoryResult.data,
        storage_path: path,
        file_name: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        sort_order: index,
      }).select("*").single();
      if (error || !data) {
        await supabase.storage.from("visualflow-projects").remove([path]);
        throw new VisualFlowError("INTERNAL_ERROR", "素材记录保存失败", 500, true);
      }
      created.push(data);
    }
    return apiSuccess(created, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    guardRequest(request, "files:delete", 30);
    const user = await requireUser();
    const { id } = await context.params;
    await getProject(user, id);
    const fileId = new URL(request.url).searchParams.get("fileId");
    if (!fileId) throw new VisualFlowError("VALIDATION_ERROR", "缺少文件编号", 400, false);
    const supabase = await requireSupabase();
    const { data, error } = await supabase.from("project_files").select("*").eq("id", fileId).eq("project_id", id).eq("user_id", user.id).single();
    if (error || !data) throw new VisualFlowError("NOT_FOUND", "素材不存在", 404, false);
    await supabase.storage.from("visualflow-projects").remove([data.storage_path]);
    await supabase.from("project_files").delete().eq("id", fileId).eq("user_id", user.id);
    return apiSuccess({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
