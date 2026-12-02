import { VIDEO_BATCH_MAX_COUNT } from "./composer-settings";

/** Always show ten editable slots; submission separately skips empty prompts. */
export function getVideoBatchPrompts(prompts: readonly string[]): string[] {
  return Array.from({ length: VIDEO_BATCH_MAX_COUNT }, (_, index) => prompts[index] ?? "");
}
