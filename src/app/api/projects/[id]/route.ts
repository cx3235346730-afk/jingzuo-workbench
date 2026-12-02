import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { deleteProject, getProject, updateProject } from "@/lib/visualflow/repository";
import { projectUpdateSchema } from "@/lib/visualflow/schemas";
import { requireSupabase, requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    guardRequest(request, "projects:read", 60);
    const user = await requireUser();
    const { id } = await context.params;
    const project = await getProject(user, id);
    const supabase = await requireSupabase();
    const [filesResult, runsResult] = await Promise.all([
      supabase.from("project_files").select("*").eq("project_id", id).eq("user_id", user.id).order("sort_order"),
      supabase.from("workflow_runs").select("*").eq("project_id", id).eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    ]);
    const latestRunId = runsResult.data?.[0]?.id as string | undefined;
    const stepsResult = latestRunId
      ? await supabase.from("workflow_steps").select("*").eq("workflow_run_id", latestRunId).order("step_id")
      : { data: [] };
    return apiSuccess({ project, files: filesResult.data ?? [], runs: runsResult.data ?? [], steps: stepsResult.data ?? [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    guardRequest(request, "projects:update", 30);
    const user = await requireUser();
    const { id } = await context.params;
    const input = await parseJson(request, projectUpdateSchema);
    return apiSuccess(await updateProject(user, id, input));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    guardRequest(request, "projects:delete", 12);
    const user = await requireUser();
    const { id } = await context.params;
    await getProject(user, id);
    const supabase = await requireSupabase();
    const { data: files } = await supabase.from("project_files").select("storage_path").eq("project_id", id).eq("user_id", user.id);
    const paths = (files ?? []).map((file) => file.storage_path as string);
    if (paths.length) await supabase.storage.from("visualflow-projects").remove(paths);
    await deleteProject(user, id);
    return apiSuccess({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
