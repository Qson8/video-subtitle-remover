/** SEO：单 URL 多语言 — canonical 固定，文案随当前语言切换 */
(function () {
  const SITE_URL = (window.SITE_URL || "").replace(/\/$/, "") || window.location.origin;
  const pageUrl = `${SITE_URL}/`;
  const ogImage = `${SITE_URL}/assets/og-image.svg`;

  function upsertMeta(attr, key, content) {
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function upsertLink(rel, href) {
    let el = document.querySelector(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement("link");
      el.rel = rel;
      document.head.appendChild(el);
    }
    el.href = href;
  }

  function injectJsonLd() {
    const old = document.getElementById("jsonld-app");
    if (old) old.remove();

    const title = typeof t === "function" ? t("metaTitle") : document.title;
    const desc = typeof t === "function" ? t("metaDesc") : "";

    const data = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          name: title,
          description: desc,
          url: pageUrl,
          applicationCategory: "MultimediaApplication",
          operatingSystem: "Web Browser",
          inLanguage: typeof getLang === "function" && getLang() === "en" ? "en" : "zh-CN",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        },
        {
          "@type": "FAQPage",
          mainEntity: [
            { q: "seo1Title", a: "seo1Body" },
            { q: "seo2Title", a: "seo2Body" },
            { q: "seo3Title", a: "seo3Body" },
            { q: "seo4Title", a: "seo4Body" },
          ]
            .filter(() => typeof t === "function")
            .map((x) => ({
              "@type": "Question",
              name: t(x.q),
              acceptedAnswer: { "@type": "Answer", text: t(x.a) },
            })),
        },
      ],
    };

    const script = document.createElement("script");
    script.id = "jsonld-app";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(data);
    document.head.appendChild(script);
  }

  window.refreshSeo = function () {
    if (typeof t !== "function") return;
    const title = t("metaTitle");
    const desc = t("metaDesc");
    const keywords = t("metaKeywords");
    const isEn = typeof getLang === "function" && getLang() === "en";

    document.title = title;
    upsertMeta("name", "description", desc);
    upsertMeta("name", "keywords", keywords);
    upsertLink("canonical", pageUrl);

    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());

    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:url", pageUrl);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", desc);
    upsertMeta("property", "og:image", ogImage);
    upsertMeta("property", "og:locale", isEn ? "en_US" : "zh_CN");
    upsertMeta("property", "og:locale:alternate", isEn ? "zh_CN" : "en_US");

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", desc);
    upsertMeta("name", "twitter:image", ogImage);

    injectJsonLd();
  };

  window.refreshSeo();
})();
