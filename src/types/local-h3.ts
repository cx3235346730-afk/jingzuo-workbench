export type H3Ratio = "16:9" | "9:16" | "1:1";

export type H3Record = {
  id: string;
  title: string;
  category: "视频";
  source: string;
  videoUrl: string;
  prompt: string;
  createdAt: number;
  status: "completed";
  model: string;
  mode: string;
  duration: string;
  ratio: string;
  quality: string;
};

export type H3Job = {
  id: string;
  promptId: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  prompt: string;
  ratio: H3Ratio;
  seconds: number;
  width: number;
  height: number;
  frames: number;
  seed: number;
  hasReference: boolean;
  variant?: "reference";
  referenceImages?: number;
  referenceVideos?: number;
  createdAt: number;
  updatedAt: number;
  error?: string;
  record?: H3Record;
};

export type H3ServiceStatus = {
  available: boolean;
  ready: boolean;
  missingModels: string[];
  queued: number;
  running: number;
  message: string;
  referenceReady?: boolean;
  referenceMessage?: string;
};
