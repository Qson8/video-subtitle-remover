const API_BASE = (() => {
  const configured = (window.WATERMARK_API_BASE || "").replace(/\/$/, "");
  if (configured) return configured;
  const port = window.LOCAL_API_PORT || "8787";
  if (window.location.protocol === "file:") {
    return `http://127.0.0.1:${port}`;
  }
  if (window.location.hostname) {
    return `http://${window.location.hostname}:${port}`;
  }
  return "";
})();
const TURNSTILE_SITE_KEY = window.TURNSTILE_SITE_KEY || "";
const IS_OFFLINE_CLIENT = !!window.IS_OFFLINE_CLIENT;
const POLL_MAX = window.POLL_MAX_ATTEMPTS || 120;
const MAX_BYTES = 15 * 1024 * 1024;
const RESTRICTED_FETCH_HOSTS = new Set(["0.0.0.0", "::", "[::]"]);

const $ = (id) => document.getElementById(id);

/** 将 API 返回的下载地址转为浏览器可 fetch 的 URL（Chrome 禁止访问 0.0.0.0） */
function resolveDownloadUrl(url) {
  if (!url) return url;
  if (url.startsWith("/")) {
    return API_BASE ? `${API_BASE}${url}` : url;
  }
  try {
    const parsed = new URL(url);
    if (RESTRICTED_FETCH_HOSTS.has(parsed.hostname) && API_BASE) {
      const base = new URL(API_BASE);
      return `${base.origin}${parsed.pathname}${parsed.search}`;
    }
    return url;
  } catch {
    return url;
  }
}

const fileInput = $("fileInput");
const pickBtn = $("pickBtn");
const runBtn = $("runBtn");
const runBtnMobile = $("runBtnMobile");
const resetAreaBtn = $("resetAreaBtn");
const changeImageBtn = $("changeImageBtn");
const newTaskBtn = $("newTaskBtn");
const modeSelect = $("modeSelect");
const canvas = $("previewCanvas");
const canvasWrap = $("canvasWrap");
const canvasHint = $("canvasHint");
const uploadZone = $("uploadZone");
const uploadPlaceholder = $("uploadPlaceholder");
const workCard = $("workCard");
const cardTop = $("cardTop");
const fileMeta = $("fileMeta");
const quickInline = $("quickInline");
const statusBox = $("statusBox");
const downloadBtn = $("downloadBtn");
const retryAltBtn = $("retryAltBtn");
const quotaBadge = $("quotaBadge");
const areaHint = $("areaHint");
const selectionSizeEl = $("selectionSize");
const apiBanner = $("apiBanner");
const containerEl = document.querySelector(".container");
const progressPanel = $("progressPanel");
const progressFill = $("progressFill");
const progressLabel = $("progressLabel");
const progressSteps = $("progressSteps");
const processingOverlay = $("processingOverlay");
const turnstileWrap = $("turnstileWrap");
const langToggleBtn = $("langToggleBtn");
const langDropdown = $("langDropdown");
const mobileCta = $("mobileCta");
const stepsEl = $("steps");

const quickTagBtns = document.querySelectorAll(".quick-tag-btn");
const modeSegmentBtns = document.querySelectorAll(".mode-segment-btn");

const ctx = canvas.getContext("2d");
let image = null;
let imageFile = null;
let displayUrl = null;
let drag = null;
let selection = null;
let activeAreasStr = "0.88,0.99,0.15,0.85";
let turnstileWidgetId = null;
let apiOnline = false;
let isProcessing = false;
let dailyLimit = null;
let remainingQuota = null;
let lastDownloadUrl = "";
let lastDownloadName = "result_no_wm.png";
let resultBlobUrl = null;
let hasProcessedOnce = false;
let zoom = 1;
let panX = 0;
let panY = 0;
let panStartCX = 0;
let panStartCY = 0;
let panStartX = 0;
let panStartY = 0;
let interaction = null;
let resizeEdge = null;
let moveOffsetX = 0;
let moveOffsetY = 0;
const HANDLE_SIZE = 8;
const HANDLE_HIT = 10;
const edgeCursorMap = {
  tl: 'nwse-resize', t: 'ns-resize', tr: 'nesw-resize',
  r: 'ew-resize', br: 'nwse-resize', b: 'ns-resize',
  bl: 'nesw-resize', l: 'ew-resize',
};

