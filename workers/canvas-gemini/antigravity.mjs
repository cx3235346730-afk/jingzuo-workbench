import { execFile } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";

const cli = path.join(homedir(), ".local/bin/agy");
const cwd = "/opt/canvas-gemini/empty";
const authError = "请在 TK-Symphony 虚拟机中完成 Antigravity 的 Google 登录，再重新生成。";
const settings = {
  permissions: {
    deny: ["command(*)", "read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "download_url(*)", "mcp(*)"],
  },
};

function failure(detail) {
  if (/verify your account|not eligible for Antigravity/i.test(detail)) return new Error("Google 要求验证此账号才能使用 Antigravity。请在 TK-Symphony 的 Firefox 中完成账号验证，再重新生成。");
  if (/sign[ -]?in|log[ -]?in|unauthenticated|not authenticated|authentication required|invalid.grant|not logged in/i.test(detail)) return new Error(authError);
  if (/quota|rate.?limit|resource.exhausted/i.test(detail)) return new Error("Gemini 额度暂时用尽，请稍后再试。");
  return new Error("Antigravity 未完成生成，请检查虚拟机的网络和账号状态后重试。");
}

function run(args, timeout, input = "") {
  return new Promise((resolve, reject) => {
    const proc = execFile(cli, args, { cwd, timeout, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error?.killed) return reject(new Error("等待 Antigravity 回复超时，请稍后再试。"));
      if (error) return reject(failure(stderr + stdout));
      resolve(stdout);
    });
    proc.stdin.on("error", error => { if (error.code !== "EPIPE") reject(failure("")); });
    proc.stdin.end(input);
  });
}

async function generate(prompt) {
  const catalog = await run(["models"], 30000);
  const ids = Array.from(catalog.matchAll(/^\s*(gemini-[a-z0-9.-]+)\s+/gim), match => match[1])
    .filter(id => !/orchestrat|image|audio|video|embedding/i.test(id));
  const model = ids.find(id => id === "gemini-4-neon-medium") ?? ids.find(id => id.endsWith("-medium")) ?? ids[0];
  if (!model) {
    if (/sign[ -]?in/i.test(catalog)) throw new Error(authError);
    throw new Error("此 Antigravity 账号没有可选的 Gemini 文本模型，请在虚拟机中检查模型列表。");
  }
  const message = JSON.stringify({ event: "user", message: { content: prompt } }) + "\n";
  const output = await run(["--model", model, "--mode", "plan", "--settings", JSON.stringify(settings),
    "--disable-slash-commands", "--input-format", "stream-json", "--output-format", "stream-json", "--print-timeout", "8m"], 510000, message);
  for (const line of output.split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.event !== "result") continue;
    if (event.result?.status !== "SUCCESS") throw failure(String(event.result?.error ?? ""));
    const text = event.result?.response;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  throw new Error("Antigravity 没有返回可回填的文本，请重新生成。");
}

try {
  process.stdin.setEncoding("utf8");
  let request = "";
  for await (const chunk of process.stdin) {
    request += chunk;
    if (request.length > 260000) throw new Error("请求内容过长。");
  }
  let prompt;
  try { ({ prompt } = JSON.parse(request)); } catch {}
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 101000) throw new Error("无效的提示词。");
  process.stdout.write(JSON.stringify({ text: await generate(prompt) }));
} catch (error) {
  process.stdout.write(JSON.stringify({ error: error instanceof Error ? error.message : "Antigravity 调用失败。" }));
  process.exitCode = 1;
}
