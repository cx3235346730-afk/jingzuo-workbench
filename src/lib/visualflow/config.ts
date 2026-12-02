import { z } from "zod";
import { DEFAULT_GPT_MODEL } from "../ai/model-defaults";

const optionalUrl = z.string().url().optional();

const visualFlowEnvSchema = z.object({
  XPRPC_MCP_URL: optionalUrl,
  XPRPC_API_KEY: z.string().min(1).optional(),
  AI_PROVIDER: z.string().default("openai"),
  AI_MODEL: z.string().default(DEFAULT_GPT_MODEL),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_BASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  APP_URL: optionalUrl,
  WORKFLOW_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(50).default(20),
  MCP_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(3000).max(120000).default(45000),
  NEXT_PUBLIC_DEMO_MODE: z.enum(["true", "false"]).default("false"),
});

export type VisualFlowConfig = {
  mcpUrl: string | null;
  mcpApiKey: string | null;
  aiProvider: string;
  aiModel: string;
  openAiApiKey: string | null;
  openAiBaseUrl: string;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  supabaseServiceRoleKey: string | null;
  appUrl: string;
  workflowMaxToolCalls: number;
  mcpRequestTimeoutMs: number;
  demoMode: boolean;
  mcpConfigured: boolean;
  aiConfigured: boolean;
  supabaseConfigured: boolean;
};

export function getVisualFlowConfig(): VisualFlowConfig {
  const parsed = visualFlowEnvSchema.safeParse(process.env);
  const env = parsed.success ? parsed.data : visualFlowEnvSchema.parse({});
  const anonKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? null;

  return {
    mcpUrl: env.XPRPC_MCP_URL ?? null,
    mcpApiKey: env.XPRPC_API_KEY ?? null,
    aiProvider: env.AI_PROVIDER,
    aiModel: env.AI_MODEL,
    openAiApiKey: env.OPENAI_API_KEY ?? null,
    openAiBaseUrl: (env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, ""),
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL ?? null,
    supabaseAnonKey: anonKey,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY ?? null,
    appUrl: (env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
    workflowMaxToolCalls: env.WORKFLOW_MAX_TOOL_CALLS,
    mcpRequestTimeoutMs: env.MCP_REQUEST_TIMEOUT_MS,
    demoMode: env.NEXT_PUBLIC_DEMO_MODE === "true",
    mcpConfigured: Boolean(env.XPRPC_MCP_URL && env.XPRPC_API_KEY),
    aiConfigured: Boolean(env.OPENAI_API_KEY),
    supabaseConfigured: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && anonKey),
  };
}

export function getPublicConfigurationStatus() {
  const config = getVisualFlowConfig();
  return {
    mcpConfigured: config.mcpConfigured,
    aiConfigured: config.aiConfigured,
    supabaseConfigured: config.supabaseConfigured,
    model: config.aiModel,
    demoMode: config.demoMode,
  };
}

