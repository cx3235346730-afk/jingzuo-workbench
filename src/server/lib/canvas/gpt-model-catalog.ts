import { gptCanvasModelPrefix, object, type GeneratorKind, type ModelOption } from "@/lib/canvas-models";
import { readServerConfig, type ServerConfig } from "../config";

export type GptCanvasKind = Exclude<GeneratorKind, "video">;
type GatewayModel = { id: string; label: string };
type GatewayCatalog = {
  url: string;
  apiKey: string;
  models?: GatewayModel[];
  expires: number;
  pending?: Promise<GatewayModel[] | undefined>;
};

let cached: GatewayCatalog | undefined;

async function discoverModels(config: ServerConfig, refresh: boolean) {
  if (!config.openaiApiKey) return;
  if (!cached || cached.url !== config.openaiBaseUrl || cached.apiKey !== config.openaiApiKey) {
    cached = { url: config.openaiBaseUrl, apiKey: config.openaiApiKey, expires: 0 };
  }
  const entry = cached;
  if (entry.pending) return entry.pending;
  if (!refresh && Date.now() < entry.expires) return entry.models;
  entry.pending = (async () => {
    try {
      const response = await fetch(`${entry.url}/models`, {
        headers: { Authorization: `Bearer ${entry.apiKey}` },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("模型目录暂时不可用");
      const { data } = await response.json();
      if (!Array.isArray(data)) throw new Error("模型目录格式无效");
      const models = new Map<string, GatewayModel>();
      for (const row of data) {
        const { id, display_name } = object(row);
        if (typeof id === "string" && id.trim()) {
          models.set(id, { id, label: typeof display_name === "string" && display_name.trim() ? display_name : id });
        }
      }
      entry.models = [...models.values()];
      entry.expires = Date.now() + 300_000;
    } catch {
      // Keep the last successful catalog through a transient gateway outage.
      entry.expires = Date.now() + 10_000;
    } finally {
      entry.pending = undefined;
    }
    return entry.models;
  })();
  return entry.pending;
}

export function isSpeechEndpointModel(id: string) {
  return /^tts-\d|(?:^|-)tts(?:-|$)/i.test(id);
}

function supportsKind(id: string, kind: GptCanvasKind) {
  if (kind === "image") return /^(?:gpt-image-|chatgpt-image-)/i.test(id);
  if (kind === "audio") return !/realtime|transcri/i.test(id) && (isSpeechEndpointModel(id) || /^gpt-(?:audio|[\w.]+-audio)(?:-|$)/i.test(id));
  if (/(?:^|-)(?:audio|realtime|transcribe|tts|image|embedding|search-preview|deep-research|computer-use)(?:-|$)/i.test(id)) return false;
  return /^(?:gpt-\d|chatgpt-\d|o[1-9](?:-|$))/i.test(id);
}

export async function gptCanvasModels(kind: GptCanvasKind, refresh = false): Promise<ModelOption[]> {
  const config = readServerConfig();
  const defaultId = kind === "image" ? config.imageModel : kind === "audio" ? process.env.OPENAI_AUDIO_MODEL?.trim() || "gpt-4o-audio-preview" : config.chatModel;
  const catalog = await discoverModels(config, refresh);
  const models = (catalog ?? [{ id: defaultId, label: defaultId }])
    .filter(({ id }) => id === defaultId || supportsKind(id, kind))
    .sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId));
  return models.map(({ id, label }) => ({
    modelKey: gptCanvasModelPrefix + id,
    modelName: label,
    description: id,
    ...(kind === "script" || kind === "storyboard" ? { supportModality: "scriptText" } : {}),
  }));
}

export async function resolveGptCanvasModel(kind: GptCanvasKind, key?: string, allowLegacy = false) {
  const models = await gptCanvasModels(kind);
  // Old canvas jobs may contain the previous LibTV selection.
  const useDefault = !key || key === `backend-gpt:${kind}` || (allowLegacy && typeof key === "string" && !key.startsWith("backend-gpt:"));
  const model = useDefault ? models[0] : models.find(item => item.modelKey === key);
  if (!model) {
    throw new Error("所选模型当前不可用于此节点，请重新选择模型。");
  }
  return model.modelKey.slice(gptCanvasModelPrefix.length);
}
