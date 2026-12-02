/**
 * 便携开发环境:自动恢复跨平台原生二进制
 * ============================================================
 *
 * 为什么需要这个脚本?
 *   npm 在 `npm install` / `npm ci` 时,会按"当前平台"清理掉所有
 *   os/cpu 不匹配的原生二进制包。在 Windows 上跑会把 Mac 的 darwin
 *   包清光,反之亦然 —— 这是 npm 的固有行为,防不住。
 *
 *   本脚本作为 postinstall 钩子,在每次 `npm install` 之后自动把
 *   被清理掉的 Mac 原生二进制包补回来,保证 node_modules 始终是
 *   "三平台齐备"的便携状态。
 *
 *   这样 AI agent(codex/zcode/claude)或开发者正常跑 `npm install`
 *   时,完全无感知 —— 结束后 Mac 二进制会自动恢复,不用惦记红线。
 *
 * 幂等:每个包已存在就跳过,不会重复下载。
 * 防递归:用环境变量 PORTABLE_BINS_RESTORING 守卫,避免
 *   postinstall → npm → postinstall 死循环。
 * 静默失败:恢复失败只警告,不让 npm install 报错退出。
 */

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

// 防递归守卫:本脚本内部跑 npm 时会设这个变量,避免再次触发自己
if (process.env.PORTABLE_BINS_RESTORING === "1") {
  process.exit(0);
}

const projectRoot = path.resolve(import.meta.dirname, "..");
const nodeModules = path.join(projectRoot, "node_modules");

// 需要保证存在的 Win/Mac 原生二进制包(版本与 package-lock.json 一致)
// 每项:[包名, 版本, 验证文件存在性用的相对路径(相对 node_modules)]
const PORTABLE_PACKAGES = [
  ["@next/swc-darwin-arm64", "16.2.1", "@next/swc-darwin-arm64"],
  ["@next/swc-darwin-x64", "16.2.1", "@next/swc-darwin-x64"],
  [
    "@next/swc-win32-x64-msvc",
    "16.2.1",
    "@next/swc-win32-x64-msvc",
  ],
  [
    "@tailwindcss/oxide-darwin-arm64",
    "4.2.2",
    "@tailwindcss/oxide-darwin-arm64",
  ],
  [
    "@tailwindcss/oxide-darwin-x64",
    "4.2.2",
    "@tailwindcss/oxide-darwin-x64",
  ],
  [
    "@tailwindcss/oxide-win32-x64-msvc",
    "4.2.2",
    "@tailwindcss/oxide-win32-x64-msvc",
  ],
  [
    "lightningcss-darwin-arm64",
    "1.32.0",
    "lightningcss-darwin-arm64",
  ],
  ["lightningcss-darwin-x64", "1.32.0", "lightningcss-darwin-x64"],
  [
    "lightningcss-win32-x64-msvc",
    "1.32.0",
    "lightningcss-win32-x64-msvc",
  ],
  ["@img/sharp-darwin-arm64", "0.35.3", "@img/sharp-darwin-arm64"],
  ["@img/sharp-darwin-x64", "0.35.3", "@img/sharp-darwin-x64"],
  ["@img/sharp-win32-x64", "0.35.3", "@img/sharp-win32-x64"],
  [
    "@img/sharp-libvips-darwin-arm64",
    "1.3.2",
    "@img/sharp-libvips-darwin-arm64",
  ],
  [
    "@img/sharp-libvips-darwin-x64",
    "1.3.2",
    "@img/sharp-libvips-darwin-x64",
  ],
];

// 找出缺失的包(幂等:已存在的不重装)
// 封装成函数,因为 verifySharpIntegrity 重装 sharp 可能清掉 darwin 包,
// 需要在它之后重新计算。
function getMissing() {
  return PORTABLE_PACKAGES.filter(([, , checkPath]) => {
    const fullPath = path.join(nodeModules, checkPath);
    return !existsSync(fullPath);
  });
}

// patchPhoenixExports:修复 @supabase/phoenix 包的 exports 字段格式错误
// 该包 0.4.5 版本的 package.json 缺少 "." 键,导致 webpack 报
// "Can't resolve '@supabase/phoenix'"(Node 能 resolve 但 webpack 不能)。
// 这是 supabase 包本身的 bug,每次 npm install 都会重现,所以这里自动修复。
async function patchPhoenixExports() {
  const pjPath = path.join(nodeModules, "@supabase/phoenix/package.json");
  if (!existsSync(pjPath)) return; // phoenix 没装,跳过

  let raw;
  try {
    raw = await readFile(pjPath, "utf8");
  } catch {
    return;
  }

  const data = JSON.parse(raw);
  // 检测缺陷:exports 存在但没有 "." 键(说明是损坏的原始版本)
  if (!data.exports || data.exports["."]) {
    return; // 没有 exports 或已经有 "." 键,无需修复
  }

  // 修复:把顶层的 import/require 包到 "." 键下
  const fixed = {
    ".": { ...data.exports },
  };
  data.exports = fixed;

  try {
    await writeFile(pjPath, JSON.stringify(data, null, 2) + "\n", "utf8");
    console.log(`🔧 [portable] 已修复 @supabase/phoenix 的 exports 字段(补 "." 键)`);
  } catch (error) {
    console.warn(`⚠️  [portable] 修复 phoenix exports 失败:${error.message}`);
  }
}

