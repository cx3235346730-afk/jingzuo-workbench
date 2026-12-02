export type CanvasImageEffect =
  | { kind: "angles"; mode: "orbit" | "single" | "three-view" | "grid-nine"; azimuth: number; elevation: number; distance: "close" | "medium" | "wide" }
  | { kind: "scene"; preset: "studio" | "home" | "outdoor" | "urban" | "custom"; description: string }
  | { kind: "detail"; mode: "faithful" | "enhance" }
  | { kind: "lighting"; preset: "softbox" | "cinematic" | "natural" | "rim" };

export type CanvasImageJob = { label: string; prompt: string; size: string; count: number };
export type CanvasImageJobOptions = {
  prompt: string;
  effect?: CanvasImageEffect;
  count: number;
  ratio: string;
  resolution: "1k" | "2k" | "4k";
  sourceSize?: { width: number; height: number };
};

export const canvasScenePresets = [
  { value: "studio", label: "商业影棚", instruction: "商业摄影棚，克制的实体背景与台面，真实接触阴影、精细材质，背景颜色与产品协调，不添加广告文字。" },
  { value: "home", label: "生活家居", instruction: "结合主体用途选择真实的家居环境，细致但不抢主体的家具与生活道具，自然窗光、明确空间层次，不将产品放在不合理的位置。" },
  { value: "outdoor", label: "自然户外", instruction: "与主体用途匹配的自然户外环境，真实植被、地面和空气透视，柔和日光，主体和环境共享同一光照与色温。" },
  { value: "urban", label: "城市空间", instruction: "与主体用途匹配的现代城市空间，建筑和地面材质清晰，环境透视、尺度和主体一致，避免无关的品牌招牌。" },
  { value: "custom", label: "自定义场景", instruction: "按照用户描述替换环境，完整设计前景、中景、背景和主体的支撑关系，不仅替换平面背景颜色。" },
] as const;

export const canvasLightingPresets = [
  { value: "softbox", label: "柔光影棚", instruction: "大面积柔光主光、适度补光与细腻轮廓光，柔和渐变和接触阴影，控制反光与高光，真实商业摄影。" },
  { value: "cinematic", label: "电影光影", instruction: "有明确方向的电影级主光、克制补光和有层次的环境光，明暗过渡丰富、主体可辨，避免压黑材质、过曝或改变产品本色。" },
  { value: "natural", label: "自然窗光", instruction: "柔和自然窗光，统一光照方向和色温，真实漫反射、自然接触阴影与通透层次，保持原有场景。" },
  { value: "rim", label: "轮廓光", instruction: "细致轮廓光勾勒主体边缘，配合柔和主光保留正面细节；高光符合材质，避免发光描边、光晕或塑料感。" },
] as const;

export function createCanvasImageEffect(id: string | undefined): CanvasImageEffect | undefined {
  if (id === "angles") return { kind: "angles", mode: "orbit", azimuth: 0, elevation: 0, distance: "medium" };
  if (id === "scene") return { kind: "scene", preset: "home", description: "" };
  if (id === "detail") return { kind: "detail", mode: "faithful" };
  if (id === "lighting") return { kind: "lighting", preset: "softbox" };
  return undefined;
}

