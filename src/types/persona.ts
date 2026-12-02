/**
 * Persona + workflow domain types. Personas and workflows are intentionally
 * distinct shapes (requirement: 工作流与普通人设数据完全独立) even though they
 * are persisted in the same workspace file under separate arrays.
 */

export type ImageSizePreset = "1k" | "2k" | "4k";

export type WorkflowReferenceImage = {
  id: string;
  dataUrl: string;
  name?: string;
};

export type WorkflowReference = {
  id: string;
  /** Up to N reference images for this group (a workflow supports up to 10
   *  groups, each multi-image). */
  images?: WorkflowReferenceImage[];
  imageDataUrl?: string;
  imageName?: string;
  /** Only groups whose `prompt` is non-empty are actually generated. */
  prompt: string;
};

export type Persona = {
  id: string;
  name: string;
  desc: string;
  prompt: string;
  /** When true, an image/task message merges the builtin prompt and generates
   *  directly without echoing the generation prompt as text. */
  generateImage?: boolean;
  /** Workflow-only fields. Absent on plain personas. */
  workflowReferences?: WorkflowReference[];
  workflowFontReference?: string;
  workflowFontReferenceImages?: WorkflowReferenceImage[];
};
