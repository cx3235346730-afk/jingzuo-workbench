import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { duplicateProject } from "@/lib/visualflow/repository";
import { requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    guardRequest(request, "projects:duplicate", 12);
    const user = await requireUser();
    const { id } = await context.params;
    return apiSuccess(await duplicateProject(user, id), { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
