import { apiErrorResponse } from "@/lib/visualflow/api-error";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { guardRequest } from "@/lib/visualflow/http";
import { createWorkflowRun, getProject } from "@/lib/visualflow/repository";
import { requireUser } from "@/lib/supabase/server";
import { executeVisualFlowWorkflow, workflowStepDefinitions, type WorkflowEvent } from "./orchestrator";

const encoder = new TextEncoder();

function encodeEvent(event: WorkflowEvent) {
  return encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

export async function startWorkflowStream(request: Request, projectId: string) {
  try {
    guardRequest(request, "workflow", 5, 60_000);
    const user = await requireUser();
    const project = await getProject(user, projectId);
    const config = getVisualFlowConfig();
    const run = await createWorkflowRun(user, project, config.aiModel, workflowStepDefinitions.length);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encodeEvent({
          type: "status",
          runId: run.id,
          projectId,
          progress: 0,
          status: "running",
          message: "工作流已创建",
        }));

        void executeVisualFlowWorkflow({
          user,
          project,
          run,
          emit: (event) => controller.enqueue(encodeEvent(event)),
        }).catch(() => undefined).finally(() => controller.close());
      },
    });

    return new Response(stream, {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        "Content-Type": "text/event-stream; charset=utf-8",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