export function getCanvasImageSize(ratio: string, resolution: CanvasImageJobOptions["resolution"], sourceSize?: CanvasImageJobOptions["sourceSize"]) {
  let aspect: number;
  if (ratio === "source") {
    if (!sourceSize || !Number.isFinite(sourceSize.width) || !Number.isFinite(sourceSize.height) || sourceSize.width <= 0 || sourceSize.height <= 0) {
      throw new Error("无法读取参考图尺寸，请检查原图链接，或选择一个固定画面比例。");
    }
    aspect = sourceSize.width / sourceSize.height;
  } else {
    const parts = ratio.split(":").map(Number);
    if (parts.length !== 2 || !parts.every(value => Number.isFinite(value) && value > 0)) throw new Error("画面比例无效，请重新选择。");
    aspect = parts[0] / parts[1];
  }
  if (aspect < 1 / 3 || aspect > 3) throw new Error("当前图片接口支持的长宽比为 1:3 至 3:1，请选择一个固定画面比例。");
  // Match the existing API's dimension, pixel-count and 16-pixel alignment limits.
  const maxSide = resolution === "4k" ? 3840 : resolution === "2k" ? 2048 : 1024;
  let width = aspect >= 1 ? maxSide : maxSide * aspect;
  let height = aspect >= 1 ? maxSide / aspect : maxSide;
  const scale = Math.min(1, Math.sqrt(8_294_400 / (width * height)));
  width = Math.max(512, Math.floor(width * scale / 16) * 16);
  height = Math.max(512, Math.floor(height * scale / 16) * 16);
  // For narrow 1K frames the API's 512px minimum takes precedence over maxSide.
  if (Math.abs(width / height - aspect) > 0.015) {
    if (aspect >= 1) width = Math.floor(height * aspect / 16) * 16;
    else height = Math.floor(width / aspect / 16) * 16;
  }
  if (width > height * 3) width = height * 3;
  if (height > width * 3) height = width * 3;
  return `${width}x${height}`;
}

const identity = "参考图是本次编辑的唯一主体依据。严格保留主体身份、外形、比例、结构、材质、颜色、已有标志和包装文字；不得擅自增加配件、功能或文案。参考图中不可见的部分只能基于已知结构谨慎推演，不臆造商标、标签、接口或功能。";
const clamp = (value: number, min: number, max: number) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;

