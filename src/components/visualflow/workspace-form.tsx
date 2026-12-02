"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Controller, type DefaultValues, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Circle, LoaderCircle, Play, Save, Square, Trash2, Upload, XCircle } from "lucide-react";
import { projectInputSchema, type ProjectInput } from "@/lib/visualflow/schemas";
import { cn } from "@/lib/utils";
import { createClientId } from "@/lib/client-id";

type FormInput = z.input<typeof projectInputSchema>;
type MaterialCategory = "white" | "front" | "back" | "side" | "detail" | "package" | "dimensions" | "scene";
type Material = { id: string; file: File; preview: string; category: MaterialCategory; uploaded: boolean };
type WorkflowUiEvent = { type: string; runId: string; projectId: string; stepId?: string; stepName?: string; status?: string; progress: number; message: string; data?: { reportUrl?: string } };

const stepNames = ["连接检测", "产品事实锁定", "类目定位", "竞品搜索", "竞品深度分析", "关键词分析", "评论洞察", "市场和价格趋势", "卖点优先级", "10 张图片方案", "ES-MX 文案", "生图提示词", "最终质量检查"];
const stages = ["产品资料", "视觉要求", "风险边界", "启动分析"];
const categories: { value: MaterialCategory; label: string }[] = [
  { value: "white", label: "白底图" }, { value: "front", label: "正面" }, { value: "back", label: "背面" }, { value: "side", label: "侧面" },
  { value: "detail", label: "细节" }, { value: "package", label: "包装" }, { value: "dimensions", label: "尺寸" }, { value: "scene", label: "场景" },
];

const defaults: DefaultValues<FormInput> = {
  name: "",
  productName: "",
  platform: "Mercado Libre",
  siteId: "MLM",
  targetMarket: "墨西哥",
  outputLanguage: "ES-MX",
  productUrl: "",
  productId: "",
  categoryKeywords: "",
  searchKeywords: [],
  productFacts: { category: "", color: "", material: "", dimensions: "", weight: "", quantity: "", packageContents: "", accessories: "", functions: "", usage: "", targetConsumer: "", confirmedSellingPoints: "", notes: "" },
  design: { imageCount: 10, imageRatio: "1:1", copyLanguage: "ES-MX", visualStyle: "专业、清晰、适合 Mercado Libre 墨西哥站", colorDirection: "", fontDirection: "", targetConsumer: "", platformUsage: "Mercado Libre", visualReference: "", includeGenerationPrompts: true, includeNegativePrompts: true },
  forbidden: { accessories: [], functions: [], brands: [], certifications: [], parameters: [], visuals: [], text: [], other: [] },
  confirmations: { factsVerified: false as true, competitorIsolationUnderstood: false as true },
};

const inputClass = "mt-2 h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none transition focus:border-foreground/40 focus:ring-2 focus:ring-ring/15";
const textareaClass = "mt-2 min-h-24 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm leading-6 outline-none transition focus:border-foreground/40 focus:ring-2 focus:ring-ring/15";

function TextField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <label className="block text-sm font-medium">{label}{children}{error && <span className="mt-1 block text-xs text-destructive">{error}</span>}</label>;
}

function ListTextarea({ value, onChange, placeholder }: { value: string[]; onChange: (value: string[]) => void; placeholder: string }) {
  return <textarea className={textareaClass} value={value.join("\n")} placeholder={placeholder} onChange={(event) => onChange(event.target.value.split(/[\n,，]+/).map((item) => item.trim()).filter(Boolean))} />;
}

