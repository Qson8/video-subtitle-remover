// 生产站点根 URL（用于 OG / canonical / sitemap，不要末尾斜杠）
window.SITE_URL = "https://your-domain.pages.dev";

// Cloudflare Worker API 根地址（不要末尾斜杠）
window.WATERMARK_API_BASE = "https://vsr-watermark-api.your-subdomain.workers.dev";

// Cloudflare Turnstile 站点密钥（可选，留空则不做人机验证）
// 在 https://dash.cloudflare.com → Turnstile 创建，Worker 端配置 TURNSTILE_SECRET_KEY
window.TURNSTILE_SITE_KEY = "";

// 轮询最大次数（默认 120 × 1.5s ≈ 3 分钟）
window.POLL_MAX_ATTEMPTS = 120;