export function buildCanvasImageJobs(options: CanvasImageJobOptions): CanvasImageJob[] {
  const { effect, prompt } = options;
  const size = getCanvasImageSize(options.ratio, options.resolution, options.sourceSize);
  const finish = (label: string, instructions: string, collage = false, count = 1): CanvasImageJob => ({
    label, size, count,
    prompt: [
      effect ? identity : "",
      instructions,
      prompt.trim() ? `${effect ? "用户补充要求（在上述任务类型与主体保真边界内执行）" : "用户创作要求"}：\n${prompt.trim()}` : "",
      `请求输出尺寸：${size} 像素。${options.ratio === "source" ? "保持参考图的画面比例。" : `画面比例：${options.ratio}。`}输出原生高清图像，避免模糊、压缩伪影和过度锐化。`,
      collage ? "本次明确需要同一画布内的多视图排版，严格遵守指定宫格与视图数量。" : "只输出一个独立机位的完整画面，不要拼图、分屏、三视图或宫格。",
    ].filter(Boolean).join("\n\n"),
  });

  if (!effect) return [finish("图片", "", false, Math.min(10, Math.max(1, Math.trunc(options.count) || 1)))];
  if (effect.kind === "scene") {
    if (effect.preset === "custom" && !effect.description.trim() && !prompt.trim()) throw new Error("请填写自定义场景描述或补充要求。");
    const preset = canvasScenePresets.find(item => item.value === effect.preset) ?? canvasScenePresets[0];
    return [finish("换场景", `仅重新创作环境，保留参考主体的朝向、姿态和关键识别特征。${preset.instruction}\n匹配主体与环境的尺度、透视、光线方向、反射与接触阴影，让主体真实融入环境，避免抠图贴纸感、悬浮或错误支撑。${effect.description.trim() ? `\n具体场景描述：${effect.description.trim()}` : ""}`)];
  }
  if (effect.kind === "detail") {
    return [finish("高清重绘", `执行基于参考图的高清图生图重绘，不是换背景或单纯滤镜锐化。严格保留原有构图、主体位置、朝向、数量、背景、文字内容和布局。${effect.mode === "enhance" ? "在主体保真的前提下细致还原表面纹理、边缘、光泽和材质微细节，清除噪点与压缩伪影；不得虚构结构或细节。" : "优先保真还原，只修复模糊、噪点和压缩伪影，自然提升清晰度，不新增纹理、不改变原有光影与设计。"}原图无法辨认的文字不要猜测，保持其原有形式。`)];
  }
  if (effect.kind === "lighting") {
    const preset = canvasLightingPresets.find(item => item.value === effect.preset) ?? canvasLightingPresets[0];
    return [finish("打光", `执行参考图重打光，保留原有构图、主体姿态、背景和所有文字，只改变光照、反射与阴影。${preset.instruction}所有物体共享物理一致的光照，保留真实材质与产品颜色。`)];
  }

  const distance = { close: "近景，突出主体细节但不要裁掉关键识别结构", medium: "中景，完整呈现主体并留适度空间", wide: "远景，主体完整并展示更多周围环境" }[effect.distance] ?? "中景";
  const camera = "移动摄影机而不是换一个主体。保持参考主体的真实几何结构、材质与颜色，统一背景、光照、白平衡、镜头质感和主体尺度。";
  if (effect.mode === "three-view") {
    return [finish("三视图", `${camera}生成一张横向三个等宽区域的主体三视图，依次为正面、左侧面、背面。相同地平线、相同主体尺度、均匀间距与统一中性背景，完整呈现主体，不重复机位。主体是人像或角色时保持身份和服装一致，主体是产品时保持产品结构一致，不添加编号或文字。`, true)];
  }
  if (effect.mode === "grid-nine") {
    return [finish("多机位九宫格", `${camera}生成一张严格 3×3 的九宫格，多机位且不重复，按从左至右、从上到下依次为：正面平视、左前方45度平视、右前方45度平视、左侧面、右侧面、背面、正面俯视30度、正面低机位仰视20度、局部材质近景。每格构图独立、边界整齐，统一色调和光线，不添加文字编号、水印或额外小图。`, true)];
  }
  if (effect.mode === "single") {
    const azimuth = clamp(effect.azimuth, -180, 180);
    const elevation = clamp(effect.elevation, -45, 60);
    return [finish(`水平 ${azimuth}° / 俯仰 ${elevation}°`, `${camera}摄影机水平环绕角度为 ${azimuth}°（0°为正面，负值从主体左侧观察，正值从主体右侧观察，±180°为背面）；俯仰角为 ${elevation}°（正值为俯拍，负值为仰拍，0°为平视）。${distance}。只采用此一个指定机位。`)];
  }
  return [
    { label: "正面", view: "正面平视，水平环绕 0°" },
    { label: "左前 45°", view: "左前方45度平视，水平环绕 -45°" },
    { label: "右前 45°", view: "右前方45度平视，水平环绕 +45°" },
    { label: "背面", view: "背面平视，水平环绕 180°" },
  ].map(({ label, view }) => finish(label, `${camera}本次唯一指定机位：${view}。${distance}。不是随机变化场景或仅平移构图，必须改变观察主体的角度。`));
}

/** Bounded requests, stable camera order and partial results if one view fails. */
export async function executeCanvasImageJobs<T>(jobs: CanvasImageJob[], request: (job: CanvasImageJob) => Promise<T>, onProgress?: (done: number, total: number) => void) {
  const results: Array<{ job: CanvasImageJob; value: T } | undefined> = new Array(jobs.length);
  const errors: string[] = [];
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: Math.min(2, jobs.length) }, async () => {
    while (next < jobs.length) {
      const index = next++;
      const job = jobs[index];
      try { results[index] = { job, value: await request(job) }; }
      catch (error) { errors.push(`${job.label}：${error instanceof Error ? error.message : "生成失败"}`); }
      finally { onProgress?.(++done, jobs.length); }
    }
  }));
  const completed = results.filter((result): result is { job: CanvasImageJob; value: T } => Boolean(result));
  if (!completed.length) throw new Error(errors.join("；") || "图片生成没有返回结果。");
  return { completed, warning: errors.length ? `部分画面未完成（${completed.length}/${jobs.length}），已保留成功结果。${errors.join("；")}` : "" };
}
