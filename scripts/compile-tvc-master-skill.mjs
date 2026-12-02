import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const tvcMasterSkillSource = new URL("../.agents/skills/jingzuo-tvc-master/SKILL.md", import.meta.url);
export const tvcMasterSkillOutput = new URL("../src/lib/video/tvc-master-skill.generated.json", import.meta.url);
const sectionTitles = {
  purpose: "Purpose and priority",
  shared: "Shared operating rules",
  analysis: "Stage A — Evidence and creative treatment",
  directing: "Stage B — Directing and video prompts",
  repair: "Prompt repair",
  review: "Quality review",
};

/** Compile the reviewed Markdown source into a bundle that also works on deployments without local files. */
export function compileTvcMasterSkill(markdown) {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  const frontmatter = normalized.match(/^---\n([\s\S]+?)\n---\n/);
  if (!frontmatter || !/^name:\s*jingzuo-tvc-master\s*$/m.test(frontmatter[1]) || !/^description:\s*\S.+$/m.test(frontmatter[1])) {
    throw new Error("TVC Skill must have its own name and description frontmatter.");
  }
  const sections = {};
  const headings = [...normalized.matchAll(/^## (.+)$/gm)];
  for (const [key, title] of Object.entries(sectionTitles)) {
    const matches = headings.filter(heading => heading[1] === title);
    if (matches.length !== 1) throw new Error(`TVC Skill requires exactly one section: ${title}`);
    const heading = matches[0];
    const next = headings.find(item => item.index > heading.index);
    const text = normalized.slice(heading.index, next?.index).trim();
    if (text.slice(text.indexOf("\n") + 1).trim().length < 80) throw new Error(`TVC Skill section is incomplete: ${title}`);
    sections[key] = text;
  }
  return {
    id: "jingzuo-tvc-master",
    version: "2026-10-15.1",
    sourceSha256: createHash("sha256").update(normalized).digest("hex"),
    sections,
  };
}

export async function writeTvcMasterSkill() {
  const compiled = compileTvcMasterSkill(await readFile(tvcMasterSkillSource, "utf8"));
  const serialized = `${JSON.stringify(compiled, null, 2)}\n`;
  const existing = await readFile(tvcMasterSkillOutput, "utf8").catch(error => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  if (existing !== serialized) await writeFile(tvcMasterSkillOutput, serialized, "utf8");
  return compiled;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const compiled = await writeTvcMasterSkill();
  console.log(`Compiled ${compiled.id} ${compiled.version} (${compiled.sourceSha256.slice(0, 12)})`);
}
