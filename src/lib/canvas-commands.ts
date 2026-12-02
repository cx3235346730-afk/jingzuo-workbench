import { canvasCliParams, object, type CanvasGeneratorKind, type CanvasParam, type CanvasReference, type ModelSchema, type TimelineClip } from "./canvas-models";
import { replaceCanvasImageMentions, type CanvasImageMention } from "./canvas-image-mentions";
export type RemoteCanvasReference = { key: string; localId: string };
export function buildCanvasNodeArgs(input: { kind: CanvasGeneratorKind; prompt: string; promptImageMentions?: CanvasImageMention[]; mode: string; params: Record<string, CanvasParam>; references: CanvasReference[]; clips?: TimelineClip[]; mix?: Record<string, unknown> }, schema: ModelSchema, modelName: string, project: string, nodeName: string, refs: RemoteCanvasReference[]) {
  const args = ["node", "create", nodeName, "-t", input.kind, "-p", project];
  for (const ref of refs) args.push("--left", ref.key);
  if (input.kind === "video-clip") {
    const clips = (input.clips ?? []).map(clip => { const ref = refs.find(ref => ref.localId === clip.sourceNodeId); if (!ref) throw new Error("时间线素材引用已断开。"); return { ...clip, sourceNodeId: ref.key }; });
    args.push("-u", `clipTimelineData=${JSON.stringify({ clips, ...input.mix })}`);
  } else {
    const namedPrompt = replaceCanvasImageMentions(input.prompt, input.promptImageMentions, input.references, reference => {
      const remote = refs.find(ref => ref.localId === reference.id);
      if (!remote) throw new Error("提示词中的参考图片上传失败，请重新选择。");
      return `{{Node ${remote.key}}}`;
    });
    const prompt = namedPrompt.replace(/@(\d+)\b/g, (match, index: string) => refs[Number(index) - 1] ? `{{Node ${refs[Number(index) - 1].key}}}` : match);
    args.push("--prompt", prompt, "-s", `model=${modelName}`);
    if (Object.keys(object(object(schema.properties?.modeType).items)).includes(input.mode)) args.push("-s", `modeType=${input.mode}`);
    for (const [key, value] of canvasCliParams(schema, input.mode, input.params, input.references)) args.push("-s", `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`);
    if (input.kind === "script" || input.kind === "storyboard") args.push("-s", "scene=script-generate");
  }
  return args;
}
/** The shortcut command itself runs generation. Never run that node a second time. */
export function buildCanvasRunArgs(project: string, nodeKey: string, shortcut?: string, referenceKey?: string) {
  if (shortcut) { if (!referenceKey) throw new Error("快捷操作需要参考图。"); return ["image", "shortcut", shortcut, "-n", referenceKey, "-p", project]; }
  return ["node", nodeKey, "-p", project, "--run"];
}