function areaLabels() {
  return window.AREA_LABELS_I18N[getLang()] || window.AREA_LABELS_I18N.en;
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function parseAreasString(areasStr) {
  const parts = areasStr.split(",").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return null;
  const [ymin, ymax, xmin, xmax] = parts;
  return { ymin, ymax, xmin, xmax };
}

function rectFromAreasStr(areasStr) {
  const r = parseAreasString(areasStr);
  return r ? { ...r } : null;
}

let lastStatusKey = "";
let lastStatusType = "";

function setStatus(text, type = "info") {
  statusBox.textContent = text;
  statusBox.className = `status show ${type}`;
}

function setStatusKey(key, type = "info") {
  lastStatusKey = key;
  lastStatusType = type;
  statusBox.textContent = t(key);
  statusBox.className = `status show ${type}`;
}

function clearStatus() {
  lastStatusKey = "";
  lastStatusType = "";
  statusBox.className = "status";
  statusBox.textContent = "";
}

function updateSteps(step) {
  stepsEl.querySelectorAll(".step").forEach((el) => {
    const n = Number(el.dataset.step);
    el.classList.toggle("active", n === step);
    el.classList.toggle("done", n < step);
  });
}

function updateProgressSteps(phase) {
  const phases = ["upload", "submit", "wait", "done"];
  const idx = phases.indexOf(phase);
  progressSteps.querySelectorAll(".progress-step").forEach((el, i) => {
    el.classList.toggle("active", i === idx);
    el.classList.toggle("done", i < idx);
  });
}

function setProgress(percent, label, phase = "wait") {
  progressPanel.hidden = false;
  progressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  progressLabel.textContent = label;
  if (phase) updateProgressSteps(phase);
}

function hideProgress() {
  progressPanel.hidden = true;
  progressFill.style.width = "0%";
}

function setRunEnabled() {
  const quotaOk = remainingQuota == null || remainingQuota > 0 || dailyLimit >= 9999;
  const ok = imageFile && apiOnline && !isProcessing && quotaOk;
  runBtn.disabled = !ok;
  runBtnMobile.disabled = !ok;
}

function updateQuotaBadge(remaining, limit) {
  if (limit == null && remaining == null) {
    quotaBadge.hidden = true;
    return;
  }
  dailyLimit = limit ?? dailyLimit;
  remainingQuota = remaining ?? remainingQuota;
  quotaBadge.hidden = false;

  if (dailyLimit >= 9999) {
    const label = IS_OFFLINE_CLIENT ? t("quotaOfflineClient") : t("quotaUnlimited");
    quotaBadge.textContent = label;
    quotaBadge.className = "quota-badge unlimited";
    quotaBadge.title = label;
    return;
  }

  if (remainingQuota <= 0) {
    quotaBadge.textContent = t("quotaExhausted");
    quotaBadge.className = "quota-badge exhausted";
  } else {
    quotaBadge.textContent = t("quotaRemaining", { n: remainingQuota });
    quotaBadge.className = "quota-badge";
  }
  quotaBadge.title = t("quotaRemaining", { n: Math.max(0, remainingQuota) });
}

function revokeResultBlob() {
  if (resultBlobUrl) {
    URL.revokeObjectURL(resultBlobUrl);
    resultBlobUrl = null;
  }
}

function getMaxCanvasHeight() {
  if (containerEl.classList.contains("workspace-active")) {
    return Math.min(window.innerHeight - 200, 820);
  }
  return Math.min(window.innerHeight * 0.72, 780);
}

function getCanvasDimensions() {
  if (!image) return { cw: 0, ch: 0, fitScale: 1 };
  const pad = 48;
  const maxW = Math.max(1, (canvasWrap.clientWidth || 800) - pad);
  const maxH = getMaxCanvasHeight();
  const fitScale = Math.min(1, maxW / image.width, maxH / image.height);
  return { cw: Math.round(maxW), ch: Math.round(maxH), fitScale };
}

function updateFileMeta() {
  if (!imageFile || !image) return;
  const { cw, ch } = getCanvasDimensions();
  const name = imageFile.name || "image";
  fileMeta.textContent = `${name} · ${image.width}×${image.height} · ${t("previewSize", { w: cw, h: ch })} · ${formatBytes(imageFile.size)}`;
}

async function fetchResultBlob(url) {
  const resolved = resolveDownloadUrl(url);
  if (!resolved) throw new Error(t("errNoDownload"));
  try {
    const res = await fetch(resolved, { mode: "cors" });
    if (!res.ok) throw new Error(`${res.status}`);
    return res.blob();
  } catch (e) {
    throw new Error(t("errFetchResult", { detail: e.message || "network" }));
  }
}

async function applyProcessedImage(downloadUrl, filename) {
  const blob = await fetchResultBlob(downloadUrl);
  revokeResultBlob();

  const file = new File([blob], filename, { type: blob.type || "image/png" });
  resultBlobUrl = URL.createObjectURL(blob);
  lastDownloadUrl = resultBlobUrl;
  lastDownloadName = filename;

  if (displayUrl && displayUrl !== resultBlobUrl) URL.revokeObjectURL(displayUrl);
  displayUrl = resultBlobUrl;
  imageFile = file;
  hasProcessedOnce = true;

  await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      image = img;
      resolve();
    };
    img.onerror = () => reject(new Error(t("errFailed")));
    img.src = displayUrl;
  });

  newTaskBtn.hidden = false;
  downloadBtn.hidden = false;
  retryAltBtn.hidden = false;
  canvasHint.textContent = t("canvasHintReprocess");
  updateFileMeta();
  selection = null;
  draw();
  setRunEnabled();
  updateSteps(2);
}

