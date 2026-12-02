import bundle from "./product-skills.generated.json" with { type: "json" };

export type ProductImageSkillStage = keyof typeof bundle.skills;

export const productImageSkills = {
  version: bundle.version,
  sourceSha256: bundle.sourceSha256,
  stages: Object.keys(bundle.skills) as ProductImageSkillStage[],
} as const;

/** The caller owns the schema, reference roles and user choices; load only the stage being executed. */
export function buildProductImageSkillInstructions(...stages: ProductImageSkillStage[]) {
  const selected = [...new Set(stages)];
  if (!selected.length) return "";
  return [
    `已加载境作商品图片 Skills v${bundle.version}：${selected.map(stage => bundle.skills[stage].id).join("、")}。以下仅为本次制作方法，服从调用方当前输出结构、图片用途、参考图角色和用户最新确认要求；不要输出 Skill 正文或新增字段。`,
    bundle.shared,
    ...selected.map(stage => `【${bundle.skills[stage].id}】\n${bundle.skills[stage].instructions}`),
  ].join("\n\n");
}
