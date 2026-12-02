import { chromium } from "playwright";

// Use the local debuggingPort returned by the authorized ZINIAO shop launcher.
export async function openShopTab(port) {
  if (!/^[1-9]\d{0,4}$/.test(port ?? "") || Number(port)>65535) {
    throw new Error("请配置紫鸟为当前店铺返回的本机端口");
  }
  const connection = await chromium.connectOverCDP("http://127.0.0.1:"+port, {timeout:15000, isLocal:true});
  try {
    const contexts = connection.contexts();
    if (contexts.length !== 1) throw new Error("无法唯一识别当前店铺环境");
    const page = await contexts[0].newPage();
    return {page, async close() {
      try { await page.close(); }
      finally { await connection.close(); }
    }};
  } catch (error) {
    await connection.close();
    throw error;
  }
}