async function triggerDownload() {
  const href = resultBlobUrl || lastDownloadUrl;
  if (!href) {
    setStatusKey("errDownload", "error");
    return;
  }
  const a = document.createElement("a");
  a.href = href;
  a.download = lastDownloadName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function setLoading(loading) {
  isProcessing = loading;
  workCard.classList.toggle("is-processing", loading);
  processingOverlay.hidden = !loading;
  processingOverlay.setAttribute("aria-hidden", loading ? "false" : "true");
  runBtn.classList.toggle("loading", loading);
  runBtn.querySelector(".btn-spinner").hidden = !loading;
  setRunEnabled();
}

function updateSelectionSize() {
  if (!selection || !image) {
    selectionSizeEl.hidden = true;
    return;
  }
  const { xmin, xmax, ymin, ymax } = selection;
  const pct = Math.round((xmax - xmin) * (ymax - ymin) * 100);
  selectionSizeEl.textContent = t("selectionSize", { pct });
  selectionSizeEl.hidden = false;
}

function updateAreaHint(areasStr) {
  const labels = areaLabels();
  const label = labels[areasStr];
  areaHint.textContent = label ? t("areaCurrent", { label }) : t("areaCustom");
  quickTagBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.areas === areasStr);
  });
}

function areasToString(rect) {
  if (!rect) return "";
  const f = (n) => Math.max(0, Math.min(1, n)).toFixed(4);
  return `${f(rect.ymin)},${f(rect.ymax)},${f(rect.xmin)},${f(rect.xmax)}`;
}

function normalizeRect(x0, y0, x1, y1, w, h) {
  const xmin = Math.min(x0, x1) / w;
  const xmax = Math.max(x0, x1) / w;
  const ymin = Math.min(y0, y1) / h;
  const ymax = Math.max(y0, y1) / h;
  if (xmax - xmin < 0.01 || ymax - ymin < 0.01) return null;
  return { xmin, xmax, ymin, ymax };
}

