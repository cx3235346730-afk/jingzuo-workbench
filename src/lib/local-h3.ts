import type { H3Ratio } from "@/types/local-h3";

export const H3_MODEL = "MiniMax H3 · FL2VA Q3 · Turbo";
export const H3_REFERENCE_MODEL = "MiniMax H3 · Ref2VA Q3 · 本地多参考";
// Only expose durations verified on this workstation; keep the default at 5s.
export const H3_REFERENCE_DURATIONS: readonly number[] = [5, 8, 15];
export const H3_REFERENCE_DURATION_LABEL = H3_REFERENCE_DURATIONS.join(" / ");
export const H3_REFERENCE_MAX_IMAGES = 9;
export const H3_REFERENCE_FILES = {
  diffusion: "MiniMax-H3-Ref2VA-Pruned-Q3_K_M.gguf",
  lora: "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
} as const;
export const H3_REFERENCE_SIZES: Record<H3Ratio, { width: number; height: number }> = {
  "16:9": { width: 512, height: 288 }, "9:16": { width: 288, height: 512 }, "1:1": { width: 384, height: 384 },
};
export const H3_FILES = {
  diffusion: "MiniMax-H3-FL2VA-Pruned-Q3_K_M.gguf",
  clip: "qwen3vl_32b_minimax_h3-Q4_K_M.gguf",
  videoVae: "minimax_h3_video_vae_fp16.safetensors",
  audioVae: "minimax_h3_audio_vae_fp32.safetensors",
  lora: "minimax_h3_fl2v_turbo_4step_v1.0_768p_comfyui_bf16.safetensors",
} as const;

export const H3_SIZES: Record<H3Ratio, { width: number; height: number }> = {
  "16:9": { width: 608, height: 352 },
  "9:16": { width: 352, height: 608 },
  "1:1": { width: 448, height: 448 },
};

export function h3FrameCount(seconds: number) {
  return Math.ceil((seconds * 24 - 5) / 17) * 17 + 5;
}

type ComfyNode = { class_type: string; inputs: Record<string, string | number | boolean | [string, number]> };
export type H3Graph = Record<string, ComfyNode>;

export function createH3Graph(input: { prompt: string; ratio: H3Ratio; seconds: number; seed: number; firstFrame?: string; lastFrame?: string }): H3Graph {
  const { width, height } = H3_SIZES[input.ratio];
  const graph: H3Graph = {
    "1": { class_type: "UnetLoaderGGUFAdvanced", inputs: { unet_name: H3_FILES.diffusion, dequant_dtype: "bfloat16", patch_dtype: "bfloat16", patch_on_device: false } },
    "2": { class_type: "LoraLoaderModelOnly", inputs: { model: ["1", 0], lora_name: H3_FILES.lora, strength_model: 1 } },
    "3": { class_type: "MiniMaxH3SigmaShift", inputs: { model: ["2", 0], shift_video: 6, shift_audio: 3 } },
    "4": { class_type: "CLIPLoaderGGUF", inputs: { clip_name: H3_FILES.clip, type: "minimax" } },
    "5": { class_type: "VAELoader", inputs: { vae_name: H3_FILES.videoVae } },
    "6": { class_type: "VAELoader", inputs: { vae_name: H3_FILES.audioVae } },
    "7": { class_type: "MiniMaxH3ImageToVideo", inputs: { clip: ["4", 0], vae: ["5", 0], prompt: input.prompt, width, height, length: h3FrameCount(input.seconds) } },
    "8": { class_type: "BasicGuider", inputs: { model: ["3", 0], conditioning: ["7", 0] } },
    "9": { class_type: "RandomNoise", inputs: { noise_seed: input.seed } },
    "10": { class_type: "KSamplerSelect", inputs: { sampler_name: "res_multistep" } },
    "11": { class_type: "BasicScheduler", inputs: { model: ["3", 0], scheduler: "simple", steps: 4, denoise: 1 } },
    "12": { class_type: "SamplerCustomAdvanced", inputs: { noise: ["9", 0], guider: ["8", 0], sampler: ["10", 0], sigmas: ["11", 0], latent_image: ["7", 1] } },
    "13": { class_type: "VAEDecodeTiled", inputs: { samples: ["12", 0], vae: ["5", 0], tile_size: 256, overlap: 64, temporal_size: 32, temporal_overlap: 8 } },
    "14": { class_type: "VAEDecodeAudio", inputs: { samples: ["12", 0], vae: ["6", 0] } },
    "15": { class_type: "CreateVideo", inputs: { images: ["13", 0], fps: 24, audio: ["14", 0] } },
    "16": { class_type: "SaveVideo", inputs: { video: ["15", 0], filename_prefix: "Personal-Website/H3", format: "mp4", codec: "auto" } },
  };
  if (input.firstFrame) {
    graph["17"] = { class_type: "LoadImage", inputs: { image: input.firstFrame } };
    graph["7"].inputs.first_frame = ["17", 0];
  }
  if (input.lastFrame) {
    graph["18"] = { class_type: "LoadImage", inputs: { image: input.lastFrame } };
    graph["7"].inputs.last_frame = ["18", 0];
  }
  return graph;
}

export function createH3ReferenceGraph(input: { prompt: string; ratio: H3Ratio; seed: number; seconds?: number; images: string[]; video?: string; videoStart?: number; videoSeconds?: number }): H3Graph {
  const seconds = input.seconds ?? 5;
  const graph = createH3Graph({ ...input, seconds });
  graph["1"].inputs.unet_name = H3_REFERENCE_FILES.diffusion;
  graph["2"].inputs.lora_name = H3_REFERENCE_FILES.lora;
  graph["3"].inputs.shift_video = 12;
  graph["7"] = { class_type: "MiniMaxH3ReferenceToVideo", inputs: { clip: ["4", 0], vae: ["5", 0], prompt: input.prompt,
    ...H3_REFERENCE_SIZES[input.ratio], length: h3FrameCount(seconds), ref_image_size: "match" } };
  input.images.forEach((image, index) => {
    const id = String(20 + index);
    graph[id] = { class_type: "LoadImage", inputs: { image } };
    graph["7"].inputs[`ref_images.ref_image_${index}`] = [id, 0];
  });
  if (input.video) {
    graph["40"] = { class_type: "InternalH3ReferenceVideo", inputs: { file: input.video, start_seconds: input.videoStart ?? 0, duration_seconds: input.videoSeconds ?? 3, max_side: 384 } };
    graph["7"].inputs["ref_videos.ref_video_0"] = ["40", 0];
  }
  graph["16"].inputs.filename_prefix = "Internal-Workbench/H3-Reference";
  return graph;
}
