export type ImageDeliveryReview = {
  status: "pending" | "passed" | "needs-revision" | "unavailable";
  summary: string;
  resolutionNotice?: string;
};

export const imageReviewLabels: Record<ImageDeliveryReview["status"], string> = {
  pending: "待验收",
  passed: "AI审稿通过",
  "needs-revision": "待修正",
  unavailable: "验收未完成",
};

/** Old records stay unreviewed; a completed generation is never a quality pass. */
export function normalizeImageReview(value: unknown): ImageDeliveryReview | undefined {
  if (!value || typeof value !== "object") return undefined;
  const review = value as Partial<ImageDeliveryReview>;
  if (!review.status || !Object.hasOwn(imageReviewLabels, review.status) || typeof review.summary !== "string") return undefined;
  const resolutionNotice = typeof review.resolutionNotice === "string" ? review.resolutionNotice.slice(0, 6000) : undefined;
  return {
    status: review.status === "passed" && resolutionNotice ? "needs-revision" : review.status,
    summary: review.summary.slice(0, 6000),
    ...(resolutionNotice ? { resolutionNotice } : {}),
  };
}