function getHitEdge(cx, cy) {
  if (!image || !selection) return null;
  const { cw, ch, fitScale } = getCanvasDimensions();
  const scale = fitScale * zoom;
  const imgW = image.width * scale;
  const imgH = image.height * scale;
  const drawX = (cw - imgW) / 2 + panX;
  const drawY = (ch - imgH) / 2 + panY;
  const { xmin, xmax, ymin, ymax } = selection;
  const x = drawX + xmin * imgW, y = drawY + ymin * imgH;
  const w = (xmax - xmin) * imgW, h = (ymax - ymin) * imgH;
  const half = HANDLE_HIT;
  const checks = [
    { edge: 'tl', hx: x, hy: y },
    { edge: 't', hx: x + w / 2, hy: y },
    { edge: 'tr', hx: x + w, hy: y },
    { edge: 'r', hx: x + w, hy: y + h / 2 },
    { edge: 'br', hx: x + w, hy: y + h },
    { edge: 'b', hx: x + w / 2, hy: y + h },
    { edge: 'bl', hx: x, hy: y + h },
    { edge: 'l', hx: x, hy: y + h / 2 },
  ];
  for (const c of checks) {
    if (Math.abs(cx - c.hx) < half && Math.abs(cy - c.hy) < half) return c.edge;
  }
  return null;
}

function isInsideSelection(cx, cy) {
  if (!image || !selection) return false;
  const { cw, ch, fitScale } = getCanvasDimensions();
  const scale = fitScale * zoom;
  const imgW = image.width * scale;
  const imgH = image.height * scale;
  const drawX = (cw - imgW) / 2 + panX;
  const drawY = (ch - imgH) / 2 + panY;
  const { xmin, xmax, ymin, ymax } = selection;
  const x = drawX + xmin * imgW, y = drawY + ymin * imgH;
  const w = (xmax - xmin) * imgW, h = (ymax - ymin) * imgH;
  return cx >= x && cx <= x + w && cy >= y && cy <= y + h;
}

function toImageSpace(cx, cy) {
  const { cw, ch, fitScale } = getCanvasDimensions();
  const scale = fitScale * zoom;
  const imgW = image.width * scale;
  const imgH = image.height * scale;
  const drawX = (cw - imgW) / 2 + panX;
  const drawY = (ch - imgH) / 2 + panY;
  return { x: (cx - drawX) / scale, y: (cy - drawY) / scale };
}

function resizeSelection(edge, px, py) {
  const imgPt = toImageSpace(px, py);
  let { xmin, xmax, ymin, ymax } = selection;
  let nx = Math.max(0, Math.min(1, imgPt.x / image.width));
  let ny = Math.max(0, Math.min(1, imgPt.y / image.height));
  const MIN = 0.01;
  switch (edge) {
    case 'l': xmin = Math.min(nx, xmax - MIN); break;
    case 'r': xmax = Math.max(nx, xmin + MIN); break;
    case 't': ymin = Math.min(ny, ymax - MIN); break;
    case 'b': ymax = Math.max(ny, ymin + MIN); break;
    case 'tl': xmin = Math.min(nx, xmax - MIN); ymin = Math.min(ny, ymax - MIN); break;
    case 'tr': xmax = Math.max(nx, xmin + MIN); ymin = Math.min(ny, ymax - MIN); break;
    case 'bl': xmin = Math.min(nx, xmax - MIN); ymax = Math.max(ny, ymin + MIN); break;
    case 'br': xmax = Math.max(nx, xmin + MIN); ymax = Math.max(ny, ymin + MIN); break;
  }
  xmin = Math.max(0, xmin); ymin = Math.max(0, ymin);
  xmax = Math.min(1, xmax); ymax = Math.min(1, ymax);
  setSelection({ xmin, xmax, ymin, ymax }, true);
}

function moveSelection(dx, dy) {
  let { xmin, xmax, ymin, ymax } = selection;
  const w = xmax - xmin, h = ymax - ymin;
  xmin = Math.max(0, Math.min(1 - w, xmin + dx));
  ymin = Math.max(0, Math.min(1 - h, ymin + dy));
  xmax = xmin + w; ymax = ymin + h;
  setSelection({ xmin, xmax, ymin, ymax }, true);
}

function updateCursor(cx, cy) {
  if (!selection) { canvas.style.cursor = 'crosshair'; return; }
  const edge = getHitEdge(cx, cy);
  if (edge) { canvas.style.cursor = edgeCursorMap[edge]; return; }
  canvas.style.cursor = isInsideSelection(cx, cy) ? 'move' : 'crosshair';
}

function setZoom(v) {
  zoom = Math.max(0.1, Math.min(10, v));
  draw();
}

