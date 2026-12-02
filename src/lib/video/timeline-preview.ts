export type VideoTimelineFrame = {
  time: number;
  dataUrl: string;
};

export type VideoTimelinePreview = {
  duration: number;
  width: number;
  height: number;
  frames: VideoTimelineFrame[];
};

const previewCache = new Map<string, Promise<VideoTimelinePreview>>();
const maxCachedVideos = 16;

export function getVideoTimelineSampleTimes(duration: number, count = 5) {
  if (!Number.isFinite(duration) || duration <= 0 || count <= 0) return [];
  return Array.from({ length: count }, (_, index) => duration * ((index + 0.5) / count));
}

export function findClosestVideoTimelineFrame(frames: VideoTimelineFrame[], time: number) {
  if (!frames.length) return undefined;
  return frames.reduce((closest, frame) => (
    Math.abs(frame.time - time) < Math.abs(closest.time - time) ? frame : closest
  ));
}

function waitForVideoEvent(video: HTMLVideoElement, eventName: "loadedmetadata" | "loadeddata" | "seeked", timeoutMs = 12_000) {
  return new Promise<void>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("视频预览读取超时。"));
    }, timeoutMs);
    const handleReady = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error("视频预览暂时无法读取。"));
    };
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener(eventName, handleReady);
      video.removeEventListener("error", handleError);
    };

    video.addEventListener(eventName, handleReady, { once: true });
    video.addEventListener("error", handleError, { once: true });
  });
}

async function seekVideo(video: HTMLVideoElement, time: number) {
  if (Math.abs(video.currentTime - time) < 0.04 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  const ready = waitForVideoEvent(video, "seeked");
  video.currentTime = time;
  await ready;
}

async function inspectVideoTimeline(source: string): Promise<VideoTimelinePreview> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = source;

  try {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) await waitForVideoEvent(video, "loadedmetadata");
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) await waitForVideoEvent(video, "loadeddata");

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const width = video.videoWidth;
    const height = video.videoHeight;
    const frames: VideoTimelineFrame[] = [];
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = width > 0 && height > 0 ? Math.max(72, Math.round(240 * height / width)) : 135;
    const context = canvas.getContext("2d", { alpha: false });

    if (context && duration > 0) {
      for (const time of getVideoTimelineSampleTimes(duration)) {
        try {
          await seekVideo(video, Math.min(time, Math.max(0, duration - 0.05)));
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          frames.push({ time, dataUrl: canvas.toDataURL("image/jpeg", 0.72) });
        } catch {
          // Some CDNs allow playback but not canvas reads. Metadata remains useful.
        }
      }
    }

    return { duration, width, height, frames };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
}

export function getCachedVideoTimelinePreview(source: string) {
  const cached = previewCache.get(source);
  if (cached) return cached;
  if (previewCache.size >= maxCachedVideos) {
    const oldestKey = previewCache.keys().next().value as string | undefined;
    if (oldestKey) previewCache.delete(oldestKey);
  }

  const request = inspectVideoTimeline(source).catch((error) => {
    if (previewCache.get(source) === request) previewCache.delete(source);
    throw error;
  });
  previewCache.set(source, request);
  return request;
}
