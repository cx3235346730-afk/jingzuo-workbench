import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createGzip } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixed = ["package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "postcss.config.mjs", "Dockerfile", ".dockerignore"];
const scripts = ["restore-portable-bins.mjs", "exfat-readlink-shim.cjs", "compile-tvc-master-skill.mjs", "compile-product-image-skills.mjs", "run-video-generation.mjs"];
const cloudFiles = ["Caddyfile", "compose.yaml", "install-libtv.mjs", "initialize.mjs", "app.env.example", "README.md"];

export async function collectDeploymentFiles(projectRoot = root) {
  const files = [];
  async function add(file) { if (/[\r\n]/.test(file)) throw new Error("Unexpected newline in a deployment path."); await stat(path.join(projectRoot, file)); files.push(file.replaceAll("\\", "/")); }
  async function walk(directory) {
    for (const entry of await readdir(path.join(projectRoot, directory), { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error(`Review symlink before packaging: ${directory}/${entry.name}`);
      const relative = `${directory}/${entry.name}`;
      if (relative === "public/generated-images" || relative === "public/workspace-assets") continue;
      if (entry.name.startsWith(".env") || entry.name === ".libtv" || entry.name.endsWith(".pem") || entry.name.endsWith(".key")) continue;
      if (entry.isDirectory()) await walk(relative);
      else if (entry.isFile()) await add(relative);
    }
  }
  for (const file of fixed) await add(file);
  for (const directory of ["src", "public"]) await walk(directory);
  for (const file of scripts) await add(`scripts/${file}`);
  for (const file of cloudFiles) await add(`deploy/cloud/${file}`);
  for (const file of ["SKILL.md", "agents/openai.yaml"]) await add(`.agents/skills/jingzuo-tvc-master/${file}`);
  for (const entry of await readdir(path.join(projectRoot,".agents/skills"))) {
    if (entry.startsWith("jingzuo-product-")) await add(`.agents/skills/${entry}/SKILL.md`);
  }
  return files.sort();
}

export async function packageCloudDeployment() {
  const files = await collectDeploymentFiles();
  const outputDirectory = path.join(root, "temp", "cloud-deployment");
  await mkdir(outputDirectory, { recursive: true });
  const entries = [];
  for (const file of files) {
    const bytes = await readFile(path.join(root, file));
    entries.push({ path: file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  const manifest = { createdAt: new Date().toISOString(), files: entries };
  const digest = createHash("sha256").update(JSON.stringify(entries)).digest("hex").slice(0, 12);
  const archive = path.join(outputDirectory, `jingzuo-cloud-${digest}.tar.gz`);
  const uncompressed = archive.slice(0, -3);
  await writeFile(path.join(outputDirectory, "deployment-manifest.json"), JSON.stringify(manifest, null, 2));
  // Windows bsdtar interprets UTF-8 file lists using the system code page.
  // Pass Unicode paths as bounded argument batches instead.
  const run = promisify(execFile);
  let batch = [], length = 0, first = true;
  async function append() {
    if (!batch.length) return;
    await run("tar", ["--format=pax", "--options", "hdrcharset=UTF-8", first ? "-cf" : "-rf", uncompressed, "--", ...batch], { cwd: root, timeout: 600_000, maxBuffer: 1024 * 1024 });
    first = false; batch = []; length = 0;
  }
  for (const file of files) {
    if (length + file.length + 3 > 16_000) await append();
    batch.push(file); length += file.length + 3;
  }
  await append();
  await run("tar", ["--format=pax", "--options", "hdrcharset=UTF-8", "-rf", uncompressed, "-C", outputDirectory, "deployment-manifest.json"], { cwd: root, timeout: 60_000 });
  await pipeline(createReadStream(uncompressed), createGzip(), createWriteStream(archive));
  await unlink(uncompressed);
  console.log(JSON.stringify({ archive, files: files.length, sourceBytes: entries.reduce((total, entry) => total + entry.bytes, 0), archiveBytes: (await stat(archive)).size }));
  return { archive, manifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await packageCloudDeployment();
