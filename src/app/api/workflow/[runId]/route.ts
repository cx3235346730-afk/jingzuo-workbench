import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getWorkflowRun } from "@/lib/visualflow/repository";
import { requireSupabase, requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ runId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    guardRequest(request, "workflow:read", 90);
    const user = await requireUser();
    const { runId } = await context.params;
    const run = await getWorkflowRun(user, runId);
    const supabase = await requireSupabase();
    const { data: steps } = await supabase.from("workflow_steps").select("*").eq("workflow_run_id", runId).order("step_id");
    return apiSuccess({ run, steps: steps ?? [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
