import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { openShopTab } from "./ziniao.mjs";
import { mkdir, readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { SellerPage, validateMap } from "./browser.mjs";
import { execute, siteApi } from "./runner.mjs";

async function main() {
  if (process.argv.includes("--login")) {
    await promisify(execFile)("gio", ["launch", "/usr/share/applications/ziniaobrowser.desktop"]);
    console.log("请在虚拟机紫鸟客户端登录并打开目标店铺的 Symphony。");
    return;
  }
  const dir=process.env.TK_VM_DATA;
  if (!dir || !isAbsolute(dir)) throw new Error("请设置独立的 TK_VM_DATA 绝对路径");
  await mkdir(dir,{recursive:true,mode:0o700});
  const map=validateMap(JSON.parse(await readFile(process.env.TK_PAGE_MAP,"utf8")));
  if (map.accountKey!==process.env.TK_SELLER_ACCOUNT) throw new Error("执行账号与映射不一致");
  const tab=await openShopTab(process.env.TK_ZINIAO_DEBUG_PORT);
  try {
    const browser=new SellerPage(tab.page,map);
    if (process.argv.includes("--check")) {
      await browser.enter(map.createUrl,"formReady"); await browser.enter(map.historyUrl,"historyReady");
      console.log("账号、店铺、创建页及结果页标记核对通过"); return;
    }
    const api=siteApi(process.env.TK_SITE_ORIGIN,process.env.TK_WORKER_TOKEN ?? "");
    while (!tab.page.isClosed()) {
      try {
        const {job}=await api.command({op:"claim"});
        if (job) await execute(job,browser,api,join(dir,"jobs"));
        else await sleep(5000);
      } catch { console.error("领取或执行暂不可用，将在 10 秒后核对队列"); await sleep(10000); }
    }
  } finally { await tab.close(); }
}
main().catch(()=>{console.error("执行机启动失败，请核对虚拟机紫鸟客户端、店铺 WebDriver 端口、执行账号和已核实的页面映射。");process.exitCode=1;});
