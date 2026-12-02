import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const productImageSkillStages = ["evidence", "selling-points", "planning", "art-direction", "poster", "retouch", "series", "review", "revision"];
const output = new URL("../src/lib/image/product-skills.generated.json", import.meta.url);

export function compileProductImageSkills(sources) {
  let shared;
  let version;
  const skills = {};
  const hash = createHash("sha256");
  for (const stage of productImageSkillStages) {
    const source = sources[stage]?.replace(/\r\n/g, "\n").trim();
    if (!source) throw new Error(`Missing product image Skill: ${stage}`);
    const frontmatter = source.match(/^---\n([\s\S]+?)\n---\n/);
    const name = frontmatter?.[1].match(/^name:\s*(.+)$/m)?.[1].trim();
    const description = frontmatter?.[1].match(/^description:\s*(.+)$/m)?.[1].trim();
    const sourceVersion = frontmatter?.[1].match(/^ {2}version:\s*(.+)$/m)?.[1].trim();
    const sharedRules = source.match(/^## Shared rules\n([\s\S]+?)\n## Stage instructions\n/m)?.[1].trim();
    const instructions = source.match(/^## Stage instructions\n([\s\S]+)$/m)?.[1].trim();
    if (name !== `jingzuo-product-${stage}` || !description || !sourceVersion || !sharedRules || !instructions || instructions.length < 300) {
      throw new Error(`Incomplete product image Skill: ${stage}`);
    }
    if (version && version !== sourceVersion || shared && shared !== sharedRules) throw new Error("Product image Skills must share one version and shared rules.");
    version = sourceVersion;
    shared = sharedRules;
    hash.update(`${stage}\n${source}\n`);
    skills[stage] = { id: name, description, instructions };
  }
  return { version, sourceSha256: hash.digest("hex"), shared, skills };
}

export async function writeProductImageSkills() {
  const sources = Object.fromEntries(await Promise.all(productImageSkillStages.map(async stage => [stage, await readFile(new URL(`../.agents/skills/jingzuo-product-${stage}/SKILL.md`, import.meta.url), "utf8")])));
  const compiled = compileProductImageSkills(sources);
  const serialized = `${JSON.stringify(compiled, null, 2)}\n`;
  const existing = await readFile(output, "utf8").catch(error => { if (error.code === "ENOENT") return ""; throw error; });
  if (existing !== serialized) await writeFile(output, serialized, "utf8");
  return compiled;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const compiled = await writeProductImageSkills();
  console.log(`Compiled ${productImageSkillStages.length} product image Skills ${compiled.version} (${compiled.sourceSha256.slice(0, 12)})`);
}
