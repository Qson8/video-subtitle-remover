/** VSR 桌面版入口脚本 */
(function () {
  document.documentElement.classList.add("offline-client", "product-desktop");

  const webUrl = window.WEB_PRODUCT_URL;
  const link = document.getElementById("webProductLink");
  if (link && webUrl) {
    link.href = webUrl;
    link.hidden = false;
  }

  const prevOnLangChange = window.onLangChange;
  window.onLangChange = function desktopLangChange() {
    if (typeof prevOnLangChange === "function") prevOnLangChange();
    const subtitle = document.querySelector(".hero-subtitle[data-i18n='heroSubtitleDesktop']");
    if (subtitle && window.I18N && window.getLang) {
      const lang = window.getLang();
      const text = window.I18N[lang]?.heroSubtitleDesktop;
      if (text) subtitle.textContent = text;
    }
  };
})();