// verifySharpIntegrity:检测 sharp 包的 ESM 文件完整性,损坏则彻底重装
// 背景:之前为修 phoenix 问题反复 npm install,曾导致 sharp 包文件被损坏
// (sharp.mjs、utility.mjs 等 ESM 文件丢失),而 npm 因版本号没变不会重下,
// 导致 /api/image 报 ERR_MODULE_NOT_FOUND → 500 → 前端收到 HTML 报
// "Unexpected token '<'"。这里主动检测:只要 sharp 的 .cjs 有而 .mjs 缺,
// 就彻底重装 sharp(从 registry 拿完整包)。
const SHARP_DIST = "sharp/dist";
async function verifySharpIntegrity() {
  const distDir = path.join(nodeModules, SHARP_DIST);
  if (!existsSync(distDir)) return; // sharp 没装,跳过

  const { readdirSync } = await import("node:fs");
  let files;
  try {
    files = readdirSync(distDir);
  } catch {
    return;
  }
  const cjsBases = files.filter((f) => f.endsWith(".cjs")).map((f) => f.slice(0, -4));
  const mjsBases = files.filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4));
  const missing = cjsBases.filter((base) => !mjsBases.includes(base));

  if (missing.length === 0) return; // ESM 文件齐全,无需修复

  console.log(
    `\n🔧 [portable] 检测到 sharp 包 ESM 文件缺失:${missing.map((m) => m + ".mjs").join(", ")}`,
  );
  console.log(`   正在彻底重装 sharp(从 registry 拿完整包)...`);

  // 读已装版本号,保证重装版本一致
  let version = "0.35.3"; // 兜底默认
  try {
    const pj = JSON.parse(await readFile(path.join(nodeModules, "sharp/package.json"), "utf8"));
    version = pj.version;
  } catch {
    /* 用默认版本 */
  }

  // 先删整个 sharp 目录,强制 npm 重新下载(否则 npm 会跳过)
  try {
    const { rmSync } = await import("node:fs");
    rmSync(path.join(nodeModules, "sharp"), { force: true, recursive: true });
  } catch (error) {
    console.warn(`⚠️  [portable] 删除 sharp 目录失败:${error.message}`);
    return;
  }

  // 重装(设防递归守卫,避免触发 postinstall 死循环)
  const code = await new Promise((resolve) => {
    const child = spawn(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["install", `sharp@${version}`, "--force", "--no-save", "--no-audit", "--no-fund"],
      {
        cwd: projectRoot,
        stdio: "inherit",
        shell: process.platform === "win32",
        env: { ...process.env, PORTABLE_BINS_RESTORING: "1" },
      },
    );
    child.once("error", () => resolve(1));
    child.once("exit", (c) => resolve(c ?? 1));
  });

  if (code === 0) {
    console.log(`✅ [portable] sharp 已重装完成(版本 ${version})`);
  } else {
    console.warn(`⚠️  [portable] sharp 重装失败(退出码 ${code}),可手动执行:`);
    console.warn(`    npm install sharp@${version} --force --no-save`);
  }
}

// 主流程:先做本地 patch(phoenix exports + sharp 完整性),再按需恢复 darwin 包
(async () => {
  // 1. 总是检查 phoenix exports + sharp 完整性(独立于 darwin 状态)
  //    注意:verifySharpIntegrity 重装 sharp 可能清掉 darwin 包,
  //    所以 darwin 缺失检测必须放在它之后。
  await patchPhoenixExports();
  await verifySharpIntegrity();

  // 2. sharp 重装后,重新检测 darwin 包是否缺失
  const missing = getMissing();

  // 3. 如果 darwin 包都在,patch 已处理完,就可以退出了
  if (missing.length === 0) {
    process.exit(0);
  }

  const missingNames = missing.map(([name]) => name).join(", ");
  console.log(
    `\n📦 [portable] 检测到缺失的跨平台原生二进制:${missingNames}`,
  );
  console.log(`   正在自动恢复(保证 Win/Mac 便携性)...`);

  // 构造 npm install 参数:pkg@version pkg@version ... --force --no-save
  const installArgs = missing.map(([name, version]) => `${name}@${version}`);
  installArgs.push("--no-save", "--no-audit", "--no-fund", "--force");

  // 跑 npm(设防递归守卫)
  const child = spawn(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["install", ...installArgs],
    {
      cwd: projectRoot,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, PORTABLE_BINS_RESTORING: "1" },
    },
  );

  child.once("error", (error) => {
    console.warn(
      `⚠️  [portable] 恢复失败(不阻断本次安装):${error.message}`,
    );
    console.warn(
      `    可手动执行:node scripts/restore-portable-bins.mjs`,
    );
    process.exit(0); // 静默失败
  });

  child.once("exit", async (code) => {
    if (code === 0) {
      console.log(`✅ [portable] 跨平台原生二进制已恢复`);
      // darwin 恢复后,npm 可能重写了 phoenix package.json 或损坏了 sharp,再检查一次
      await patchPhoenixExports();
      await verifySharpIntegrity();
      console.log("");
    } else {
      console.warn(
        `⚠️  [portable] 恢复退出码 ${code}(不阻断本次安装)`,
      );
      console.warn(
        `    可手动执行:node scripts/restore-portable-bins.mjs`,
      );
    }
    process.exit(0); // 无论成败都不阻断 npm install
  });
})();
