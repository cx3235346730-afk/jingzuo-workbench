import skill from "./tvc-master-skill.generated.json" with { type: "json" };

export const tvcMasterSkill = {
  id: skill.id,
  version: skill.version,
  sourceSha256: skill.sourceSha256,
} as const;

export type TvcMasterSkillStage = "analysis" | "directing" | "repair";

/** Load only the relevant chapter; output schemas, selected timing and language remain owned by the caller. */
export function buildTvcMasterSkillInstructions(stage: TvcMasterSkillStage) {
  const sections = stage === "repair"
    ? [skill.sections.purpose, skill.sections.repair]
    : [skill.sections.purpose, skill.sections.shared, skill.sections[stage], skill.sections.review];
  const task = stage === "analysis" ? "产品证据与创意方案" : stage === "directing" ? "导演执行、分镜与视频提示词" : "指定提示词的有界修复";
  return `已加载制作 Skill：${skill.id} v${skill.version}。本次只执行${task}，只应用本阶段相关检查。以下是制作方法；最终交付必须服从本次调用提供的 JSON 字段、时间轴、字符预算和原始用户要求，不输出 Skill 本身。\n\n${sections.join("\n\n")}`;
}
