export type ExplicitOutputIntent = "image" | "text" | null;

const imageTargets = "(?:图|图片|照片|主图|产品图|商品图|白底图|场景图|效果图|应用图|海报|插画|头像|封面|壁纸|logo)";
const imageActions = "(?:生成|出图|生图|画|画图|做图|制作|设计|创作|渲染)";

export function getExplicitOutputIntent(text: string): ExplicitOutputIntent {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;

  const explicitImageNegation = new RegExp(
    `(?:不要|别|不用|不需要|无需|先不要|暂时不要|不要再|禁止|停止|没让你|不是让你).{0,16}${imageActions}.{0,8}${imageTargets}|(?:不要|别|不用|不需要|无需).{0,12}(?:输出|给我|返回|展示).{0,8}${imageTargets}`,
    "i",
  );
  const compactImageNegation = /(?:不要|别|不用|不需要|无需|先不要|暂时不要|不要再|禁止|停止|没让你|不是让你).{0,16}(?:出图|生图|做图|画图|改图|修图|生成图片|生成图像|生成主图)/i;
  const explicitTextOnly = /(?:只|仅|先|暂时).{0,10}(?:分析|描述|解释|回答|写文案|写提示词|整理|拆解|给建议|文字|文本)|(?:只要|只需要).{0,8}(?:文字|文本|分析|建议|文案|提示词)/i;

  if (explicitImageNegation.test(normalized) || compactImageNegation.test(normalized) || explicitTextOnly.test(normalized)) return "text";

  const promptOnlyRequest = /(?:写|编写|整理|输出|列出|给我|帮我|制作|生成).{0,24}(?:生图|图片|图像|主图)?\s*(?:提示词|prompt|方案|脚本|分镜)(?:模板)?/i;
  const executeExistingPlan = new RegExp(
    `(?:用|按|按照|根据|基于).{0,24}(?:提示词|prompt|方案|脚本|分镜|上面|以上|这些).{0,24}${imageActions}.{0,12}${imageTargets}?|(?:把|将).{0,24}(?:提示词|prompt|方案|脚本|分镜).{0,16}(?:做成|变成|生成成|转成).{0,8}${imageTargets}|(?:提示词|prompt|方案|脚本|分镜).{0,40}(?:并|然后|再|直接)?\s*${imageActions}.{0,12}${imageTargets}`,
    "i",
  );
  const actionBeforeImage = new RegExp(
    `${imageActions}(?:出来|成|为)?[：:\s，,、]*(?:一|二|两|三|四|五|六|七|八|九|十|\d{1,2})?\s*(?:张|幅|个)?\s*.{0,36}${imageTargets}`,
    "i",
  );
  const imageBeforeAction = new RegExp(
    `${imageTargets}.{0,28}(?:直接)?(?:生成出来|做出来|画出来|制作出来|出图|生图|生成|渲染)` ,
    "i",
  );
  const independentBatch = new RegExp(
    `(?:每张|各张|分别|逐张|单独|独立).{0,16}${imageActions}|${imageActions}.{0,16}(?:每张|各张|分别|逐张|单独|独立).{0,12}${imageTargets}`,
    "i",
  );

  if (executeExistingPlan.test(normalized)) return "image";

  if (promptOnlyRequest.test(normalized)) return "text";

  if (actionBeforeImage.test(normalized) || imageBeforeAction.test(normalized) || independentBatch.test(normalized)) {
    return "image";
  }

  return null;
}

export function isPreviousImageRepeatRequest(text: string) {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[。！!？?，,；;：:]+$/g, "")
    .replace(/\s+/g, "");

  if (!normalized || /^(?:不要|别|不用|停止|取消)/.test(normalized)) return false;

  const repeatCommand = /^(?:请)?(?:再(?:生成|做|画|出|来)|重新(?:生成|做|画|出)|重做|重来|再试)(?:一遍|一次|一张|一个|一幅|一版)?(?:和?(?:上一张|上面|刚才)?(?:一样|相同|同样|类似)的?)?$/i;
  const sameAgain = /^(?:请)?(?:(?:和)?(?:上一张|上面|刚才)?(?:一样|相同|同样|类似)的?)(?:再(?:生成|做|画|出|来))(?:一遍|一次|一张|一个|一幅|一版)?$/i;
  const alternateVersion = /^(?:请)?(?:换|再来)(?:一个)?(?:版本|一版|一张)(?:一样|同样|类似)?(?:的)?$/i;
  const contextualRepeat = /^(?:请)?(?:按|按照|照着|沿用|基于)(?:上一张|上面|刚才|原来|之前)(?:的)?(?:再|重新)(?:生成|做|画|出)(?:一遍|一次|一张|一个|一幅|一版)?$/i;

  return repeatCommand.test(normalized) || sameAgain.test(normalized) || alternateVersion.test(normalized) || contextualRepeat.test(normalized);
}

export function buildPreviousImageRepeatPrompt(userText: string, previousPrompt?: string) {
  return [
    "延续上一轮图片任务，生成一张新的独立成图。",
    previousPrompt ? `上一轮完整成图要求：\n${previousPrompt}` : "请严格沿用上一轮图片的主题和视觉要求。",
    `用户本轮要求：${userText}`,
    "执行要求：必须保持上一轮的核心主题、年代、地点、人物关系、主体内容、事件类型、参与规模、画面风格、色调和构图方向，不得把本轮这句简短指令当作新的画面题材。若主题是聚会、派对、团聚或集体活动，必须表现多名参与者正在共同互动，不能退化成单人或双人肖像。可以自然变化人物动作、表情、镜头位置和局部陈设，让结果是同一要求下的新版本；不要引入无关食物、产品或场景，不要拼贴，也不要复制上一张图片的像素。直接生成最终图片。",
  ]
    .filter(Boolean)
    .join("\n\n");
}
