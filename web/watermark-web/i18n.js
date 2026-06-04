window.I18N = {
  zh: {
    metaTitle: "AI 图片去水印 - 智能擦除水印与字幕",
    metaDesc: "AI 图片去水印：框选水印区域，STTN / LaMa 智能修复，支持 PNG / JPG，单图 15MB 以内。",
    metaKeywords: "图片去水印,AI去水印,字幕去除,STTN,LaMa,水印消除,在线去水印",
    logoText: "图片去水印",
    logoSlogan: "VSR · AI Inpaint",
    openSource: "开源项目",
    statSttn: "智能擦除",
    statLama: "插画修复",
    statSize: "单图上限",
    heroBadge: "AI 驱动 · 本地同款算法",
    heroBadgeOffline: "离线客户端 · 数据不出本机",
    heroTitleBefore: "上传图片",
    heroTitleHighlight: "一键去除水印",
    heroSubtitle:
      "在预览区框选水印或字幕区域，选择 STTN / LaMa 算法，AI 智能填充背景。适合底部字幕、角标、半透明水印等场景。",
    uploadTitle: "点击或拖拽上传图片",
    uploadDesc: "支持 PNG / JPG，单张不超过 15MB",
    pickImage: "选择图片",
    replaceImage: "更换图片",
    algo: "算法",
    modeSttn: "STTN 智能擦除（推荐）",
    modeLama: "LaMa（适合插画 / 动画）",
    areaDefault: "默认选区：底部字幕区",
    areaCurrent: "当前选区：{label}",
    areaCustom: "自定义",
    resetArea: "重置选区",
    runBtn: "开始去水印",
    step1: "上传图片",
    step2: "框选水印",
    step3: "开始处理",
    modeSttnShort: "实拍推荐",
    modeLamaShort: "插画动画",
    canvasHint: "拖拽框选水印区域",
    canvasHintReprocess: "可继续框选并再次去水印",
    previewSize: "预览 {w}×{h}",
    processingOverlay: "AI 正在修复，请稍候…",
    selectionSize: "选区约占 {pct}%",
    download: "下载结果",
    newTask: "处理新图片",
    faqHeading: "常见问题",
    faqEyebrow: "FAQ",
    quickSection: "快捷选区",
    quickNote: "上传图片后，也可在预览区拖拽自定义框选",
    tagBottom: "底部字幕",
    tagCorner: "右下角",
    tagTop: "顶部角标",
    tagCenter: "中央",
    resultsTitle: "处理结果",
    resultsEyebrow: "输出",
    before: "原图",
    after: "去水印后",
    compareHint: "拖动滑块对比效果",
    seo1Title: "什么是 AI 图片去水印？",
    seo1Body:
      "不同于简单裁剪或模糊，本工具使用 STTN / LaMa 深度学习模型，对水印区域进行内容感知修复，尽量保持背景纹理与自然过渡。",
    seo2Title: "适合哪些场景？",
    seo2Body:
      "视频截图底部硬字幕、图片角落 Logo、半透明「AI 生成」角标、固定位置重复水印等。框选越精准，效果越好。",
    seo3Title: "算法如何选择？",
    seo3Body:
      "STTN 智能擦除适合大多数实拍与截图；LaMa 更适合插画、动画、扁平色块画面。可先试 STTN，不满意再换 LaMa。",
    seo4Title: "数据与隐私",
    seo4Body:
      "上传图片仅用于本次 AI 修复，处理完成后会在云端保留约 7 天以便下载，之后自动删除。详见隐私说明页。",
    showcaseTitle: "效果示例",
    showcaseEyebrow: "示例",
    showcaseDesc: "以下为示意对比，实际上传后框选区域即可获得类似修复效果。",
    showcase1: "底部硬字幕",
    showcase2: "角落 Logo",
    showcase3: "半透明水印",
    quotaRemaining: "今日剩余 {n} 次",
    quotaExhausted: "今日次数已用完",
    quotaUnlimited: "本地调试 · 无限制",
    quotaOfflineClient: "离线 · 无次数限制",
    retryAlt: "换算法重试",
    privacyLink: "隐私说明",
    backHome: "返回首页",
    privacyTitle: "隐私说明",
    privacyUpdated: "最后更新：2026 年 6 月",
    privacyH1: "我们收集什么",
    privacyB1:
      "您主动上传的图片、框选区域坐标、所选算法，以及用于防滥用的 IP 哈希与每日使用次数。我们不会要求注册账号。",
    privacyH2: "数据存储与保留",
    privacyB2:
      "生产环境下，原图与结果会暂存于 Cloudflare R2，默认保留 7 天后自动清理。本地调试模式下文件仅保存在您的电脑。",
    privacyH3: "第三方服务",
    privacyB3:
      "在线版可能使用 Cloudflare（CDN / Worker / Turnstile）、Replicate（GPU 推理）等第三方。这些服务各自有独立隐私政策。",
    privacyH4: "您的权利",
    privacyB4: "您可随时停止使用本工具。我们不会将您的图片用于模型训练或对外出售。",
    privacyH5: "联系我们",
    privacyB5: "如有疑问，请通过 GitHub 仓库 Issues 反馈：Video Subtitle Remover 开源项目。",
    errDownload: "下载失败，请重试",
    footer: 'Powered by <a href="https://github.com/Qson8/video-subtitle-remover" target="_blank" rel="noopener">Video Subtitle Remover</a>',
    errFormat: "仅支持 JPG / PNG 格式",
    errSize: "图片不能超过 15MB",
    errNoApi: "请在 config.js 中配置 WATERMARK_API_BASE",
    errUploadFirst: "请先上传图片",
    errFailed: "处理失败",
    errTimeout: "处理超时，请稍后重试",
    errNoDownload: "未返回下载地址",
    errFetchResult: "无法拉取处理结果（{detail}）。请确认 API 已启动且通过 http://127.0.0.1:8788 访问页面",
    errFileProtocol: "请用 ./web/dev.sh 启动后访问 http://127.0.0.1:8788，不要用 file:// 直接打开 HTML",
    okDone: "处理完成，可下载结果",
    progressUpload: "上传图片…",
    progressSubmit: "提交 AI 任务…",
    progressWait: "AI 修复中…",
    progressDone: "完成",
    apiOffline: "API 未连接：请先运行 ./web/dev.sh，并用 http://127.0.0.1:8788 打开页面",
    apiOnline: "API 已就绪",
    apiOnlineOffline: "本地 AI 引擎已就绪",
    rateLimited: "今日免费次数已用完，请明天再试",
    turnstileRequired: "请完成人机验证",
    zoomIn: "放大",
    zoomOut: "缩小",
    zoomFit: "适应",
    langZh: "中文",
    langEn: "English",
  },
  en: {
    metaTitle: "AI Image Watermark Remover - STTN & LaMa Inpaint",
    metaDesc: "Remove watermarks with STTN / LaMa inpainting. PNG & JPG up to 15MB.",
    metaKeywords: "watermark remover,AI inpaint,subtitle removal,STTN,LaMa,online tool",
    logoText: "Watermark Remover",
    logoSlogan: "VSR · AI Inpaint",
    openSource: "Open Source",
    statSttn: "Smart erase",
    statLama: "Illustration",
    statSize: "Max size",
    heroBadge: "AI-powered · Same models as desktop app",
    heroBadgeOffline: "Offline client · Data stays on device",
    heroTitleBefore: "Upload an image",
    heroTitleHighlight: "Remove watermark in one click",
    heroSubtitle:
      "Draw a box over the watermark or subtitle area, pick STTN or LaMa, and let AI inpaint the background. Great for captions, corner logos, and faint watermarks.",
    uploadTitle: "Click or drag to upload",
    uploadDesc: "PNG / JPG, max 15MB per image",
    pickImage: "Choose image",
    replaceImage: "Replace image",
    algo: "Model",
    modeSttn: "STTN smart erase (recommended)",
    modeLama: "LaMa (illustration / anime)",
    areaDefault: "Default: bottom subtitle band",
    areaCurrent: "Selection: {label}",
    areaCustom: "Custom",
    resetArea: "Reset selection",
    runBtn: "Remove watermark",
    step1: "Upload",
    step2: "Select area",
    step3: "Process",
    modeSttnShort: "Photos",
    modeLamaShort: "Illustration",
    canvasHint: "Drag to select watermark",
    canvasHintReprocess: "Select another area to process again",
    previewSize: "Preview {w}×{h}",
    processingOverlay: "AI inpainting…",
    selectionSize: "Selection ~{pct}%",
    download: "Download",
    newTask: "New image",
    faqHeading: "FAQ",
    faqEyebrow: "Help",
    quickSection: "Quick presets",
    quickNote: "After upload, drag on the preview to draw a custom box",
    tagBottom: "Bottom subtitle",
    tagCorner: "Bottom-right logo",
    tagTop: "Top badge",
    tagCenter: "Center",
    resultsTitle: "Result",
    resultsEyebrow: "Output",
    before: "Original",
    after: "Removed",
    compareHint: "Drag slider to compare",
    seo1Title: "What is AI watermark removal?",
    seo1Body:
      "Unlike blur or crop, STTN and LaMa inpaint the masked region using deep learning for more natural backgrounds.",
    seo2Title: "Best use cases",
    seo2Body:
      "Hard subtitles on screenshots, corner logos, semi-transparent AI badges, and fixed-position repeats. Tighter boxes work better.",
    seo3Title: "Which model to pick?",
    seo3Body:
      "STTN for photos and screenshots; LaMa for flat art and animation. Try STTN first, then LaMa if needed.",
    seo4Title: "Data & privacy",
    seo4Body:
      "Uploads are used only for this inpainting job. Results are kept in cloud storage for about 7 days, then deleted. See our privacy page.",
    showcaseTitle: "Examples",
    showcaseEyebrow: "Showcase",
    showcaseDesc: "Illustrative before/after samples. Upload your image and draw a box for similar results.",
    showcase1: "Bottom subtitle",
    showcase2: "Corner logo",
    showcase3: "Semi-transparent watermark",
    quotaRemaining: "{n} free runs left today",
    quotaExhausted: "Daily quota used up",
    quotaUnlimited: "Local dev · unlimited",
    quotaOfflineClient: "Offline · unlimited",
    retryAlt: "Retry with other model",
    privacyLink: "Privacy",
    backHome: "Back to home",
    privacyTitle: "Privacy Policy",
    privacyUpdated: "Last updated: June 2026",
    privacyH1: "What we collect",
    privacyB1:
      "Images you upload, selection coordinates, chosen model, and anti-abuse data such as IP-based daily usage counts. No account required.",
    privacyH2: "Storage & retention",
    privacyB2:
      "In production, originals and outputs are stored on Cloudflare R2 for about 7 days, then auto-deleted. Local dev keeps files on your machine only.",
    privacyH3: "Third-party services",
    privacyB3:
      "The hosted version may use Cloudflare (CDN / Workers / Turnstile) and Replicate (GPU inference). Each has its own privacy policy.",
    privacyH4: "Your rights",
    privacyB4: "You can stop using the tool at any time. We do not use your images for model training or resale.",
    privacyH5: "Contact",
    privacyB5: "Questions? Open an issue on the Video Subtitle Remover GitHub repository.",
    errDownload: "Download failed — try again",
    footer: 'Powered by <a href="https://github.com/Qson8/video-subtitle-remover" target="_blank" rel="noopener">Video Subtitle Remover</a>',
    errFormat: "Only JPG / PNG supported",
    errSize: "Image must be under 15MB",
    errNoApi: "Set WATERMARK_API_BASE in config.js",
    errUploadFirst: "Upload an image first",
    errFailed: "Processing failed",
    errTimeout: "Timed out — try again later",
    errNoDownload: "No download URL returned",
    errFetchResult: "Could not fetch result ({detail}). Start ./web/dev.sh and open http://127.0.0.1:8788",
    errFileProtocol: "Open http://127.0.0.1:8788 via ./web/dev.sh — do not open HTML as file://",
    okDone: "Done — preview or download below",
    progressUpload: "Uploading…",
    progressSubmit: "Submitting to AI…",
    progressWait: "AI inpainting…",
    progressDone: "Complete",
    apiOffline: "API offline — run ./web/dev.sh and open http://127.0.0.1:8788",
    apiOnline: "API ready",
    apiOnlineOffline: "Local AI engine ready",
    rateLimited: "Daily free quota reached. Try again tomorrow.",
    turnstileRequired: "Complete the verification challenge",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    zoomFit: "Fit",
    langZh: "中文",
    langEn: "English",
  },
};

