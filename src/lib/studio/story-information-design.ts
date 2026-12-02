type StoryInformationDesignInput = {
  language: string;
  firstImageMode: "design" | "white-background";
  count?: number;
  requirement?: string;
};

type StoryInformationDesignPlan = {
  slides: readonly {
    order: number;
    headline?: string;
    subtitle?: string;
    labels?: readonly string[];
  }[];
};

const scope = "(?:全套|整套|全部|所有(?:图片|页面|图)?|每一?张|每一?页|十张|10张)";
const photoOnly = "(?:纯摄影|无(?:新增)?(?:文案|文字|字)|不(?:要|加|添加)(?:任何|新增|额外)?(?:文案|文字|字)|仅(?:用|保留)?(?:商品)?摄影)";
const scopedPhotoOnly = new RegExp(`${scope}[^，,。；;\\n]{0,18}${photoOnly}|${photoOnly}[^，,。；;\\n]{0,12}${scope}`, "u");
const negatedPhotoOnly = new RegExp(`(?:不要|避免|禁止|不能|不希望|不再|不做|别)[^，,。；;\\n]{0,10}${scope}[^，,。；;\\n]{0,10}(?:纯摄影|无文案|无字)|${scope}[^，,。；;\\n]{0,10}(?:不要|避免|禁止|不能|不希望|不再|不做|别)[^，,。；;\\n]{0,5}(?:纯摄影|无文案|无字)`, "u");

function prefersAllPhotography(requirement = "") {
  return requirement.split(/[，,。；;\n]/u).some(clause =>
    scopedPhotoOnly.test(clause) && !negatedPhotoOnly.test(clause));
}

function requestsRichInformation(requirement = "") {
  return requirement.split(/[，,。；;\n]/u).some(clause =>
    /副标题|说明文案|辅助文案|丰富(?:的)?(?:信息|文案)|信息(?:更)?丰富|图文设计|信息设计|完整(?:的)?文案|标题.{0,8}(?:文案|说明)/u.test(clause)
    && !/(?:不要|无需|不需要|禁止|不加|不添加|不含|省略)[^，,。；;\n]{0,10}(?:副标题|说明文案|辅助文案|丰富(?:的)?(?:信息|文案)|图文设计|信息设计|文案)/u.test(clause)
    && !/(?:副标题|说明文案|辅助文案|文案).{0,5}(?:也)?(?:不要|无需|不需要|不加|不添加)/u.test(clause));
}

const pageNumber = "(?:10|[1-9]|[一二三四五六七八九十])(?![0-9一二三四五六七八九十])";
const pageSelection = new RegExp(`第\\s*(${pageNumber}\\s*(?:张|页)?(?:\\s*(?:至|到|[-–—~～、及和])\\s*第?\\s*${pageNumber}\\s*(?:张|页)?)*)`, "gu");
const chinesePageNumbers: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

/** Recognize only explicit page lists/ranges; unclear exclusions stay with editorial review. */
function findNoCopyPages(requirement = "") {
  const pages = new Set<number>();
  let uncertain = false;
  for (const clause of requirement.split(/[，,。；;\n]/u)) {
    if (!/纯摄影|无(?:新增)?(?:文案|文字|字)|不(?:要|加|添加)(?:任何|新增|额外)?(?:文案|文字|字)/u.test(clause)) continue;
    // “不要纯摄影/不要无文案” asks for richer design, not a no-copy exception.
    if (/(?:不要|避免|禁止|不能|不希望|不再|不做|别)\s*(?:纯摄影|无(?:新增)?(?:文案|文字|字))/u.test(clause)) continue;
    const selections = [...clause.matchAll(pageSelection)];
    if (!selections.length) {
      if (/第|(?:前|后|部分|指定|其中).{0,8}(?:张|页)/u.test(clause)) uncertain = true;
      continue;
    }
    for (const selection of selections) {
      const compact = selection[1].replace(/[第张页\s]/gu, "");
      const tokens = [...compact.matchAll(/(10|[1-9]|[一二三四五六七八九十])|([至到\-–—~～、及和])/gu)].map(match => match[0]);
      let previous: number | undefined;
      let connector = "";
      for (const token of tokens) {
        const number = chinesePageNumbers[token] ?? Number(token);
        if (!Number.isInteger(number)) { connector = token; continue; }
        if (previous !== undefined && /^[至到\-–—~～]$/u.test(connector)) {
          if (number < previous) { uncertain = true; break; }
          for (let order = previous; order <= number; order++) pages.add(order);
        } else pages.add(number);
        previous = number;
        connector = "";
      }
    }
  }
  return { pages, uncertain };
}

