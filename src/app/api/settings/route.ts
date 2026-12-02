import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { requireSupabase, requireUser } from "@/lib/supabase/server";

const settingsSchema = z.object({
  defaultSiteId: z.enum(["MLM", "MLB", "MLA", "MLC", "MCO"]),
  defaultLanguage: z.string().trim().min(2).max(20),
  defaultImageRatio: z.enum(["1:1", "4:5", "3:4", "9:16", "16:9"]),
  defaultImageCount: z.coerce.number().int().min(1).max(10),
});

export async function GET(request: Request) {
  try {
    guardRequest(request, "settings:read", 30);
    const user = await requireUser();
    const supabase = await requireSupabase();
    const { data } = await supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle();
    return apiSuccess(data ?? { default_site_id: "MLM", default_language: "ES-MX", default_image_ratio: "1:1", default_image_count: 10 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    guardRequest(request, "settings:update", 20);
    const user = await requireUser();
    const input = await parseJson(request, settingsSchema);
    const supabase = await requireSupabase();
    const { data, error } = await supabase.from("user_settings").upsert({
      user_id: user.id,
      default_site_id: input.defaultSiteId,
      default_language: input.defaultLanguage,
      default_image_ratio: input.defaultImageRatio,
      default_image_count: input.defaultImageCount,
    }).select("*").single();
    if (error) throw error;
    return apiSuccess(data);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
