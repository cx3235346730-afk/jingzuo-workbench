import { spawn } from "node:child_process";
import path from "node:path";
import { antigravityCanvasKey } from "@/lib/canvas-gemini";
import { parseGptCanvasRows } from "./gpt";
import type { CanvasRunInput } from "./libtv";

export function geminiVmDirectory() { return process.env.CANVAS_GEMINI_VM_DIR?.trim(); }

let pending = Promise.resolve();

export function generateGeminiCanvas(input: CanvasRunInput) {
  const task = pending.then(() => runGeminiCanvas(input));
  pending = task.then(() => undefined, () => undefined);
  return task;
}

async function runGeminiCanvas(input: CanvasRunInput) {
  const directory = geminiVmDirectory();
  if (!directory) throw new Error("此工作台尚未连接 Gemini 虚拟机。");
  const script = input.kind === "script" || input.kind === "storyboard";
  const native = input.modelKey === antigravityCanvasKey;
  const prompt = script ? "根据以下要求输出分镜 JSON 数组，每项包含 durationSeconds、plotDescription、imageGenerationPrompt、videoMotionPrompt 和 dialogue。只输出 JSON。\n\n" + input.prompt : input.prompt;
  const text = await new Promise<string>((resolve, reject) => {
    const child = spawn("ssh", ["-T", "-F", process.platform === "win32" ? "NUL" : "/dev/null",
      "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", "StrictHostKeyChecking=yes",
      "-o", "UserKnownHostsFile=known_hosts", "-o", "ConnectTimeout=8",
      "-i", path.join(directory, "canvas-gemini"), "-p", "15029", native ? "canvas-agy@127.0.0.1" : "seller@127.0.0.1"],
      { cwd: directory, windowsHide: true, timeout: 800000, stdio: ["pipe", "pipe", "ignore"] });
    let reply = "";
    const unavailable = () => reject(new Error(native ? "连接 Antigravity 失败，请检查 TK-Symphony 虚拟机中的画布服务。" : "连接 Gemini 虚拟机失败，请检查虚拟机和 Firefox 是否正在运行。"));
    child.on("error", unavailable);
    child.stdin.on("error", unavailable);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      reply += chunk;
      if (reply.length > 1000000) child.kill();
    });
    child.on("close", code => {
      try {
        const value = JSON.parse(reply);
        if (code === 0 && typeof value.text === "string" && value.text.trim()) resolve(value.text);
        else reject(new Error(typeof value.error === "string" ? value.error : "Gemini 未返回文本。"));
      } catch { if (code === 75) reject(new Error("Gemini 虚拟机正在处理其他任务，请稍后再试。")); else unavailable(); }
    });
    child.stdin.end(JSON.stringify({ prompt }));
  });
  if (!script) return { text };
  const rows = parseGptCanvasRows(text);
  if (native && !rows.length) throw new Error("Antigravity 返回的分镜格式无法识别，请重新生成。");
  return { text, rows };
}
