import type { CanvasReference } from "./canvas-models";

export function canvasFrameSource(id: string, source: string, name = "") {
  try {
    const url = new URL(source, window.location.href);
    if (url.protocol === "https:" && (url.hostname === "liblib.art" || url.hostname.endsWith(".liblib.art")) && /\.(mp4|webm|mov)$/i.test(url.pathname)) {
      return `/api/videos/download?${new URLSearchParams({ id, url: source, name })}`;
    }
  } catch { /* The media element will report an invalid source. */ }
  return source;
}

function waitForFrameEvent(player: HTMLVideoElement, event: "loadedmetadata" | "loadeddata" | "seeked", start?: () => void, signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const onReady = () => finish();
    const onError = () => finish(new Error("无法读取视频，请检查链接或上传可播放的视频文件。"));
    const onAbort = () => finish(signal!.reason);
    const finish = (error?: unknown) => {
      window.clearTimeout(timer);
      player.removeEventListener(event, onReady);
      player.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve();
    };
    const timer = window.setTimeout(() => finish(new Error("读取视频画面超时，请检查视频或重新上传。")), 15000);
    player.addEventListener(event, onReady, { once: true });
    player.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    try { start?.(); } catch { onError(); }
  });
}

async function seekFrame(player: HTMLVideoElement, time: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (Math.abs(player.currentTime - time) > .001) {
    await waitForFrameEvent(player, "seeked", () => { player.currentTime = time; }, signal);
  }
  if (player.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) await waitForFrameEvent(player, "loadeddata", undefined, signal);
}

async function readVideo<T>(source: string, read: (player: HTMLVideoElement, duration: number) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const player = document.createElement("video");
  player.crossOrigin = "anonymous";
  player.preload = "auto";
  player.muted = true;
  player.playsInline = true;
  try {
    await waitForFrameEvent(player, "loadedmetadata", () => { player.src = source; player.load(); }, signal);
    // Recorder WebMs may omit Duration. Seeking to the end exposes the last decoded timestamp.
    if (player.duration === Infinity) await seekFrame(player, 1e10, signal);
    const duration = Number.isFinite(player.duration) ? player.duration : player.seekable.length ? player.seekable.end(player.seekable.length - 1) : 0;
    if (!Number.isFinite(duration) || duration <= 0 || duration >= 1e10 || !player.videoWidth || !player.videoHeight) throw new Error("无法读取视频的时长或画面尺寸。");
    return await read(player, duration);
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError") throw new Error("该视频源不允许读取画面，请下载后上传到画布。");
    throw error;
  } finally { player.removeAttribute("src"); player.load(); }
}

/** The GPT video-understanding entry point keeps its small, evenly spaced reference set. */
export async function extractCanvasVideoFrames(reference: CanvasReference, maxFrames = 4): Promise<CanvasReference[]> {
  return readVideo(canvasFrameSource(reference.id, reference.source, reference.name), async (player, duration) => {
    const scale = Math.min(1, 640 / Math.max(player.videoWidth, player.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(player.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(player.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法提取视频画面。");
    const count = Math.max(1, Math.min(4, maxFrames, Math.ceil(duration * 4)));
    const frames: CanvasReference[] = [];
    for (let index = 0; index < count; index++) {
      const time = duration * (index + 0.5) / count;
      await seekFrame(player, time);
      try {
        context.drawImage(player, 0, 0, canvas.width, canvas.height);
        frames.push({ id: `${reference.id}-frame-${index + 1}`, name: `${reference.name} · ${time.toFixed(2)} 秒`, mimeType: "image/jpeg", source: canvas.toDataURL("image/jpeg", .75) });
      } catch { throw new Error("该视频不允许读取画面，请下载后上传再分析。"); }
    }
    return frames;
  });
}