export function WorkspaceForm({ configuration }: { configuration: { supabaseConfigured: boolean; mcpConfigured: boolean; aiConfigured: boolean; model: string } }) {
  const router = useRouter();
  const [stage, setStage] = useState(0);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [materialCategory, setMaterialCategory] = useState<MaterialCategory>("white");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [events, setEvents] = useState<WorkflowUiEvent[]>([]);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const materialsRef = useRef<Material[]>([]);
  const form = useForm<FormInput, unknown, ProjectInput>({ resolver: zodResolver(projectInputSchema), defaultValues: defaults, mode: "onBlur" });
  const { register, control, formState: { errors }, handleSubmit, trigger, watch } = form;
  const productName = watch("productName");
  const ready = configuration.supabaseConfigured && configuration.mcpConfigured && configuration.aiConfigured;

  useEffect(() => { materialsRef.current = materials; }, [materials]);
  useEffect(() => () => materialsRef.current.forEach((item) => URL.revokeObjectURL(item.preview)), []);

  const summary = {
    keywords: watch("searchKeywords")?.length ?? 0,
    images: Number(watch("design.imageCount")) || 10,
    files: materials.length,
  };

  function addFiles(files: FileList | null) {
    if (!files) return;
    const valid = [...files].filter((file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 10 * 1024 * 1024);
    setMaterials((current) => [...current, ...valid.map((file) => ({ id: createClientId(), file, preview: URL.createObjectURL(file), category: materialCategory, uploaded: false }))].slice(0, 20));
  }

  function moveMaterial(index: number, direction: -1 | 1) {
    setMaterials((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeMaterial(id: string) {
    setMaterials((current) => {
      const item = current.find((entry) => entry.id === id);
      if (item) URL.revokeObjectURL(item.preview);
      return current.filter((entry) => entry.id !== id);
    });
  }

  async function goNext() {
    const fields = stage === 0
      ? ["name", "productName", "searchKeywords"] as const
      : stage === 1 ? ["design.imageCount", "design.imageRatio"] as const : [];
    if (!fields.length || await trigger(fields)) setStage((current) => Math.min(3, current + 1));
  }

  async function save(values: ProjectInput) {
    const response = await fetch(projectId ? `/api/projects/${projectId}` : "/api/projects", {
      method: projectId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "项目保存失败");
    const id = projectId ?? payload.data.id as string;
    setProjectId(id);
    const pending = materials.filter((item) => !item.uploaded);
    for (const category of categories.map((item) => item.value)) {
      const files = pending.filter((item) => item.category === category);
      if (!files.length) continue;
      const body = new FormData();
      body.set("category", category);
      files.forEach((item) => body.append("files", item.file));
      const upload = await fetch(`/api/projects/${id}/files`, { method: "POST", body });
      const uploadPayload = await upload.json();
      if (!upload.ok || !uploadPayload.success) throw new Error(uploadPayload.error?.message ?? "素材上传失败");
    }
    setMaterials((current) => current.map((item) => ({ ...item, uploaded: true })));
    return id;
  }

  const saveDraft = handleSubmit(async (values) => {
    setBusy(true); setMessage("");
    try {
      await save(values);
      setMessage("项目已安全保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目保存失败");
    } finally { setBusy(false); }
  });

  async function consumeSse(response: Response) {
    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.error?.message ?? "工作流启动失败");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block.split("\n").filter((line) => line.startsWith("data: ")).map((line) => line.slice(6)).join("\n");
        if (!data) continue;
        const event = JSON.parse(data) as WorkflowUiEvent;
        setRunId(event.runId);
        setProgress(event.progress);
        setEvents((current) => [...current.filter((item) => !(item.stepId && item.stepId === event.stepId && item.type !== "tool")), event]);
        setMessage(event.message);
        if (event.type === "complete") {
          router.push(event.data?.reportUrl ?? `/projects/${event.projectId}`);
          router.refresh();
        }
      }
    }
  }

  const runAnalysis = handleSubmit(async (values) => {
    setBusy(true); setEvents([]); setProgress(0); setMessage("正在保存项目");
    try {
      const id = await save(values);
      const abort = new AbortController();
      abortRef.current = abort;
      const response = await fetch("/api/workflow/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: id }), signal: abort.signal });
      await consumeSse(response);
    } catch (error) {
      if ((error as Error).name !== "AbortError") setMessage(error instanceof Error ? error.message : "分析失败");
    } finally { setBusy(false); abortRef.current = null; }
  });

  async function cancelRun() {
    abortRef.current?.abort();
    if (runId) await fetch(`/api/workflow/${runId}/cancel`, { method: "POST" });
    setBusy(false); setMessage("工作流已取消");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">电商视觉分析</p>
          <h1 className="text-3xl font-semibold tracking-normal sm:text-4xl">从真实产品事实开始</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">输入已确认资料，系统将联动市场数据，输出面向 Mercado Libre 的图片策略与 ES-MX 文案。</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={saveDraft} disabled={!configuration.supabaseConfigured || busy} className="flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-40"><Save className="size-4" />保存</button>
          {busy && <button type="button" onClick={cancelRun} className="flex h-10 items-center gap-2 rounded-md border border-destructive/30 px-3 text-sm font-medium text-destructive"><Square className="size-3.5 fill-current" />停止</button>}
        </div>
      </div>

      <div className="mb-8 grid grid-cols-4 border-b border-border">
        {stages.map((item, index) => <button key={item} type="button" onClick={() => !busy && setStage(index)} className={cn("relative min-h-12 px-2 pb-3 text-xs font-medium sm:text-sm", stage === index ? "text-foreground" : "text-muted-foreground")}><span className="hidden sm:inline">{index + 1}. </span>{item}{stage === index && <span className="absolute inset-x-0 bottom-[-1px] h-0.5 bg-foreground" />}</button>)}
      </div>

      <form onSubmit={(event) => event.preventDefault()}>
        {stage === 0 && <div className="grid gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,.75fr)]">
          <section className="space-y-7">
            <div><h2 className="text-lg font-semibold">项目与检索范围</h2><p className="mt-1 text-sm text-muted-foreground">核心关键词决定 MCP 市场检索的边界，建议使用目标站点消费者会搜索的词。</p></div>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="项目名称" error={errors.name?.message}><input className={inputClass} placeholder="墨西哥站无线吸尘器视觉分析" {...register("name")} /></TextField>
              <TextField label="产品名称" error={errors.productName?.message}><input className={inputClass} placeholder="无线手持吸尘器" {...register("productName")} /></TextField>
              <TextField label="站点"><select className={inputClass} {...register("siteId")}><option value="MLM">MLM · 墨西哥</option><option value="MLB">MLB · 巴西</option><option value="MLA">MLA · 阿根廷</option><option value="MLC">MLC · 智利</option><option value="MCO">MCO · 哥伦比亚</option></select></TextField>
              <TextField label="目标市场"><input className={inputClass} {...register("targetMarket")} /></TextField>
              <TextField label="商品链接"><input className={inputClass} placeholder="https://..." {...register("productUrl")} /></TextField>
              <TextField label="商品 ID"><input className={inputClass} placeholder="可选" {...register("productId")} /></TextField>
            </div>
            <TextField label="核心搜索关键词" error={errors.searchKeywords?.message as string | undefined}><Controller control={control} name="searchKeywords" render={({ field }) => <ListTextarea value={field.value ?? []} onChange={field.onChange} placeholder={'aspiradora inalámbrica\naspiradora de mano'} />} /></TextField>
            <TextField label="类目线索"><input className={inputClass} placeholder="家用电器 / 清洁电器" {...register("categoryKeywords")} /></TextField>
          </section>
          <section className="border-l-0 border-border lg:border-l lg:pl-8">
            <h2 className="text-lg font-semibold">已确认产品事实</h2><p className="mt-1 text-sm text-muted-foreground">只填当前产品能被资料或图片证明的内容。</p>
            <div className="mt-5 grid gap-4">
              {([['category','品类'],['color','颜色'],['material','材质'],['dimensions','尺寸'],['weight','重量'],['quantity','数量']] as const).map(([name, label]) => <TextField key={name} label={label}><input className={inputClass} {...register(`productFacts.${name}`)} /></TextField>)}
              <TextField label="包装内容"><textarea className={textareaClass} {...register("productFacts.packageContents")} /></TextField>
              <TextField label="真实功能"><textarea className={textareaClass} {...register("productFacts.functions")} /></TextField>
              <TextField label="已确认卖点"><textarea className={textareaClass} {...register("productFacts.confirmedSellingPoints")} /></TextField>
            </div>
          </section>
        </div>}

        {stage === 1 && <div className="grid gap-8 lg:grid-cols-[minmax(320px,.8fr)_minmax(0,1.2fr)]">
          <section className="space-y-5">
            <div><h2 className="text-lg font-semibold">视觉交付要求</h2><p className="mt-1 text-sm text-muted-foreground">控制最终套图数量、画幅、语言和画面方向。</p></div>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="图片数量"><input type="number" min={1} max={10} className={inputClass} {...register("design.imageCount")} /></TextField>
              <TextField label="图片比例"><select className={inputClass} {...register("design.imageRatio")}><option>1:1</option><option>4:5</option><option>3:4</option><option>9:16</option><option>16:9</option></select></TextField>
              <TextField label="文案语言"><input className={inputClass} {...register("design.copyLanguage")} /></TextField>
              <TextField label="平台用途"><input className={inputClass} {...register("design.platformUsage")} /></TextField>
            </div>
            <TextField label="视觉风格"><textarea className={textareaClass} {...register("design.visualStyle")} /></TextField>
            <TextField label="色彩方向"><textarea className={textareaClass} {...register("design.colorDirection")} /></TextField>
            <TextField label="字体方向"><textarea className={textareaClass} {...register("design.fontDirection")} /></TextField>
            <TextField label="目标消费者"><textarea className={textareaClass} {...register("design.targetConsumer")} /></TextField>
            <div className="grid gap-3 text-sm">
              <label className="flex items-center gap-3"><input type="checkbox" className="size-4" {...register("design.includeGenerationPrompts")} />输出生图提示词</label>
              <label className="flex items-center gap-3"><input type="checkbox" className="size-4" {...register("design.includeNegativePrompts")} />输出负向提示词</label>
            </div>
          </section>
          <section>
            <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div><h2 className="text-lg font-semibold">产品素材</h2><p className="mt-1 text-sm text-muted-foreground">JPG、PNG、WebP，单张不超过 10MB；拖入后可调整顺序。</p></div>
              <select value={materialCategory} onChange={(event) => setMaterialCategory(event.target.value as MaterialCategory)} className="h-9 rounded-md border border-border bg-background px-3 text-sm">{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            </div>
            <label className="mt-5 flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/30 text-center hover:bg-muted/60">
              <Upload className="mb-3 size-5 text-muted-foreground" /><span className="text-sm font-medium">选择或拖入产品图片</span><span className="mt-1 text-xs text-muted-foreground">当前分类：{categories.find((item) => item.value === materialCategory)?.label}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(event) => addFiles(event.target.files)} />
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {materials.map((item, index) => <div key={item.id} className="group relative aspect-square overflow-hidden rounded-md border border-border bg-card">
                <Image src={item.preview} alt={`${categories.find((category) => category.value === item.category)?.label} ${index + 1}`} fill unoptimized className="object-cover" />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/70 px-2 py-1.5 text-white">
                  <span className="truncate text-[11px]">{categories.find((category) => category.value === item.category)?.label}</span>
                  <div className="flex"><button type="button" onClick={() => moveMaterial(index, -1)} className="grid size-6 place-items-center" aria-label="前移"><ArrowUp className="size-3" /></button><button type="button" onClick={() => moveMaterial(index, 1)} className="grid size-6 place-items-center" aria-label="后移"><ArrowDown className="size-3" /></button><button type="button" onClick={() => removeMaterial(item.id)} className="grid size-6 place-items-center" aria-label="删除"><Trash2 className="size-3" /></button></div>
                </div>
              </div>)}
            </div>
          </section>
        </div>}

        {stage === 2 && <div className="grid gap-8 lg:grid-cols-2">
          <section><h2 className="text-lg font-semibold">禁止推断与禁用内容</h2><p className="mt-1 text-sm text-muted-foreground">每行填写一项。报告会把这些内容列入事实隔离和质量检查。</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {([['accessories','禁止出现的配件'],['functions','禁止宣称的功能'],['brands','禁止品牌'],['certifications','禁止认证'],['parameters','禁止参数'],['visuals','禁止视觉元素'],['text','禁止文案'],['other','其他限制']] as const).map(([name, label]) => <TextField key={name} label={label}><Controller control={control} name={`forbidden.${name}`} render={({ field }) => <ListTextarea value={field.value ?? []} onChange={field.onChange} placeholder="每行一项" />} /></TextField>)}
            </div>
          </section>
          <section className="lg:border-l lg:border-border lg:pl-8"><h2 className="text-lg font-semibold">分析边界确认</h2><p className="mt-1 text-sm text-muted-foreground">竞品仅用于理解市场表达，不会成为当前产品事实来源。</p>
            <div className="mt-6 space-y-4">
              <label className="flex gap-3 rounded-md border border-border p-4 text-sm leading-6"><input type="checkbox" className="mt-1 size-4 shrink-0" {...register("confirmations.factsVerified")} /><span><strong className="block">产品资料已经核对</strong><span className="text-muted-foreground">我确认填写的信息来自当前产品的真实资料或可见素材。</span></span></label>
              <label className="flex gap-3 rounded-md border border-border p-4 text-sm leading-6"><input type="checkbox" className="mt-1 size-4 shrink-0" {...register("confirmations.competitorIsolationUnderstood")} /><span><strong className="block">理解竞品事实隔离</strong><span className="text-muted-foreground">竞品参数、配件、认证和功能不得写入当前产品卖点。</span></span></label>
              {(errors.confirmations?.factsVerified || errors.confirmations?.competitorIsolationUnderstood) && <p className="text-sm text-destructive">请完成两项确认后再继续。</p>}
            </div>
          </section>
        </div>}

        {stage === 3 && <div className="grid gap-8 lg:grid-cols-[minmax(0,.8fr)_minmax(380px,1.2fr)]">
          <section>
            <h2 className="text-lg font-semibold">准备启动</h2><p className="mt-1 text-sm text-muted-foreground">分析会动态读取远程 MCP 可用工具，然后按依赖顺序执行 13 个步骤。</p>
            <dl className="mt-6 divide-y divide-border border-y border-border text-sm">
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">项目</dt><dd className="font-medium">{productName || "未填写"}</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">搜索关键词</dt><dd>{summary.keywords} 个</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">产品素材</dt><dd>{summary.files} 张</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">计划输出</dt><dd>{summary.images} 张</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">模型</dt><dd>{configuration.model}</dd></div>
            </dl>
            <button type="button" onClick={runAnalysis} disabled={!ready || busy} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-foreground text-sm font-semibold text-background disabled:opacity-40">{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}{busy ? "分析进行中" : "启动完整分析"}</button>
            {!ready && <p className="mt-3 text-xs leading-5 text-amber-700 dark:text-amber-400">需要完成 Supabase、MCP 和 AI 模型配置后才能启动。系统不会用模拟报告代替真实结果。</p>}
          </section>
          <section className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="flex items-end justify-between"><div><h2 className="text-lg font-semibold">执行进度</h2><p className="mt-1 text-sm text-muted-foreground" role="status">{message || "等待启动"}</p></div><strong className="text-2xl tabular-nums">{progress}%</strong></div>
            <progress value={progress} max={100} className="visualflow-progress mt-4 block h-1.5 w-full" />
            <ol className="mt-6 grid gap-2 sm:grid-cols-2">
              {stepNames.map((name, index) => {
                const event = [...events].reverse().find((item) => item.stepId === `step-${index}` && item.type !== "tool");
                const complete = event?.status === "completed" || event?.status === "skipped";
                const failed = event?.status === "failed";
                return <li key={name} className="flex min-h-11 items-center gap-3 rounded-md border border-border px-3 text-sm"><span className={cn("grid size-5 shrink-0 place-items-center rounded-full", complete ? "bg-emerald-500 text-white" : failed ? "bg-destructive text-white" : event?.status === "running" ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>{complete ? <Check className="size-3" /> : failed ? <XCircle className="size-3" /> : event?.status === "running" ? <LoaderCircle className="size-3 animate-spin" /> : <Circle className="size-2" />}</span><span className="truncate">{index}. {name}</span></li>;
              })}
            </ol>
          </section>
        </div>}

        <div className="mt-10 flex items-center justify-between border-t border-border pt-5">
          <button type="button" onClick={() => setStage((current) => Math.max(0, current - 1))} disabled={stage === 0 || busy} className="flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted disabled:opacity-30"><ArrowLeft className="size-4" />上一步</button>
          {stage < 3 && <button type="button" onClick={goNext} className="flex h-10 items-center gap-2 rounded-md bg-foreground px-4 text-sm font-semibold text-background">下一步<ArrowRight className="size-4" /></button>}
        </div>
      </form>
    </div>
  );
}