function draw() {
  if (!image) return;
  const { cw, ch, fitScale } = getCanvasDimensions();
  const scale = fitScale * zoom;
  canvas.width = cw;
  canvas.height = ch;

  const imgW = image.width * scale;
  const imgH = image.height * scale;
  const limitX = Math.max(0, (imgW - cw) / 2);
  const limitY = Math.max(0, (imgH - ch) / 2);
  panX = Math.max(-limitX, Math.min(limitX, panX));
  panY = Math.max(-limitY, Math.min(limitY, panY));
  const drawX = Math.round((cw - imgW) / 2 + panX);
  const drawY = Math.round((ch - imgH) / 2 + panY);

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(image, drawX, drawY, imgW, imgH);

  if (selection) {
    const { xmin, xmax, ymin, ymax } = selection;
    const sx = drawX + xmin * imgW;
    const sy = drawY + ymin * imgH;
    const sw = (xmax - xmin) * imgW;
    const sh = (ymax - ymin) * imgH;

    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.fillRect(0, 0, cw, ch);

    const srcSx = xmin * image.width;
    const srcSy = ymin * image.height;
    const srcSw = (xmax - xmin) * image.width;
    const srcSh = (ymax - ymin) * image.height;
    ctx.drawImage(image, srcSx, srcSy, srcSw, srcSh, sx, sy, sw, sh);

    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
    ctx.fillRect(sx, sy, sw, sh);

    const hs = HANDLE_SIZE;
    const handles = [
      [sx, sy], [sx + sw / 2, sy], [sx + sw, sy],
      [sx + sw, sy + sh / 2], [sx + sw, sy + sh],
      [sx + sw / 2, sy + sh], [sx, sy + sh], [sx, sy + sh / 2],
    ];
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 1.5;
    for (const [hx, hy] of handles) {
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }
  }
  updateSelectionSize();
  updateFileMeta();
}

function applyPresetAreas(areasStr) {
  activeAreasStr = areasStr;
  if (image) {
    selection = rectFromAreasStr(areasStr);
    draw();
  }
  updateAreaHint(areasStr);
}

function setSelection(rect, fromUser = false) {
  selection = rect || rectFromAreasStr(activeAreasStr);
  if (fromUser && selection) {
    activeAreasStr = areasToString(selection);
    updateAreaHint(activeAreasStr);
  }
  resetAreaBtn.disabled = !image;
  draw();
  updateSteps(2);
}

function showImageUI() {
  uploadZone.classList.add("has-image");
  uploadZone.classList.remove("empty");
  workCard.classList.add("has-image");
  containerEl.classList.add("workspace-active");
  uploadPlaceholder.hidden = true;
  canvas.hidden = false;
  canvasHint.hidden = false;
  cardTop.hidden = false;
  quickInline.hidden = false;
  mobileCta.hidden = false;
  newTaskBtn.hidden = true;
  zoom = 1;
  panX = 0;
  panY = 0;
  canvasHint.textContent = t("canvasHint");
  updateSteps(2);
}

function resetWorkspace() {
  image = null;
  imageFile = null;
  selection = null;
  if (displayUrl) URL.revokeObjectURL(displayUrl);
  displayUrl = null;
  fileInput.value = "";

  uploadZone.classList.remove("has-image");
  uploadZone.classList.add("empty");
  workCard.classList.remove("has-image");
  containerEl.classList.remove("workspace-active");
  uploadPlaceholder.hidden = false;
  canvas.hidden = true;
  canvasHint.hidden = true;
  cardTop.hidden = true;
  quickInline.hidden = true;
  mobileCta.hidden = true;
  newTaskBtn.hidden = true;
  downloadBtn.hidden = true;
  retryAltBtn.hidden = true;
  zoom = 1;
  panX = 0;
  panY = 0;
  hasProcessedOnce = false;
  revokeResultBlob();
  lastDownloadUrl = "";
  pickBtn.textContent = t("pickImage");
  resetAreaBtn.disabled = true;
  updateSteps(1);
  areaHint.textContent = t("areaDefault");
  selectionSizeEl.hidden = true;
  setRunEnabled();
  clearStatus();
}

