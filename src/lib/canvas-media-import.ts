export const CANVAS_MEDIA_MAX_COUNT = 15;
export const CANVAS_MEDIA_MAX_BYTES = 50 * 1024 * 1024;

export type CanvasImageDimensions = { width: number; height: number };

export function readCanvasImageDimensions(source: string): Promise<CanvasImageDimensions | undefined> {
  return new Promise(resolve => {
    const image = new window.Image();
    image.onload = () => resolve(image.naturalWidth && image.naturalHeight ? { width: image.naturalWidth, height: image.naturalHeight } : undefined);
    image.onerror = () => resolve(undefined);
    image.src = source;
  });
}

export function getCanvasUploadedImageSize(dimensions?: CanvasImageDimensions) {
  return { width: 320, height: dimensions ? Math.ceil(318 * dimensions.height / dimensions.width) + 38 : 178 };
}

export function readCanvasVideoDimensions(source: string): Promise<CanvasImageDimensions | undefined> {
  return new Promise(resolve => {
    const video = document.createElement("video");
    const finish = (dimensions?: CanvasImageDimensions) => {
      window.clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      resolve(dimensions);
    };
    const timeout = window.setTimeout(() => finish(), 3000);
    video.onloadedmetadata = () => finish(video.videoWidth && video.videoHeight
      ? { width: video.videoWidth, height: video.videoHeight } : undefined);
    video.onerror = () => finish();
    video.preload = "metadata";
    video.src = source;
  });
}

export function getCanvasReferenceVideoSize(dimensions?: CanvasImageDimensions) {
  const { width, height } = dimensions ?? { width: 16, height: 9 };
  const displayWidth = 320;
  return { width: displayWidth, height: Math.ceil(displayWidth * height / width) + 28 };
}

/** Use the upload name for image titles without overwriting an intentional rename. */
export function getCanvasMediaTitle(data: { kind: string; title: string; fileName?: string; mimeType?: string }, fileName = data.fileName) {
  if (data.kind !== "media" || !fileName || !/^(image|video)\//.test(data.mimeType ?? "")) return data.title;
  const placeholder = data.mimeType?.startsWith("video/") ? "参考视频" : "参考图片";
  return !data.title.trim() || data.title === placeholder || data.title === data.fileName ? fileName : data.title;
}

const extensionTypes: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif", bmp: "image/bmp", svg: "image/svg+xml",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime", ogv: "video/ogg", avi: "video/x-msvideo", mkv: "video/x-matroska",
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac",
};

export function isCanvasFileDrag(transfer: Pick<DataTransfer, "types" | "items">): boolean {
  return Array.from(transfer.types).includes("Files") || Array.from(transfer.items).some(item => item.kind === "file");
}

export function selectCanvasMediaFiles<T extends Pick<File, "name" | "type" | "size">>(files: readonly T[], maxCount = CANVAS_MEDIA_MAX_COUNT) {
  const accepted: { file: T; mimeType: string }[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const mimeType = /^(image|video|audio)\//i.test(file.type) ? file.type.toLowerCase() : !file.type || file.type === "application/octet-stream" ? extensionTypes[file.name.split(".").at(-1)?.toLowerCase() ?? ""] : undefined;
    if (!mimeType) { errors.push(`${file.name}：不支持此格式，请选择图片、视频或音频文件。`); continue; }
    if (!file.size) { errors.push(`${file.name}：文件为空，未导入。`); continue; }
    if (file.size > CANVAS_MEDIA_MAX_BYTES) { errors.push(`${file.name} 超过 50MB，请压缩后再导入。`); continue; }
    if (accepted.length >= maxCount) { errors.push(`每次最多导入 ${maxCount} 个文件，多余文件未添加。`); break; }
    accepted.push({ file, mimeType });
  }
  return { accepted, errors };
}
