/** VSR 桌面版文案覆盖（与 web/watermark-web/i18n.js 并行，不修改在线产品） */
(function () {
  const patch = {
    zh: {
      logoText: "VSR 桌面版",
      logoSlogan: "离线 · 本地 AI",
      webProductLink: "在线 Web 版",
      heroSubtitleDesktop:
        "本地 STTN / LaMa 推理，无需联网。框选水印区域后一键修复，适合批量处理与隐私敏感场景。",
      statOfflineValue: "离线",
      statOfflineLabel: "无次数限制",
      footerDesktop:
        'VSR 桌面版 · 数据仅保存在本机 · 与 <a href="https://github.com/Qson8/video-subtitle-remover" target="_blank" rel="noopener">开源项目</a> 同源算法',
      progressSubmit: "提交本地任务…",
    },
    en: {
      logoText: "VSR Desktop",
      logoSlogan: "Offline · Local AI",
      webProductLink: "Online Web App",
      heroSubtitleDesktop:
        "Local STTN / LaMa inference, no network required. Draw a box and inpaint—ideal for batch work and private files.",
      statOfflineValue: "Offline",
      statOfflineLabel: "Unlimited",
      footerDesktop:
        'VSR Desktop · Data stays on your device · Same algorithms as the <a href="https://github.com/Qson8/video-subtitle-remover" target="_blank" rel="noopener">open-source project</a>',
      progressSubmit: "Submitting locally…",
    },
  };

  for (const lang of Object.keys(patch)) {
    if (window.I18N?.[lang]) Object.assign(window.I18N[lang], patch[lang]);
  }
})();