/** Planning direction only; rendering still uses the page's approved text fields. */
export function buildStoryInformationDesignInstruction(input: StoryInformationDesignInput) {
  if (input.language === "不添加文案" || prefersAllPhotography(input.requirement)) {
    return "【信息设计模式】用户选择全套无新增文案或纯摄影，优先遵守此要求：headline、subtitle为空，labels=[]，文字权重为0。以商品、构图、光线与视觉节奏完成设计，不以图形、徽章或标注偷偷加字；真实原包装印刷仍须保留。";
  }
  return [
    "【完整商品信息设计】已选择文案语言时，默认以信息完整的商品设计页规划：主标题表达单一主题，解释性副标题补充其意义，再用2–3条有依据的短说明承接细节；短说明写入labels，不另造body或copyMode字段。不是只在产品照旁放一句口号，也不是为了凑字重复标题。",
    "按页任务在composition、visualConcept与textHierarchy明确字体层级、主副标题与短文的空间关系，并安排获准的图形、色块、分隔线、事实标注或局部关系，让摄影与文字共同组成画面。事实标注必须有原图或用户确认依据；抽象图形不能暗示未经证实的功效或数字。不强迫evidenceModules数量，不为每页都添加相同小窗或图标。",
    "整套交替安排信息密度与镜头，允许少量有明确节奏任务的纯摄影页；微距或静态场景本身不是省略全部文案的理由。内容不足时用真实可见形态、包装标称或中性使用情境解释，不编造性能、认证、功效、尺寸或装箱承诺。用户明确指定的单页无字要求仍优先。",
    input.firstImageMode === "white-background" ? "白底首图是硬性例外：第1张headline、subtitle为空、labels=[]、文字权重0，不加场景、装饰或证据窗；其余设计页执行完整信息设计。" : "设计型首图可以有主副标题和短文，仍以真实商品识别为先，不把设计图库等同于平台白底MAIN主图。",
    "以上仅用于策划阶段写出待确认内容。渲染阶段只执行本页已批准的headline、subtitle、labels及构图设计，空字段不得自动补字或自造新模块；用户清空文案时不恢复旧稿。",
  ].join("\n");
}

/** Apply only to newly analyzed plans explicitly requesting richer information. */
export function validateNewStoryInformationDesign(plan: StoryInformationDesignPlan, input: StoryInformationDesignInput) {
  if (input.language === "不添加文案" || prefersAllPhotography(input.requirement) || !requestsRichInformation(input.requirement)) return;
  const exclusions = findNoCopyPages(input.requirement);
  if (exclusions.uncertain) return;
  const designPages = plan.slides.filter(page => !(input.firstImageMode === "white-background" && page.order === 1) && !exclusions.pages.has(page.order));
  if (!designPages.length) return;
  const hasTitleAndSubtitle = (page: typeof designPages[number]) => Boolean(page.headline?.trim() && page.subtitle?.trim());
  const noteCount = (page: typeof designPages[number]) => new Set(page.labels?.map(value => value.trim()).filter(Boolean)).size;
  const titleTarget = Math.ceil(designPages.length / 2);
  const noteTarget = Math.ceil(designPages.length / 3);
  const minimumNotes = designPages.length === 1 ? 1 : 2;
  const titled = designPages.filter(hasTitleAndSubtitle);
  const explained = designPages.filter(page => noteCount(page) >= minimumNotes);
  const issues = [];
  if (titled.length < titleTarget) issues.push(`主标题与解释副标题同时完整的设计页仅${titled.length}/${designPages.length}，至少需要${titleTarget}页；请补足第${designPages.filter(page => !hasTitleAndSubtitle(page)).map(page => page.order).join("、")}页中的相应页面`);
  if (explained.length < noteTarget) issues.push(`至少${minimumNotes}条不同且非空的labels短说明仅覆盖${explained.length}/${designPages.length}设计页，至少需要${noteTarget}页；请修订第${designPages.filter(page => noteCount(page) < minimumNotes).map(page => page.order).join("、")}页中的相应页面`);
  if (issues.length) throw new Error(`新方案未满足明确要求的丰富信息设计：${issues.join("；")}。仅用有依据的短文补足，不虚构声明，不强制增加证据窗；保留指定无字页与白底首图例外。`);
}
