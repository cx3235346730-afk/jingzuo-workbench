/** Read-only quotations from the signed-in LibTV web UI, not a billing API.
 * Prices and promotions depend on the account, inputs and time. Never treat a
 * missing quote as free, or extrapolate an unverified reference into a promise. */
export const VIDEO_PRICE_CHECKED_AT = "2026-10-11";
export type VideoPriceSample = {
  model: string; credits: number; originalCredits?: number;
  quality: string; qualityLabel?: string; seconds: number; input: "text" | "image";
  note?: string;
};
export const videoPriceSamples: VideoPriceSample[] = [
  { model: "star-video2.5", credits: 230, quality: "720p", seconds: 5, input: "text" },
  { model: "star-video2.5-draft", credits: 100, quality: "480p", seconds: 5, input: "text" },
  { model: "star-video2", credits: 0, originalCredits: 135, quality: "720p", seconds: 5, input: "text", note: "核对时账号限免；不保证当前仍免费" },
  { model: "wanx3.0", credits: 40, originalCredits: 50, quality: "720p", seconds: 5, input: "text" },
  { model: "wanx3.0-prime", credits: 72, originalCredits: 90, quality: "720p", seconds: 5, input: "text" },
  { model: "vidu-q4", credits: 80, quality: "720p", seconds: 8, input: "image" },
  { model: "MiniMax-Hailuo-H3", credits: 110, quality: "2k", seconds: 5, input: "image" },
  { model: "MiniMax-Hailuo-H3-Max", credits: 60, quality: "480p", seconds: 5, input: "image" },
  { model: "star-video2-fast", credits: 110, quality: "720p", seconds: 5, input: "image" },
  { model: "star-video2-mini", credits: 80, quality: "720p", seconds: 5, input: "image" },
  { model: "happy-horse-1.1", credits: 30, originalCredits: 75, quality: "720p", seconds: 5, input: "image" },
  { model: "happy-horse-1", credits: 80, quality: "720p", seconds: 5, input: "image" },
  { model: "kling-v3-omni", credits: 55, quality: "low", qualityLabel: "标准", seconds: 5, input: "image" },
  { model: "kling-v3-turbo", credits: 60, quality: "std", qualityLabel: "720P", seconds: 5, input: "image" },
  { model: "kling-video-o3", credits: 55, quality: "low", qualityLabel: "标准", seconds: 5, input: "image" },
  { model: "wanx2.7-video", credits: 65, quality: "1080p", seconds: 5, input: "image" },
  { model: "kling-video-o1", credits: 35, quality: "low", qualityLabel: "标准", seconds: 5, input: "image" },
  { model: "wanxiang-v2-6", credits: 65, quality: "1080p", seconds: 5, input: "image" },
  { model: "MiniMax-Hailuo-2.3-Fast", credits: 24, quality: "1080p", seconds: 6, input: "image" },
  { model: "MiniMax-Hailuo-2.3", credits: 36, quality: "1080p", seconds: 6, input: "image" },
  { model: "kling-v2-6", credits: 75, quality: "high", qualityLabel: "高品质", seconds: 5, input: "image" },
  { model: "midjourney-video", credits: 180, quality: "720p", seconds: 5, input: "image" },
  { model: "MiniMax-Hailuo-o2", credits: 36, quality: "1080p", seconds: 6, input: "image" },
  { model: "viduq2", credits: 80, quality: "1080p", seconds: 8, input: "image" },
  { model: "viduq2-pro", credits: 176, quality: "1080p", seconds: 8, input: "image" },
  { model: "viduq2-turbo", credits: 128, quality: "1080p", seconds: 8, input: "image" },
  { model: "viduq3-pro", credits: 80, quality: "720p", seconds: 8, input: "image" },
  { model: "kling-v2-5-turbo-pro", credits: 25, quality: "high", qualityLabel: "高品质", seconds: 5, input: "image" },
  { model: "wanxiang-plus", credits: 40, quality: "720p", seconds: 5, input: "image" },
  { model: "wanxiang-preview", credits: 65, quality: "1080p", seconds: 5, input: "image" },
  { model: "pixverse-v5.5", credits: 60, quality: "720p", seconds: 5, input: "image" },
  { model: "pixverse-v5", credits: 90, quality: "1080p", seconds: 5, input: "image" },
  { model: "star-video2-fast", credits: 150, quality: "480p", seconds: 15, input: "image" },
  { model: "star-video2.5", credits: 100, quality: "480p", seconds: 5, input: "image" },
  { model: "star-video2.5", credits: 550, quality: "1080p", seconds: 5, input: "image" },
];

export function getVideoReferencePrice(model: string, settings?: { quality: string; duration: string }, hasImages?: boolean) {
  const samples = videoPriceSamples.filter(sample => sample.model === model);
  const matching = settings && samples.find(sample => sample.quality === settings.quality && sample.seconds === parseInt(settings.duration, 10) && (hasImages === undefined || sample.input === (hasImages ? "image" : "text")));
  const sample = matching || samples[0];
  if (!sample) return { label: "按素材时长报价", context: model === "omnihuman-1.5" ? "需上传音频后在 LibTV 确认积分" : "需上传参考视频后在 LibTV 确认积分", sample: undefined };
  return {
    label: sample.credits === 0 ? `参考 ${sample.originalCredits ?? 0} 积分` : `参考 ${sample.credits} 积分`,
    context: `${sample.seconds} 秒 · ${sample.qualityLabel || sample.quality.toUpperCase()} · ${sample.input === "image" ? "单图参考" : "文生视频"}${sample.credits === 0 ? " · 核对时限免" : sample.originalCredits ? " · 活动价" : ""}${settings && !matching ? " · 当前参数未核价" : ""}`,
    sample,
  };
}
