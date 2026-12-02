/** Official LibTV CLI model icons and reference generation times, checked 2026-10-11. */
const icons = [
  "/demo/sample.png",
  "/demo/sample.png",
  "/demo/sample.png",
  "/demo/sample.png",
  "https://liblibai-online.liblib.cloud/img/7769a090dda6411dbed73c8da22ea01e/0eb3c9ed12688fac6f630ff032ee68f6cd030c5784dc790d274aa283294c4e8e.png",
  "/demo/sample.png",
  "/demo/sample.png",
  "/demo/sample.png"
];

export const libtvModelPresentation: Record<string, { icon: string; estimatedTime: string }> = {
  "star-video2.5": { icon: icons[0], estimatedTime: "2min" },
  "star-video2.5-draft": { icon: icons[0], estimatedTime: "1min" },
  "star-video2": { icon: icons[0], estimatedTime: "2min" },
  "wanx3.0": { icon: icons[1], estimatedTime: "3min" },
  "wanx3.0-prime": { icon: icons[1], estimatedTime: "1min" },
  "vidu-q4": { icon: icons[2], estimatedTime: "3min" },
  "MiniMax-Hailuo-H3": { icon: icons[3], estimatedTime: "2min" },
  "MiniMax-Hailuo-H3-Max": { icon: icons[3], estimatedTime: "30s" },
  "star-video2-fast": { icon: icons[0], estimatedTime: "2min" },
  "star-video2-mini": { icon: icons[0], estimatedTime: "2min" },
  "happy-horse-1.1": { icon: icons[4], estimatedTime: "3min" },
  "happy-horse-1": { icon: icons[4], estimatedTime: "3min" },
  "kling-v3-omni": { icon: icons[5], estimatedTime: "3min" },
  "kling-v3-turbo": { icon: icons[5], estimatedTime: "3min" },
  "kling-video-o3": { icon: icons[5], estimatedTime: "3min" },
  "wanx2.7-video": { icon: icons[1], estimatedTime: "3min" },
  "kling-video-o1": { icon: icons[5], estimatedTime: "3min" },
  "wanxiang-v2-6": { icon: icons[1], estimatedTime: "3min" },
  "MiniMax-Hailuo-2.3-Fast": { icon: icons[3], estimatedTime: "1min" },
  "MiniMax-Hailuo-2.3": { icon: icons[3], estimatedTime: "2min" },
  "kling-v2-6": { icon: icons[5], estimatedTime: "2min" },
  "kling-v3-motion-control": { icon: icons[5], estimatedTime: "8min" },
  "midjourney-video": { icon: icons[6], estimatedTime: "2min" },
  "MiniMax-Hailuo-o2": { icon: icons[3], estimatedTime: "2min" },
  "viduq2": { icon: icons[2], estimatedTime: "3min" },
  "viduq2-pro": { icon: icons[2], estimatedTime: "" },
  "viduq2-turbo": { icon: icons[2], estimatedTime: "" },
  "viduq3-pro": { icon: icons[2], estimatedTime: "2min" },
  "omnihuman-1.5": { icon: icons[0], estimatedTime: "3min" },
  "kling-v2-5-turbo-pro": { icon: icons[5], estimatedTime: "2min" },
  "wanxiang-plus": { icon: icons[1], estimatedTime: "3min" },
  "wanxiang-preview": { icon: icons[1], estimatedTime: "3min" },
  "pixverse-v5.5": { icon: icons[7], estimatedTime: "3min" },
  "pixverse-v5": { icon: icons[7], estimatedTime: "3min" },
};

export function formatVideoEstimatedTime(value: string | undefined) {
  if (!value) return "";
  return `约 ${value.replace(/min$/, " 分钟").replace(/s$/, " 秒")}`;
}