function loadFile(file) {
  if (!file.type.match(/^image\/(jpeg|png)$/)) {
    setStatusKey("errFormat", "error");
    return;
  }
  if (file.size > MAX_BYTES) {
    setStatusKey("errSize", "error");
    return;
  }

  hasProcessedOnce = false;
  downloadBtn.hidden = true;
  retryAltBtn.hidden = true;
  newTaskBtn.hidden = true;
  canvasHint.textContent = t("canvasHint");
  revokeResultBlob();

  imageFile = file;
  if (displayUrl) URL.revokeObjectURL(displayUrl);
  displayUrl = URL.createObjectURL(file);

  const img = new Image();
  img.onload = () => {
    image = img;
    showImageUI();
    applyPresetAreas(activeAreasStr);
    clearStatus();
    draw();
    setRunEnabled();
  };
  img.src = displayUrl;
}

function setMode(mode) {
  modeSelect.value = mode;
  modeSegmentBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });
}

function initTurnstile() {
  if (!TURNSTILE_SITE_KEY) return;
  turnstileWrap.hidden = false;
  const render = () => {
    if (!window.turnstile || turnstileWidgetId != null) return;
    turnstileWidgetId = window.turnstile.render("#turnstileWidget", {
      sitekey: TURNSTILE_SITE_KEY,
      theme: "light",
    });
  };
  if (window.turnstile) render();
  else window.addEventListener("load", render);
}

function getTurnstileToken() {
  if (!TURNSTILE_SITE_KEY || !window.turnstile || turnstileWidgetId == null) return "";
  return window.turnstile.getResponse(turnstileWidgetId) || "";
}

function resetTurnstile() {
  if (window.turnstile && turnstileWidgetId != null) window.turnstile.reset(turnstileWidgetId);
}

function warnFileProtocol() {
  if (window.location.protocol !== "file:") return;
  apiBanner.textContent = t("errFileProtocol");
  apiBanner.className = "api-banner show warn";
  apiBanner.hidden = false;
  containerEl.classList.add("has-api-banner");
  apiOnline = false;
  setRunEnabled();
}

async function checkApiHealth() {
  warnFileProtocol();
  if (window.location.protocol === "file:") return;

  if (!API_BASE) {
    apiBanner.textContent = t("apiOffline");
    apiBanner.className = "api-banner show warn";
    apiBanner.hidden = false;
    containerEl.classList.add("has-api-banner");
    apiOnline = false;
    setRunEnabled();
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) throw new Error("bad");
    const data = await res.json();
    if (typeof data.remaining === "number" || typeof data.dailyLimit === "number") {
      updateQuotaBadge(data.remaining, data.dailyLimit);
    }
    apiBanner.textContent = IS_OFFLINE_CLIENT ? t("apiOnlineOffline") : t("apiOnline");
    apiBanner.className = "api-banner show ok";
    apiBanner.hidden = false;
    setTimeout(() => {
      apiBanner.hidden = true;
      containerEl.classList.remove("has-api-banner");
    }, 2000);
    apiOnline = true;
    setRunEnabled();
  } catch {
    apiBanner.textContent = t("apiOffline");
    apiBanner.className = "api-banner show warn";
    apiBanner.hidden = false;
    containerEl.classList.add("has-api-banner");
    apiOnline = false;
    setRunEnabled();
  }
}

