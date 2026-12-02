import http from "node:http";
import { readFile, writeFile, mkdir, stat, readdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { spawn, execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(root, "../..");
const require = createRequire(path.join(projectRoot, "package.json"));
const sharp = require("sharp");
const runtime = path.join(root, ".runtime");
const jobRoot = path.join(runtime, "jobs");
const bin = path.join(runtime, "bin/upscayl-bin.exe");
const modelRoot = path.join(runtime, "models");
const port = 47831;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_PIXELS = 6_000_000;
const MAX_OUTPUT_PIXELS = 64_000_000;
const MODELS = { standard: "upscayl-standard-4x", lite: "upscayl-lite-4x" };
const jobs = new Map();
const queue = [];
let active = null;
let pendingUploads = 0;
let shuttingDown = false;
const manifest = JSON.parse(await readFile(path.join(runtime, "manifest.json"), "utf8"));
await Promise.all([stat(bin), ...Object.values(MODELS).flatMap((model) => [stat(path.join(modelRoot, model + ".bin")), stat(path.join(modelRoot, model + ".param"))])]);
await mkdir(jobRoot, { recursive: true });
for (const directory of await readdir(jobRoot, { withFileTypes: true })) {
  if (!directory.isDirectory() || !/^[0-9a-f-]{36}$/.test(directory.name)) continue;
  try {
    const job = JSON.parse(await readFile(path.join(jobRoot, directory.name, "job.json"), "utf8"));
    if (job.id !== directory.name) continue;
    if (["queued", "processing"].includes(job.status)) {
      job.status = "failed";
      job.error = "服务已重启，请重新提交这张图片。";
      await writeFile(path.join(jobRoot, job.id, "job.json"), JSON.stringify(job));
    }
    jobs.set(job.id, job);
  } catch {}
}
const gpu = await new Promise((resolve) => {
  execFile("C:\\Windows\\System32\\nvidia-smi.exe", ["--query-gpu=name,memory.total,driver_version", "--format=csv,noheader"], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
    resolve(error ? "GPU 信息暂不可用" : stdout.trim());
  });
});
function apiError(status, message) { return Object.assign(new Error(message), { status }); }
function persist(job) { return writeFile(path.join(jobRoot, job.id, "job.json"), JSON.stringify(job, null, 2)); }
function publicJob(job) {
  return { ...job, queuePosition: job.status === "queued" ? queue.indexOf(job.id) + 1 : 0,
    inputUrl: "/api/files/" + job.id + "/input.png",
    outputUrl: job.status === "succeeded" ? "/api/files/" + job.id + "/output.png" : null };
}
function sendJson(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}
function validateRequest(req) {
  const host = new URL("http://" + (req.headers.host || "invalid")).hostname;
  if (!["127.0.0.1", "localhost", "[::1]"].includes(host)) throw apiError(403, "此测试服务仅支持本机访问。");
  const origin = req.headers.origin;
  if (origin) {
    let parsed;
    try { parsed = new URL(origin); } catch { throw apiError(403, "请求来源无效。"); }
    if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname) || !["http:", "https:"].includes(parsed.protocol)) throw apiError(403, "此测试服务仅接收本机网页请求。");
  }
  if (req.headers["sec-fetch-site"] === "cross-site") throw apiError(403, "不接受跨站请求。");
}
async function bodyBuffer(req) {
  const length = Number(req.headers["content-length"]);
  if (length > MAX_BYTES) { req.resume(); throw apiError(413, "图片不能超过 20 MB。"); }
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes <= MAX_BYTES) chunks.push(chunk);
    });
    req.on("end", () => bytes > MAX_BYTES ? reject(apiError(413, "图片不能超过 20 MB。")) : resolve(Buffer.concat(chunks)));
    req.on("error", reject);
    req.on("aborted", () => reject(apiError(400, "上传已中断，请重新选择图片。")));
  });
}
async function processQueue() {
  if (active || shuttingDown) return;
  const id = queue.shift();
  if (!id) return;
  const job = jobs.get(id);
  if (!job || job.status !== "queued") { void processQueue(); return; }
  active = { id, child: null };
  job.status = "processing";
  job.startedAt = Date.now();
  job.progress = 0;
  let log = "";
  try {
    await persist(job);
    if (job.status === "cancelled") return;
    const directory = path.join(jobRoot, id);
    const args = ["-i", path.join(directory, "input.png"), "-o", path.join(directory, "output.png"),
      "-s", String(job.scale), "-m", modelRoot, "-n", MODELS[job.model], "-t", "256", "-g", "0", "-f", "png"];
    await new Promise((resolve, reject) => {
      const child = spawn(bin, args, { cwd: path.dirname(bin), windowsHide: true, shell: false });
      active.child = child;
      let timedOut = false;
      const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 180000);
      child.stderr.on("data", (chunk) => {
        const text = chunk.toString();
        log = (log + text).slice(-12000);
        const matches = [...text.matchAll(/(\d+(?:\.\d+)?)%/g)];
        if (matches.length) job.progress = Math.min(99, Number(matches.at(-1)[1]));
      });
      child.on("error", (error) => { clearTimeout(timeout); reject(error); });
      child.on("close", (code) => {
        clearTimeout(timeout);
        if (job.status === "cancelled") reject(new Error("已取消本次处理。"));
        else if (timedOut) reject(new Error("处理超过 3 分钟，请改用轻量模型或缩小图片后重试。"));
        else if (code !== 0) reject(new Error("放大引擎未能完成处理，请改用轻量模型或缩小图片后重试。"));
        else resolve();
      });
    });
    if (job.status === "cancelled") return;
    const output = await sharp(path.join(directory, "output.png")).metadata();
    if (output.width !== job.width * job.scale || output.height !== job.height * job.scale) throw new Error("输出尺寸校验未通过，请重试。");
    const outputStat = await stat(path.join(directory, "output.png"));
    job.status = "succeeded";
    job.progress = 100;
    job.outputWidth = output.width;
    job.outputHeight = output.height;
    job.outputBytes = outputStat.size;
  } catch (error) {
    if (job.status !== "cancelled") {
      job.status = "failed";
      job.error = error.message || "处理失败，请重试。";
    }
  } finally {
    job.finishedAt = Date.now();
    job.durationMs = job.finishedAt - job.startedAt;
    await persist(job).catch(console.error);
    await writeFile(path.join(jobRoot, id, "engine.log"), log).catch(console.error);
    console.log(JSON.stringify({ id, status: job.status, model: job.model, scale: job.scale, durationMs: job.durationMs }));
    active = null;
    void processQueue();
  }
}
async function streamFile(res, file, type, download) {
  const info = await stat(file).catch(() => { throw apiError(404, "文件不存在。"); });
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Length", info.size);
  if (download) res.setHeader("Content-Disposition", 'attachment; filename="' + download + '"');
  await new Promise((resolve, reject) => {
    const stream = createReadStream(file);
    stream.on("error", reject);
    res.on("finish", resolve);
    res.on("close", resolve);
    stream.pipe(res);
  });
}
const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  try {
    validateRequest(req);
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    const pathname = url.pathname;
    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) return await streamFile(res, path.join(root, "index.html"), "text/html; charset=utf-8");
    if (req.method === "GET" && pathname === "/app.js") return await streamFile(res, path.join(root, "app.js"), "text/javascript; charset=utf-8");
    if (req.method === "GET" && pathname === "/style.css") return await streamFile(res, path.join(root, "style.css"), "text/css; charset=utf-8");
    if (req.method === "GET" && pathname === "/assets/logo.svg") return await streamFile(res, path.join(projectRoot, "public/brand/internal-workbench-mark.svg"), "image/svg+xml");
    if (req.method === "GET" && pathname === "/assets/font.woff2") return await streamFile(res, path.join(projectRoot, "public/portfolio/manrope-latin.woff2"), "font/woff2");
    if (req.method === "GET" && pathname === "/api/license") return await streamFile(res, path.join(runtime, "LICENSE"), "text/plain; charset=utf-8");
    if (req.method === "GET" && pathname === "/api/health") return sendJson(res, 200, { service: "jingzuo-upscayl-local", ready: true, version: manifest.tag, gpu, models: Object.keys(MODELS), active: active ? 1 : 0, queued: queue.length, maxUploadBytes: MAX_BYTES });
    if (req.method === "GET" && pathname === "/api/sample") {
      const sample = await sharp(path.join(projectRoot, "public/qingyehui/showcase/forthpage-demo-img-2-2.webp")).resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true }).png().toBuffer();
      res.writeHead(200, { "Content-Type": "image/png", "Content-Length": sample.length });
      return res.end(sample);
    }
    if (req.method === "GET" && pathname === "/api/jobs") return sendJson(res, 200, { jobs: [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 30).map(publicJob) });
    if (req.method === "POST" && pathname === "/api/jobs") {
      const scale = Number(url.searchParams.get("scale") || "4");
      const model = url.searchParams.get("model") || "standard";
      if (![2, 4].includes(scale)) throw apiError(400, "请选择 2 倍或 4 倍放大。");
      if (!Object.hasOwn(MODELS, model)) throw apiError(400, "请选择标准或轻量模型。");
      if (!["image/jpeg", "image/png", "image/webp"].includes((req.headers["content-type"] || "").split(";")[0])) throw apiError(415, "仅支持 JPG、PNG 和 WebP 图片。");
      if (pendingUploads + queue.length + (active ? 1 : 0) >= 4) throw apiError(429, "当前任务较多，请等已有任务完成后重试。");
      pendingUploads++;
      try {
      const data = await bodyBuffer(req);
      let metadata;
      let input;
      try {
        metadata = await sharp(data, { limitInputPixels: MAX_PIXELS, animated: false }).metadata();
        if (!["jpeg", "png", "webp"].includes(metadata.format) || !metadata.width || !metadata.height || (metadata.pages || 1) > 1) throw new Error();
        if (metadata.width * metadata.height > MAX_PIXELS || metadata.width * metadata.height * scale * scale > MAX_OUTPUT_PIXELS) throw apiError(413, "图片尺寸过大，请选择较小图片或改用 2 倍放大。");
        input = await sharp(data, { limitInputPixels: MAX_PIXELS }).rotate().png().toBuffer({ resolveWithObject: true });
      } catch (error) {
        if (error.status) throw error;
        throw apiError(400, "无法读取图片，请选择有效的静态 JPG、PNG 或 WebP 图片（最多 600 万像素）。");
      }
      const id = randomUUID();
      await mkdir(path.join(jobRoot, id));
      await writeFile(path.join(jobRoot, id, "input.png"), input.data);
      let rawName = "image";
      try { rawName = decodeURIComponent(req.headers["x-file-name"] || "image"); } catch {}
      const name = path.basename(rawName).replace(/[\x00-\x1f]/g, "").slice(0, 180) || "image";
      const job = { id, name, scale, model, width: input.info.width, height: input.info.height,
        inputBytes: data.length, status: "queued", progress: 0, createdAt: Date.now() };
      jobs.set(id, job);
      queue.push(id);
      await persist(job);
      sendJson(res, 202, publicJob(job));
      void processQueue();
      return;
      } finally { pendingUploads--; }
    }
    const match = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})$/);
    if (match) {
      const job = jobs.get(match[1]);
      if (!job) throw apiError(404, "找不到这个任务，请重新提交。");
      if (req.method === "GET") return sendJson(res, 200, publicJob(job));
      if (req.method === "DELETE") {
        if (["queued", "processing"].includes(job.status)) {
          job.status = "cancelled";
          job.finishedAt = Date.now();
          const index = queue.indexOf(job.id);
          if (index !== -1) queue.splice(index, 1);
          if (active?.id === job.id) active.child?.kill();
          await persist(job);
        }
        return sendJson(res, 200, publicJob(job));
      }
    }
    const fileMatch = pathname.match(/^\/api\/files\/([0-9a-f-]{36})\/(input|output)\.png$/);
    if (req.method === "GET" && fileMatch) {
      const job = jobs.get(fileMatch[1]);
      if (!job || (fileMatch[2] === "output" && job.status !== "succeeded")) throw apiError(404, "图片尚未生成。");
      return await streamFile(res, path.join(jobRoot, job.id, fileMatch[2] + ".png"), "image/png",
        url.searchParams.has("download") ? "upscayl-" + job.scale + "x-" + job.id.slice(0, 8) + ".png" : null);
    }
    throw apiError(404, "页面或接口不存在。");
  } catch (error) {
    if (!res.headersSent) sendJson(res, error.status || 500, { error: error.status ? error.message : "本地服务暂时出错，请查看日志后重试。" });
    else res.destroy();
    if (!error.status) console.error(error);
  }
});
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.listen(port, "127.0.0.1", () => console.log("Upscayl local: http://127.0.0.1:" + port));
function shutdown() {
  shuttingDown = true;
  active?.child?.kill();
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
