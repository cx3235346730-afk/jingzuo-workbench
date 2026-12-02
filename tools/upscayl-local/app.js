const $ = (id) => document.getElementById(id);
const base = location.pathname.startsWith("/upscale") ? "/upscale" : "";
const api = (endpoint) => base + endpoint;
let file = null;
let previewUrl = null;
let scale = 4;
let width = 0;
let height = 0;
let running = false;
let ready = false;
let currentId = null;
let pollVersion = 0;
const controls = ["choose", "sample", "model", "file"];
function showError(message) { $("error").textContent = message; $("error").hidden = !message; }
function setRunning(value) {
  running = value;
  for (const id of controls) $(id).disabled = value;
  for (const button of document.querySelectorAll("[data-scale]")) button.disabled = value;
  $("start").disabled = value || !file || !ready;
  $("start").textContent = value ? "正在放大…" : "开始放大";
  $("progress-area").hidden = !value;
}
function updateDimensions() {
  $("dimensions").textContent = width && height ? width + " × " + height + " → " + width * scale + " × " + height * scale : "保持原始比例，输出 PNG 格式。";
}
async function selectFile(next) {
  if (running || !next) return;
  showError("");
  if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) return showError("请选择 JPG、PNG 或 WebP 图片。");
  if (next.size > 20 * 1024 * 1024) return showError("图片不能超过 20 MB，请选择较小图片。");
  let bitmap;
  try { bitmap = await createImageBitmap(next); } catch { return showError("图片无法读取，请重新选择。"); }
  if (bitmap.width * bitmap.height > 6000000) { bitmap.close(); return showError("图片不能超过 600 万像素，请缩小后重试。"); }
  width = bitmap.width;
  height = bitmap.height;
  bitmap.close();
  file = next;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(next);
  $("before").src = previewUrl;
  $("before").hidden = false;
  $("before-empty").hidden = true;
  $("upload-label").textContent = next.name;
  $("file-info").textContent = (next.size / 1048576).toFixed(2) + " MB · 点击更换图片";
  $("before-size").textContent = width + " × " + height;
  $("after").hidden = true;
  $("after").removeAttribute("src");
  $("after-empty").hidden = false;
  $("after-size").textContent = "处理完成后显示";
  $("download").hidden = true;
  $("result").classList.remove("done");
  $("result").textContent = "放大后可并排检查细节，并下载完整尺寸的图片。";
  $("zoom").disabled = false;
  updateDimensions();
  setRunning(false);
}
async function jsonRequest(endpoint, options) {
  const response = await fetch(api(endpoint), options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败，请重试。");
  return data;
}
async function poll(id) {
  const version = ++pollVersion;
  while (version === pollVersion) {
    const job = await jsonRequest("/api/jobs/" + id);
    currentId = id;
    if (job.status === "queued" || job.status === "processing") {
      setRunning(true);
      $("status-text").textContent = job.status === "queued" ? "排队中 · 前面 " + Math.max(0, job.queuePosition - 1) + " 个任务" : "正在使用 GPU 放大";
      $("percent").textContent = Math.floor(job.progress) + "%";
      $("progress").value = job.progress;
    } else {
      setRunning(false);
      try { localStorage.removeItem("upscayl-current-job"); } catch {}
      if (job.status === "succeeded") {
        const output = api(job.outputUrl);
        $("after").src = output;
        $("after").hidden = false;
        $("after-empty").hidden = true;
        $("after-size").textContent = job.outputWidth + " × " + job.outputHeight;
        $("download").href = output + "?download=1";
        $("download").hidden = false;
        $("result").textContent = "已完成 · " + job.scale + " 倍放大 · " + (job.durationMs / 1000).toFixed(2) + " 秒 · PNG " + (job.outputBytes / 1048576).toFixed(2) + " MB";
        $("result").classList.add("done");
      } else if (job.status === "failed") showError(job.error || "处理失败，请重试。");
      else $("result").textContent = "已取消，可以重新选择设置后开始。";
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
$("choose").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", (event) => selectFile(event.target.files[0]));
$("choose").addEventListener("dragover", (event) => { event.preventDefault(); if (!running) $("choose").classList.add("dragging"); });
$("choose").addEventListener("dragleave", () => $("choose").classList.remove("dragging"));
$("choose").addEventListener("drop", (event) => { event.preventDefault(); $("choose").classList.remove("dragging"); void selectFile(event.dataTransfer.files[0]); });
$("sample").addEventListener("click", async () => {
  showError("");
  $("sample").disabled = true;
  try {
    const response = await fetch(api("/api/sample"));
    if (!response.ok) throw new Error("示例图片暂时不可用，请上传自己的图片。");
    await selectFile(new File([await response.blob()], "示例产品图.png", { type: "image/png" }));
  } catch (error) { showError(error.message); }
  finally { $("sample").disabled = running; }
});
for (const button of document.querySelectorAll("[data-scale]")) {
  button.addEventListener("click", () => {
    scale = Number(button.dataset.scale);
    for (const item of document.querySelectorAll("[data-scale]")) item.setAttribute("aria-pressed", String(item === button));
    updateDimensions();
  });
}
$("start").addEventListener("click", async () => {
  if (!file || running || !ready) return;
  if (width * height * scale * scale > 64000000) return showError("输出尺寸过大，请改用 2 倍放大或选择较小图片。");
  showError("");
  setRunning(true);
  $("after").hidden = true;
  $("after-empty").hidden = false;
  $("download").hidden = true;
  $("result").classList.remove("done");
  $("result").textContent = "图片已发送至本机放大引擎。";
  try {
    const job = await jsonRequest("/api/jobs?scale=" + scale + "&model=" + $("model").value, { method: "POST", headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) }, body: file });
    currentId = job.id;
    try { localStorage.setItem("upscayl-current-job", job.id); } catch {}
    await poll(job.id);
  } catch (error) { showError(error.message); setRunning(false); }
});
$("cancel").addEventListener("click", async () => {
  if (!currentId) return;
  try { await jsonRequest("/api/jobs/" + currentId, { method: "DELETE" }); }
  catch (error) { showError(error.message); }
});
$("zoom").addEventListener("click", () => {
  const zoom = $("zoom").getAttribute("aria-pressed") !== "true";
  $("zoom").setAttribute("aria-pressed", String(zoom));
  $("zoom").textContent = zoom ? "适应窗口" : "查看 100% 细节";
  $("before-stage").classList.toggle("zoom", zoom);
  $("after-stage").classList.toggle("zoom", zoom);
});
async function initialize() {
  try {
    const health = await jsonRequest("/api/health");
    ready = health.ready;
    $("connection").textContent = health.ready ? "本机引擎已连接" : "本机引擎未就绪";
    $("connection").classList.toggle("ready", health.ready);
    $("gpu").textContent = health.gpu.split(",")[0];
    $("engine-version").textContent = "Upscayl " + health.version + " · Vulkan";
    setRunning(false);
    let previous = null;
    try { previous = localStorage.getItem("upscayl-current-job"); } catch {}
    if (previous) {
      const job = await jsonRequest("/api/jobs/" + previous);
      $("before").src = api(job.inputUrl);
      $("before").hidden = false;
      $("before-empty").hidden = true;
      $("before-size").textContent = job.width + " × " + job.height;
      $("zoom").disabled = false;
      await poll(previous);
    }
  } catch (error) {
    $("connection").textContent = "本机引擎连接失败";
    showError(error.message + " 请先运行本地启动脚本。");
  }
}
void initialize();
