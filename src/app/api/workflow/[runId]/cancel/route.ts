import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getWorkflowRun, saveProjectProgress, updateRun } from "@/lib/visualflow/repository";
import { requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ runId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    guardRequest(request, "workflow:cancel", 12);
    const user = await requireUser();
    const { runId } = await context.params;
    const run = await getWorkflowRun(user, runId);
    if (["completed", "failed", "cancelled"].includes(run.status)) {
      throw new VisualFlowError("WORKFLOW_FAILED", "该工作流已经结束", 409, false);
    }
    await updateRun(runId, { status: "cancelled", completed_at: new Date().toISOString(), error_message: "用户取消" });
    await saveProjectProgress(run.project_id, { status: "cancelled", error_message: "用户取消" });
    return apiSuccess({ cancelled: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
