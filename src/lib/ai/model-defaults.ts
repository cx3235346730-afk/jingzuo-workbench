/** Shared GPT model for conversation, visual analysis, planning and orchestration.
 * Image rendering and LibTV video generation retain their specialized models.
 */
export const DEFAULT_GPT_MODEL = "gpt-6.1-sol";

export function getGptModelLabel(model: string): string {
  if (model === DEFAULT_GPT_MODEL) return "GPT 6.1 Sol";
  if (model === "gpt-6-astra") return "GPT 6 Astra";
  return model;
}
