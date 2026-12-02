import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { createProject, listProjects } from "@/lib/visualflow/repository";
import { projectInputSchema } from "@/lib/visualflow/schemas";
import { requireUser } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    guardRequest(request, "projects:list", 60);
    const user = await requireUser();
    return apiSuccess(await listProjects(user));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    guardRequest(request, "projects:create", 12);
    const user = await requireUser();
    const input = await parseJson(request, projectInputSchema);
    return apiSuccess(await createProject(user, input), { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
