import { apiErrorResponse } from "@/lib/visualflow/api-error";
import { getWorkflowRun } from "@/lib/visualflow/repository";
import { requireUser } from "@/lib/supabase/server";
import { startWorkflowStream } from "@/lib/workflow/http";

type Context = { params: Promise<{ runId: string }> };
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { runId } = await context.params;
    const run = await getWorkflowRun(user, runId);
    return startWorkflowStream(request, run.project_id);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
