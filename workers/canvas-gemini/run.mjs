import puppeteer from "puppeteer-core";

const temporaryOn = 'button[aria-label="Turn on temporary chat"],button[aria-label*="开启临时"],button[aria-label*="启用临时"]';
const temporaryOff = 'button[aria-label="Turn off temporary chat"],button[aria-label*="关闭临时"]';
const sendSelector = 'button[aria-label="Send message"],button[aria-label="发送消息"],button[aria-label="Send prompt"]';

async function run(prompt) {
  const browser = await puppeteer.connect({
    protocol: "webDriverBiDi", browserWSEndpoint: "ws://127.0.0.1:19228/session",
  });
  let page;
  try {
    page = await browser.newPage();
    await page.goto("https://gemini.google.com/app", { waitUntil: "domcontentloaded", timeout: 45000 });
    const toggle = await page.waitForSelector(temporaryOn, { timeout: 20000 })
      .catch(() => { throw Error("请在后台虚拟机中检查 Gemini 登录状态和临时对话入口。"); });
    await toggle.evaluate(el => el.click());
    await page.waitForSelector(temporaryOff, { timeout: 10000 });
    const editor = await page.waitForSelector('[contenteditable="true"][role="textbox"]');
    await editor.evaluate((el, text) => {
      el.focus();
      if (!document.execCommand("insertText", false, text)) throw Error("input");
    }, prompt);
    const send = await page.waitForSelector(sendSelector, { timeout: 10000 });
    await send.evaluate(el => el.click());
    const ready = await page.waitForFunction(() => {
      const response = document.querySelector("model-response");
      const text = response?.querySelector(".markdown")?.innerText?.trim();
      if (!text) return false;
      const stop = document.querySelector('button[aria-label*="Stop" i],button[aria-label*="停止"]');
      const actions = response.querySelector('button[aria-label*="Copy" i],button[aria-label*="复制"],message-actions');
      return !stop && actions ? text : false;
    }, { polling: 650, timeout: 540000 }).catch(() => { throw Error("等待 Gemini 完整回复超时，请稍后重试。"); });
    return await ready.jsonValue();
  } finally {
    try { await page?.close(); } finally { await browser.disconnect(); }
  }
}

try {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const part of process.stdin) {
    input += part;
    if (input.length > 120000) throw Error("请求内容过长。");
  }
  const { prompt } = JSON.parse(input);
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 101000) throw Error("无效的提示词。");
  process.stdout.write(JSON.stringify({ text: await run(prompt) }));
} catch (error) {
  const message = error instanceof Error && /^(请在后台虚拟机|等待 Gemini|请求内容过长|无效的提示词)/.test(error.message)
    ? error.message : "无法完成 Gemini 网页任务，请检查虚拟机中的 Firefox 和 Gemini 页面。";
  process.stdout.write(JSON.stringify({ error: message }));
  process.exitCode = 1;
}
