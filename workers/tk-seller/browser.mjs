// All page-specific selectors, labels and URLs originate in the deployment's inspected map.
export class Attention extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}
const required = ["account","shop","prompt","submit","receipt","taskRows",
  "state","outputs","exportButton","challenge","formReady","historyReady","resultsComplete"];
export function validateMap(map) {
  for (const name of ["createUrl","historyUrl"]) {
    const url = new URL(map[name]);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("页面地址须为 HTTPS");
  }
  if (new URL(map.createUrl).origin !== new URL(map.historyUrl).origin) throw new Error("首版要求创作页与记录页同源");
  const form = map.productMode ?? "catalog";
  if (!["catalog","reference-media"].includes(form)) throw new Error("未知的商品输入方式");
  const formFields = form === "catalog" ? ["productInput","selectedProduct","rowProduct"]
    : ["videoTab","referenceVideoForm","files","uploadedAsset"];
  for (const value of [map.accountKey,map.accountText,map.shopText,map.receiptAttribute,map.taskAttribute,map.outputAttribute,
    ...[...required,...formFields].map(key => map.selectors?.[key])]) {
    if (typeof value !== "string" || !value.trim()) throw new Error("页面映射不完整");
  }
  const states = [map.states?.ready,map.states?.failed,map.states?.pending];
  if (states.some(set => !Array.isArray(set) || !set.length || set.some(x=>typeof x!=="string" || !x.trim())) ||
      new Set(states.flat()).size !== states.flat().length) throw new Error("需要互不重叠的真实状态文字");
  return map;
}
export class SellerPage {
  constructor(page,map) { this.page=page; this.map=validateMap(map); }
  at(key, root=this.page) { return root.locator(this.map.selectors[key]); }
  async identity() {
    const {page,map}=this;
    if (new URL(page.url()).origin !== new URL(map.createUrl).origin || await this.at("challenge").first().isVisible())
      throw new Attention("session");
    for (const [key,text] of [["account",map.accountText],["shop",map.shopText]]) {
      if (await this.at(key).count()!==1 || (await this.at(key).innerText()).trim()!==text) throw new Attention("session");
    }
  }
  async enter(url,ready) {
    await this.page.goto(url,{waitUntil:"domcontentloaded",timeout:45000});
    try { await this.at(ready).waitFor({timeout:15000}); }
    catch { await this.identity(); throw new Attention("page"); }
    await this.identity();
  }
  async selectedModel() {
    const label = this.at("selectedModel");
    if (await label.count() !== 1 || !await label.isVisible()) throw new Attention("page");
    return (await label.innerText()).trim();
  }
  async chooseModel(name) {
    if (!this.map.selectors.modelMenu || !this.map.selectors.modelOptions || !this.map.selectors.selectedModel)
      throw new Attention("page");
    if (await this.selectedModel() === name) return;
    await this.at("modelMenu").click();
    const option = this.at("modelOptions").getByText(name, {exact:true});
    await option.first().waitFor({timeout:5000}).catch(() => { throw new Attention("page"); });
    if (await option.count() !== 1 || !await option.isEnabled()) throw new Attention("page");
    await option.click({timeout:5000});
    if (await this.selectedModel() !== name) throw new Attention("page");
  }
  async videoPreferences(prefs) {
    if (!prefs) return;
    const selectors = this.map.selectors;
    for (const key of ["preferencesButton","countOptions","selectedCount","durationInput","resolutionValue","ratioValue","audioOn"]) {
      if (!selectors[key]) throw new Attention("page");
    }
    const button = this.at("preferencesButton");
    if (!await this.at("durationInput").isVisible()) await button.click();
    const count = this.at("selectedCount");
    if ((await count.innerText()).trim() !== String(prefs.count)) {
      const option = this.at("countOptions").filter({hasText:new RegExp("^\\s*" + prefs.count + "\\s*$")});
      if (await option.count() !== 1 || !await option.isEnabled()) throw new Attention("page");
      await option.click();
    }
    const seconds = this.at("durationInput");
    if (Number(await seconds.inputValue()) !== prefs.duration) {
      await seconds.fill(String(prefs.duration));
      await seconds.blur();
    }
    if ((await count.innerText()).trim() !== String(prefs.count) || Number(await seconds.inputValue()) !== prefs.duration ||
        (await this.at("resolutionValue").innerText()).trim().toLowerCase() !== prefs.resolution ||
        (await this.at("ratioValue").innerText()).trim() !== prefs.ratio || !await this.at("audioOn").isVisible())
      throw new Attention("page");
    await button.click();
    if (await seconds.isVisible()) throw new Attention("page");
  }
  async prepare(job,files) {
    await this.enter(this.map.createUrl,"formReady");
    const referenceMode = this.map.productMode === "reference-media";
    if (referenceMode) {
      if (!files.length) throw new Attention("page");
      await this.at("videoTab").click();
      await this.at("referenceVideoForm").waitFor({timeout:15000});
      await this.identity();
      if (await this.at("uploadedAsset").count()) throw new Attention("page");
    } else {
      if (!job.product?.trim()) throw new Attention("page");
      await this.at("productInput").fill(job.product);
    }
    if (!referenceMode && this.map.selectors.productOption) {
      await this.at("productOption").filter({hasText:new RegExp("^"+job.product.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"$")}).click();
    }
    if (job.model_name) await this.chooseModel(job.model_name);
    if (files.length) {
      if (!this.map.selectors.files || !this.map.selectors.uploadedAsset) throw new Attention("page");
      await this.at("files").setInputFiles(files);
      await this.at("uploadedAsset").nth(files.length-1).waitFor();
      if (await this.at("uploadedAsset").count()!==files.length) throw new Attention("page");
    }
    await this.videoPreferences(job.video_preferences);
    await this.at("prompt").fill(job.prompt);
    if (this.map.selectors.referenceInput) await this.at("referenceInput").fill(job.id);
    if (!referenceMode && (await this.at("selectedProduct").innerText()).trim()!==job.product) throw new Attention("page");
    await this.identity();
    if (!(await this.at("submit").isEnabled())) throw new Attention("page");
  }
  async submit(job) {
    await this.identity();
    if (this.map.productMode === "reference-media" && !await this.at("referenceVideoForm").isVisible())
      throw new Attention("page");
    if (job?.model_name && await this.selectedModel() !== job.model_name) throw new Attention("page");
    if (await this.at("receipt").isVisible()) throw new Attention("uncertain");
    await this.at("submit").click({timeout:5000});
    await this.at("receipt").waitFor({timeout:20000});
    const id = (await this.at("receipt").getAttribute(this.map.receiptAttribute))?.trim();
    if (!id) throw new Attention("uncertain");
    return id;
  }
  async row(job) {
    await this.enter(this.map.historyUrl,"historyReady");
    const rows = await this.at("taskRows").all();
    const matches=[];
    for (const row of rows) {
      const matchesId = job.platform_id
        ? await row.getAttribute(this.map.taskAttribute)===job.platform_id
        : this.map.selectors.referenceInput && this.map.referenceAttribute && await row.getAttribute(this.map.referenceAttribute)===job.id;
      if (!matchesId) continue;
      if (job.product && this.map.selectors.rowProduct && (await this.at("rowProduct",row).innerText()).trim()!==job.product) continue;
      matches.push(row);
    }
    if (matches.length!==1) throw new Attention("uncertain");
    return matches[0];
  }
  async reconcile(job) {
    const row = await this.row(job);
    const value = (await row.getAttribute(this.map.taskAttribute))?.trim();
    if (!value) throw new Attention("uncertain");
    return value;
  }
  async inspect(job) {
    const row = await this.row(job);
    const label = (await this.at("state",row).innerText()).trim();
    if (this.map.states.failed.includes(label)) return {failed:true};
    if (this.map.states.pending.includes(label)) return {pending:true};
    if (!this.map.states.ready.includes(label) || !await this.at("resultsComplete",row).isVisible()) throw new Attention("page");
    const ids = [];
    for (const item of await this.at("outputs",row).all()) ids.push(await item.getAttribute(this.map.outputAttribute));
    if (!ids.length || ids.some(id=>!id) || new Set(ids).size!==ids.length) throw new Attention("uncertain");
    return {ids};
  }
  async download(job,id,path) {
    const row = await this.row(job);
    const matches=[];
    for (const item of await this.at("outputs",row).all()) {
      if (await item.getAttribute(this.map.outputAttribute)===id) matches.push(item);
    }
    if (matches.length!==1) throw new Attention("uncertain");
    const [download] = await Promise.all([this.page.waitForEvent("download",{timeout:90000}),this.at("exportButton",matches[0]).click()]);
    await download.saveAs(path);
    if (await download.failure()) throw new Attention("download");
  }
}
