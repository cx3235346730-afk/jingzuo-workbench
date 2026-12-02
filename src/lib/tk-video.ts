export const tkPhases = {
  queued: "排队中", preparing: "准备商品和素材", reconcile: "提交结果待核对", generating: "商家后台生成中",
  downloading: "下载并验证成片", uploading: "回传成片", manual: "需要人工处理", completed: "成片已保存", failed: "商家后台生成失败", closed: "已核实未提交",
} as const;

export type TkInput = { name: string; path: string; type: string; bytes: number; sha256: string };
export type TkOutput = { id: string; path: string; bytes: number; sha256: string };
export type TkJob = {
  id: string; product: string; prompt: string; model_name?: string | null; video_preferences?: {count:number; duration:number; resolution:string; ratio:string; audio:boolean} | null; account: string; phase: keyof typeof tkPhases;
  desktop_lease?: boolean;
  resume_phase: string | null; platform_id: string | null; reason: string | null; attempts: number;
  created_at: string; updated_at: string; review: "pending" | "accepted" | "rejected";
  inputs: TkInput[]; expected_ids: string[]; outputs: Record<string,TkOutput>;
};
export type TkEvent = { id: number; phase: string; message: string; created_at: string };