window.AREA_LABELS_I18N = {
  zh: {
    "0.88,0.99,0.15,0.85": "底部字幕",
    "0.82,0.99,0.55,0.98": "右下角水印",
    "0.01,0.12,0.02,0.35": "顶部角标",
    "0.35,0.65,0.25,0.75": "画面中央",
  },
  en: {
    "0.88,0.99,0.15,0.85": "Bottom subtitle",
    "0.82,0.99,0.55,0.98": "Bottom-right logo",
    "0.01,0.12,0.02,0.35": "Top badge",
    "0.35,0.65,0.25,0.75": "Center",
  },
};

/** 根据浏览器 Accept-Language 推断默认语言（无路径、无单独英文页） */
window.detectBrowserLang = function () {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const raw of list) {
    const tag = String(raw || "").toLowerCase();
    if (tag.startsWith("zh")) return "zh";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
};

/** 可选：?lang=zh|en 仅用于分享/首次打开，写入偏好后会从地址栏去掉 */
window.consumeLangQuery = function () {
  const params = new URLSearchParams(location.search);
  const q = params.get("lang");
  if (q !== "zh" && q !== "en") return;
  localStorage.setItem("wm_lang", q);
  params.delete("lang");
  const qs = params.toString();
  const next = `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`;
  history.replaceState(null, "", next);
};

