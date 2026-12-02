export const taskTabAttentionAttribute = "data-qyh-task-attention";

const taskTabAttentionSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="13" fill="#111216"/>
  <circle cx="16" cy="16" r="10" fill="#C7F64A"/>
</svg>`;

export const taskTabAttentionFaviconHref = `data:image/svg+xml,${encodeURIComponent(taskTabAttentionSvg.trim())}`;

/** A completion marker is only needed when this exact browser document is not
 * the page the user is currently looking at. Each window evaluates this state
 * independently, so one task window cannot mark or clear another window. */
export function shouldShowTaskTabAttention(visibilityState: DocumentVisibilityState, hasFocus: boolean) {
  return visibilityState !== "visible" || !hasFocus;
}
