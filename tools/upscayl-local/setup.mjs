import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.join(root, ".runtime");
const tag = "v2.15.0";
const headers = { "User-Agent": "Jingzuo-Upscayl-Local-Test" };
async function fetchBytes(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(120000) });
      if (!response.ok) throw new Error("HTTP " + response.status + ": " + url);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}
const tree = JSON.parse((await fetchBytes("https://api.github.com/repos/upscayl/upscayl/git/trees/" + tag + "?recursive=1")).toString());
if (!Array.isArray(tree.tree) || tree.truncated) throw new Error("Could not read complete official source tree.");
const sourcePaths = [
  "resources/win/bin/upscayl-bin.exe",
  "resources/win/bin/vcomp140.dll",
  "resources/win/bin/vcomp140d.dll",
  "resources/models/upscayl-standard-4x.bin",
  "resources/models/upscayl-standard-4x.param",
  "resources/models/upscayl-lite-4x.bin",
  "resources/models/upscayl-lite-4x.param",
  "LICENSE",
  "Real-ESRGAN_LICENSE.txt",
];
const manifest = { tag, source: "https://github.com/upscayl/upscayl/tree/" + tag, tree: tree.sha, files: [] };
await mkdir(runtime, { recursive: true });
await Promise.all(sourcePaths.map(async (sourcePath) => {
  const entry = tree.tree.find((item) => item.path === sourcePath && item.type === "blob");
  if (!entry) throw new Error("Official file missing: " + sourcePath);
  const relative = sourcePath.startsWith("resources/") ? sourcePath.slice("resources/".length).replace("win/", "") : sourcePath;
  const output = path.join(runtime, relative);
  const gitHash = (data) => createHash("sha1").update(Buffer.from("blob " + data.length + "\0")).update(data).digest("hex");
  let data;
  try {
    data = await readFile(output);
    if (gitHash(data) !== entry.sha) data = undefined;
  } catch {}
  if (!data) {
    console.log("Downloading " + sourcePath + " (" + (entry.size / 1048576).toFixed(1) + " MiB)");
    data = await fetchBytes("https://raw.githubusercontent.com/upscayl/upscayl/" + tag + "/" + sourcePath);
    if (data.length !== entry.size || gitHash(data) !== entry.sha) throw new Error("Integrity check failed: " + sourcePath);
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, data);
  }
  manifest.files.push({ path: relative, sourcePath, size: data.length, gitBlobSha: entry.sha, sha256: createHash("sha256").update(data).digest("hex") });
}));
manifest.files.sort((a, b) => a.path.localeCompare(b.path));
await writeFile(path.join(runtime, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log("Official Upscayl " + tag + " ready. All files verified against GitHub Git blob hashes.");