window.getLang = function () {
  return localStorage.getItem("wm_lang") || window.detectBrowserLang();
};

window.t = function (key, vars) {
  const lang = window.getLang();
  let s = window.I18N[lang]?.[key] ?? window.I18N.en[key] ?? key;
  if (vars) {
    Object.entries(vars).forEach(([k, v]) => {
      s = s.replace(`{${k}}`, v);
    });
  }
  return s;
};

window.applyI18n = function () {
  const lang = window.getLang();
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = t("metaTitle");
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = t("metaDesc");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const html = el.getAttribute("data-i18n-html") === "true";
    if (html) el.innerHTML = t(key);
    else el.textContent = t(key);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
  });

  const modeSelect = document.getElementById("modeSelect");
  if (modeSelect) {
    modeSelect.options[0].text = t("modeSttn");
    modeSelect.options[1].text = t("modeLama");
  }

  document.querySelectorAll(".quick-tag-btn").forEach((btn) => {
    const key = btn.dataset.i18n;
    if (key) btn.textContent = t(key);
  });

  document.querySelectorAll(".lang-dropdown-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });

  if (typeof window.onLangChange === "function") window.onLangChange();
  if (typeof window.refreshSeo === "function") window.refreshSeo();
};

window.setLang = function (lang) {
  if (lang !== "zh" && lang !== "en") return;
  localStorage.setItem("wm_lang", lang);
  applyI18n();
};

window.consumeLangQuery();
