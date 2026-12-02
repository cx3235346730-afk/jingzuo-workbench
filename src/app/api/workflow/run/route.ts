import { apiErrorResponse } from "@/lib/visualflow/api-error";
import { parseJson } from "@/lib/visualflow/http";
import { workflowRunRequestSchema } from "@/lib/visualflow/schemas";
import { startWorkflowStream } from "@/lib/workflow/http";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const { projectId } = await parseJson(request.clone(), workflowRunRequestSchema);
    return startWorkflowStream(request, projectId);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
