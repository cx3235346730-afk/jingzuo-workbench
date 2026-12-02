import type { User } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/supabase/server";
import { VisualFlowError } from "./api-error";
import type { AnalysisReport, ProjectInput, ProjectUpdate, WorkflowStepStatus } from "./schemas";

export type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  product_name: string;
  platform: string;
  site_id: string;
  target_market: string;
  output_language: string;
  status: "draft" | "analyzing" | "completed" | "failed" | "cancelled";
  current_step: string | null;
  progress: number;
  input_data: ProjectInput;
  result_data: AnalysisReport | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkflowRunRow = {
  id: string;
  project_id: string;
  user_id: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  started_at: string | null;
  completed_at: string | null;
  total_steps: number;
  completed_steps: number;
  model: string;
  error_message: string | null;
  created_at: string;
};

function throwDatabaseError(message: string): never {
  throw new VisualFlowError("INTERNAL_ERROR", message, 500, true);
}

export async function listProjects(user: User) {
  const supabase = await requireSupabase();
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) throwDatabaseError("项目列表读取失败");
  return (data ?? []) as ProjectRow[];
}

export async function getProject(user: User, projectId: string) {
  const supabase = await requireSupabase();
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throwDatabaseError("项目读取失败");
  if (!data) throw new VisualFlowError("NOT_FOUND", "项目不存在或无权访问", 404, false);
  return data as ProjectRow;
}

export async function createProject(user: User, input: ProjectInput) {
  const supabase = await requireSupabase();
  const { data, error } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      name: input.name,
      product_name: input.productName,
      platform: input.platform,
      site_id: input.siteId,
      target_market: input.targetMarket,
      output_language: input.outputLanguage,
      status: "draft",
      current_step: null,
      progress: 0,
      input_data: input,
    })
    .select("*")
    .single();
  if (error || !data) throwDatabaseError("项目创建失败，请确认数据库迁移已执行");
  return data as ProjectRow;
}

export async function updateProject(user: User, projectId: string, input: ProjectUpdate) {
  const current = await getProject(user, projectId);
  const supabase = await requireSupabase();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name) patch.name = input.name;
  if (input.productName) patch.product_name = input.productName;
  if (input.platform) patch.platform = input.platform;
  if (input.siteId) patch.site_id = input.siteId;
  if (input.targetMarket) patch.target_market = input.targetMarket;
  if (input.outputLanguage) patch.output_language = input.outputLanguage;
  if (input.status) patch.status = input.status;
  const inputPatch = { ...input };
  delete inputPatch.status;
  patch.input_data = {
    ...current.input_data,
    ...inputPatch,
    productFacts: { ...current.input_data.productFacts, ...inputPatch.productFacts },
    design: { ...current.input_data.design, ...inputPatch.design },
    forbidden: { ...current.input_data.forbidden, ...inputPatch.forbidden },
    confirmations: { ...current.input_data.confirmations, ...inputPatch.confirmations },
  };
  const { data, error } = await supabase.from("projects").update(patch).eq("id", projectId).eq("user_id", user.id).select("*").single();
  if (error || !data) throwDatabaseError("项目更新失败");
  return data as ProjectRow;
}

export async function deleteProject(user: User, projectId: string) {
  await getProject(user, projectId);
  const supabase = await requireSupabase();
  const { error } = await supabase.from("projects").delete().eq("id", projectId).eq("user_id", user.id);
  if (error) throwDatabaseError("项目删除失败");
}

export async function duplicateProject(user: User, projectId: string) {
  const source = await getProject(user, projectId);
  return createProject(user, { ...source.input_data, name: `${source.name} - 副本` });
}

export async function createWorkflowRun(user: User, project: ProjectRow, model: string, totalSteps: number) {
  const supabase = await requireSupabase();
  const { data, error } = await supabase.from("workflow_runs").insert({
    project_id: project.id,
    user_id: user.id,
    status: "pending",
    total_steps: totalSteps,
    completed_steps: 0,
    model,
  }).select("*").single();
  if (error || !data) throwDatabaseError("工作流创建失败");
  return data as WorkflowRunRow;
}

export async function getWorkflowRun(user: User, runId: string) {
  const supabase = await requireSupabase();
  const { data, error } = await supabase.from("workflow_runs").select("*").eq("id", runId).eq("user_id", user.id).maybeSingle();
  if (error) throwDatabaseError("工作流读取失败");
  if (!data) throw new VisualFlowError("NOT_FOUND", "工作流不存在", 404, false);
  return data as WorkflowRunRow;
}

export async function updateRun(runId: string, patch: Record<string, unknown>) {
  const supabase = await requireSupabase();
  const { error } = await supabase.from("workflow_runs").update(patch).eq("id", runId);
  if (error) throwDatabaseError("工作流状态保存失败");
}

export async function saveWorkflowStep(args: {
  runId: string;
  projectId: string;
  stepId: string;
  stepName: string;
  status: WorkflowStepStatus;
  inputSummary?: unknown;
  outputData?: unknown;
  errorMessage?: string | null;
  retryCount?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  durationMs?: number | null;
}) {
  const supabase = await requireSupabase();
  const { error } = await supabase.from("workflow_steps").upsert({
    workflow_run_id: args.runId,
    project_id: args.projectId,
    step_id: args.stepId,
    step_name: args.stepName,
    status: args.status,
    input_summary: args.inputSummary ?? {},
    output_data: args.outputData ?? {},
    error_message: args.errorMessage ?? null,
    retry_count: args.retryCount ?? 0,
    started_at: args.startedAt ?? null,
    completed_at: args.completedAt ?? null,
    duration_ms: args.durationMs ?? null,
  }, { onConflict: "workflow_run_id,step_id" });
  if (error) throwDatabaseError("工作流步骤保存失败");
}

export async function saveToolCall(args: {
  userId: string;
  runId: string;
  stepId: string;
  projectId: string;
  toolName: string;
  inputSummary: unknown;
  outputSummary: unknown;
  status: string;
  durationMs: number;
  errorMessage?: string | null;
}) {
  const supabase = await requireSupabase();
  const { data: workflowStep, error: stepError } = await supabase
    .from("workflow_steps")
    .select("id")
    .eq("workflow_run_id", args.runId)
    .eq("step_id", args.stepId)
    .single();
  if (stepError || !workflowStep) throwDatabaseError("工具调用关联步骤读取失败");
  const { error } = await supabase.from("tool_calls").insert({
    user_id: args.userId,
    workflow_run_id: args.runId,
    workflow_step_id: workflowStep.id,
    project_id: args.projectId,
    tool_name: args.toolName,
    input_summary: args.inputSummary,
    output_summary: args.outputSummary,
    status: args.status,
    duration_ms: args.durationMs,
    error_message: args.errorMessage ?? null,
  });
  if (error) throwDatabaseError("工具调用摘要保存失败");
}

export async function saveProjectProgress(projectId: string, patch: Record<string, unknown>) {
  const supabase = await requireSupabase();
  const { error } = await supabase.from("projects").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", projectId);
  if (error) throwDatabaseError("项目进度保存失败");
}