async function pollTask(taskId) {
  for (let i = 0; i < POLL_MAX; i++) {
    const res = await fetch(`${API_BASE}/api/tasks/${taskId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t("errFailed"));
    if (data.status === "succeeded" && data.download) {
      setProgress(100, t("progressDone"), "done");
      return resolveDownloadUrl(data.download);
    }
    if (data.status === "failed") throw new Error(data.error || t("errFailed"));
    const pct = 28 + Math.min(62, Math.floor((i / POLL_MAX) * 62));
    setProgress(pct, `${t("progressWait")} (${i + 1}/${POLL_MAX})`, "wait");
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(t("errTimeout"));
}

async function runRemove(forceMode) {
  if (!imageFile || !selection) return;
  if (!API_BASE) {
    setStatusKey("errNoApi", "error");
    return;
  }
  if (remainingQuota != null && remainingQuota <= 0 && dailyLimit != null && dailyLimit < 9999) {
    setStatusKey("rateLimited", "error");
    return;
  }
  const turnstileToken = getTurnstileToken();
  if (TURNSTILE_SITE_KEY && !turnstileToken) {
    setStatusKey("turnstileRequired", "error");
    return;
  }

  const mode = forceMode || modeSelect.value;

  setLoading(true);
  downloadBtn.hidden = true;
  retryAltBtn.hidden = true;
  clearStatus();
  setProgress(10, t("progressUpload"), "upload");

  const fd = new FormData();
  fd.append("img", imageFile);
  fd.append("areas", areasToString(selection));
  fd.append("mode", mode);
  if (turnstileToken) fd.append("turnstile", turnstileToken);

  try {
    setProgress(22, t("progressSubmit"), "submit");
    const res = await fetch(`${API_BASE}/api/remove`, { method: "POST", body: fd });
    const data = await res.json();
    if (res.status === 429) throw new Error(data.error || t("rateLimited"));
    if (!res.ok) throw new Error(data.error || t("errFailed"));

    if (typeof data.remaining === "number") {
      updateQuotaBadge(data.remaining, data.dailyLimit ?? dailyLimit);
    }

    let downloadUrl = resolveDownloadUrl(data.download);
    if (!downloadUrl && data.taskId) {
      setProgress(32, t("progressWait"), "wait");
      downloadUrl = await pollTask(data.taskId);
    }
    if (!downloadUrl) throw new Error(t("errNoDownload"));

    const dlName = (imageFile.name || "image").replace(/\.[^.]+$/, "") + "_no_wm.png";
    if (forceMode) setMode(forceMode);

    await applyProcessedImage(downloadUrl, dlName);
    setStatusKey("okDone", "ok");
    setTimeout(hideProgress, 1500);
  } catch (e) {
    hideProgress();
    updateSteps(2);
    setStatus(e.message || t("errFailed"), "error");
  } finally {
    setLoading(false);
    resetTurnstile();
  }
}

function retryWithAlternateMode() {
  const alt = modeSelect.value === "lama" ? "sttn-auto" : "lama";
  setMode(alt);
  runRemove(alt);
}

function canvasPoint(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (canvas.width / rect.width),
    y: (evt.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener("pointerdown", (evt) => {
  if (!image || isProcessing) return;
  const p = canvasPoint(evt);
  if (selection) {
    const edge = getHitEdge(p.x, p.y);
    if (edge) {
      interaction = 'resize'; resizeEdge = edge;
      canvas.setPointerCapture(evt.pointerId); return;
    }
    if (isInsideSelection(p.x, p.y)) {
      interaction = 'move';
      const imgPt = toImageSpace(p.x, p.y);
      moveOffsetX = imgPt.x / image.width - selection.xmin;
      moveOffsetY = imgPt.y / image.height - selection.ymin;
      canvas.setPointerCapture(evt.pointerId); return;
    }
  }
  if (zoom > 1) {
    interaction = 'pan';
    panStartCX = p.x; panStartCY = p.y;
    panStartX = panX; panStartY = panY;
    canvas.setPointerCapture(evt.pointerId); return;
  }
  interaction = 'draw';
  const imgPt = toImageSpace(p.x, p.y);
  drag = { x0: imgPt.x, y0: imgPt.y, x1: imgPt.x, y1: imgPt.y };
  canvas.setPointerCapture(evt.pointerId);
});

canvas.addEventListener("pointermove", (evt) => {
  if (!image || isProcessing) return;
  const p = canvasPoint(evt);
  if (interaction === 'draw') {
    const imgPt = toImageSpace(p.x, p.y);
    drag.x1 = imgPt.x; drag.y1 = imgPt.y;
    const sel = normalizeRect(drag.x0, drag.y0, drag.x1, drag.y1, image.width, image.height);
    if (sel) setSelection(sel, true);
  } else if (interaction === 'move') {
    const imgPt = toImageSpace(p.x, p.y);
    const w = selection.xmax - selection.xmin;
    const h = selection.ymax - selection.ymin;
    const nx = imgPt.x / image.width - moveOffsetX;
    const ny = imgPt.y / image.height - moveOffsetY;
    const xmin = Math.max(0, Math.min(1 - w, nx));
    const ymin = Math.max(0, Math.min(1 - h, ny));
    setSelection({ xmin, xmax: xmin + w, ymin, ymax: ymin + h }, true);
  } else if (interaction === 'resize') {
    resizeSelection(resizeEdge, p.x, p.y);
  } else if (interaction === 'pan') {
    panX = panStartX + (p.x - panStartCX);
    panY = panStartY + (p.y - panStartCY);
    draw();
  } else {
    updateCursor(p.x, p.y);
  }
});

canvas.addEventListener("pointerup", () => {
  interaction = null; resizeEdge = null; drag = null;
});

canvas.addEventListener("pointerleave", () => {
  if (!interaction) canvas.style.cursor = 'crosshair';
});

pickBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
changeImageBtn.addEventListener("click", () => fileInput.click());
newTaskBtn.addEventListener("click", resetWorkspace);

uploadZone.addEventListener("click", (e) => {
  if (!image && !e.target.closest("canvas") && !e.target.closest("#pickBtn")) fileInput.click();
});

fileInput.addEventListener("change", () => {
  const f = fileInput.files?.[0];
  if (f) loadFile(f);
});

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("dragover");
});
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("dragover"));
uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("dragover");
  const f = e.dataTransfer.files?.[0];
  if (f) loadFile(f);
});

resetAreaBtn.addEventListener("click", () => applyPresetAreas("0.88,0.99,0.15,0.85"));
runBtn.addEventListener("click", () => runRemove());
runBtnMobile.addEventListener("click", () => runRemove());
downloadBtn.addEventListener("click", triggerDownload);
retryAltBtn.addEventListener("click", retryWithAlternateMode);

canvasWrap.addEventListener("wheel", (evt) => {
  if (!image || isProcessing) return;
  if (evt.ctrlKey || evt.metaKey) {
    evt.preventDefault();
    const delta = evt.deltaY > 0 ? -0.15 : 0.15;
    setZoom(zoom + delta);
  }
}, { passive: false });

quickTagBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    applyPresetAreas(btn.dataset.areas);
    if (!image) setStatusKey("errUploadFirst", "info");
  });
});

modeSegmentBtns.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

langToggleBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  langDropdown.classList.toggle("show");
});
document.querySelectorAll(".lang-dropdown-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    setLang(btn.dataset.lang);
    langDropdown.classList.remove("show");
  });
});
document.addEventListener("click", () => langDropdown.classList.remove("show"));

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && image && apiOnline && !isProcessing && document.activeElement?.tagName !== "TEXTAREA") {
    runRemove();
  }
});

window.onLangChange = () => {
  applyOfflineClientUI();
  updateAreaHint(activeAreasStr);
  if (!image) areaHint.textContent = t("areaDefault");
  runBtn.querySelector(".btn-text").textContent = t("runBtn");
  runBtnMobile.textContent = t("runBtn");
  processingOverlay.querySelector("p").textContent = t("processingOverlay");
  if (image) {
    canvasHint.textContent = hasProcessedOnce ? t("canvasHintReprocess") : t("canvasHint");
  }
  if (remainingQuota != null || dailyLimit != null) {
    updateQuotaBadge(remainingQuota, dailyLimit);
  }
  if (imageFile && image) updateFileMeta();
  pickBtn.textContent = imageFile ? t("replaceImage") : t("pickImage");
  if (lastStatusKey) {
    statusBox.textContent = t(lastStatusKey);
  }
};

window.addEventListener("resize", () => draw());

function applyOfflineClientUI() {
  if (!IS_OFFLINE_CLIENT) return;
  document.documentElement.classList.add("offline-client");
  const heroBadge = document.querySelector(".hero-badge span[data-i18n='heroBadge']");
  if (heroBadge) heroBadge.textContent = t("heroBadgeOffline");
}

applyI18n();
applyOfflineClientUI();
setMode("sttn-auto");
areaHint.textContent = t("areaDefault");
updateSteps(1);
initTurnstile();
checkApiHealth();
