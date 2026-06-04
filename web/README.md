# 图片去水印 Web 产品化

基于本仓库 STTN / LaMa 推理能力，配合 Cloudflare（Pages + Workers + R2）与 Replicate GPU 的完整落地包。

```
watermark-web (Pages)  →  watermark-worker (API)  →  Replicate (Cog)  →  R2 存储结果
```

## 目录结构

| 目录 | 说明 |
|------|------|
| `watermark-web/` | 静态前端：中英、SEO、隐私页、效果示例、配额徽章、对比滑块、Blob 下载（UI 参考 [idea.hanfucn.com](https://idea.hanfucn.com)） |
| `watermark-worker/` | Cloudflare Workers API（异步任务 + R2 + Replicate） |
| `watermark-model/` | Replicate Cog 推理包 |

> **并行产品**：离线桌面版在仓库根目录 `desktop/`，与本文档 Web 产品线独立，见 [desktop/README.md](../desktop/README.md)。

## 一、本地联调（推荐，无需 Cloudflare / Replicate）

一键启动 **本地 API + 前端**：

```bash
./web/dev.sh
```

或分两个终端：

```bash
# 终端 1：本地 API（直接调用 STTN/LaMa，端口 8787）
MPLCONFIGDIR=/tmp/mpl-cache .venv/bin/python web/local_api.py

# 终端 2：前端（端口 8788）
cd web/watermark-web && python3 -m http.server 8788 --bind 127.0.0.1
```

浏览器打开 **http://127.0.0.1:8788**，`config.js` 中 `WATERMARK_API_BASE` 应为 `http://127.0.0.1:8787`。

命令行快速验证：

```bash
curl http://127.0.0.1:8787/api/health
curl -X POST http://127.0.0.1:8787/api/remove \
  -F "img=@test/local_test.jpg" \
  -F "areas=0.88,0.99,0.15,0.85" -F "mode=sttn-auto"
```

## 二、本地仅测推理（CLI，不启 Web）

```bash
# 使用项目已有模型
python scripts/run_inpaint_lite.py -i test.jpg -o out.png --areas "0.88,0.99,0.15,0.85" --mode sttn-auto
```

## 三、部署 Replicate 推理

```bash
cd web/watermark-model
./prepare_models.sh          # 复制模型 + backend 代码到构建目录
cog predict -i image=@../../test/test.jpg -i areas="0.88,0.99,0.15,0.85"

cog login
cog push r8.im/<用户名>/vsr-watermark
```

在 Replicate 控制台复制 **Model version ID**（形如 `abc123...`）。

## 四、部署 Cloudflare Worker

1. 创建 R2 桶 `watermark-remove-img`，开启公共访问（或自定义域名），记下公共 URL 前缀。
2. 创建 KV 命名空间，用于任务状态。
3. 配置 Worker：

```bash
cd web/watermark-worker
cp wrangler.toml.example wrangler.toml
# 编辑 wrangler.toml：KV id、R2_PUBLIC_BASE、ALLOWED_ORIGINS

npm install
```

在 CF 控制台为 Worker 添加 **Secret**：

- `REPLICATE_API_TOKEN`
- `REPLICATE_MODEL_VERSION`

```bash
npm run deploy
```

本地联调：

```bash
npm run dev
# Worker 默认 http://127.0.0.1:8787
```

## 五、部署前端 Pages

1. 复制配置并修改：

```bash
cp watermark-web/config.example.js watermark-web/config.js
```

```js
window.WATERMARK_API_BASE = "https://vsr-watermark-api.<你的子域>.workers.dev";
window.TURNSTILE_SITE_KEY = ""; // 可选
```

2. CF Pages → 创建项目 → 上传 `watermark-web` 文件夹（或 Git 连接该子目录）。

3. 将 Pages 域名填入 Worker 的 `ALLOWED_ORIGINS`。

本地预览前端：

```bash
cd web/watermark-web
python3 -m http.server 8788
# 浏览器打开 http://localhost:8788 ，config.js 指向本地 Worker
```

## 六、API 说明

### `POST /api/remove`

`multipart/form-data`：

| 字段 | 说明 |
|------|------|
| `img` | 图片文件（JPG/PNG，≤15MB） |
| `areas` | 相对坐标 `ymin,ymax,xmin,xmax`，默认 `0.88,0.99,0.15,0.85` |
| `mode` | `sttn-auto` 或 `lama` |

响应：

- 同步完成：`{ success, taskId, status: "succeeded", download }`
- 异步：`{ success, taskId, pollUrl }` → 轮询 `GET /api/tasks/:id`

### `GET /api/tasks/:id`

返回 `{ taskId, status, download?, error? }`。

### `GET /api/health`

返回 `{ ok, turnstile, dailyLimit, remaining }`。前端用 `remaining` 显示今日剩余次数。

## 七、成本与风控

| 能力 | 配置 |
|------|------|
| **Turnstile 人机验证** | 前端 `config.js` → `TURNSTILE_SITE_KEY`；Worker Secret → `TURNSTILE_SECRET_KEY` |
| **每日限流** | Worker 变量 `DAILY_FREE_LIMIT`（默认 30 次/IP/天） |
| **R2 自动清理** | Worker Cron `0 3 * * *`，删除 7 天前 `origin/`、`result/` |
| **Replicate 计费** | 按 GPU 用时，建议配合 Turnstile + 限流 |

- 免费额度：Workers 10 万次/天、R2 10GB；超出再评估付费计划。

## 八、前端配置（Pages 部署）

`watermark-web/config.js`（由 `config.example.js` 复制）：

| 变量 | 说明 |
|------|------|
| `WATERMARK_API_BASE` | Worker API 根地址 |
| `SITE_URL` | 站点根 URL（OG / canonical，无末尾斜杠） |
| `TURNSTILE_SITE_KEY` | 可选人机验证 |
| `POLL_MAX_ATTEMPTS` | 异步任务轮询上限 |

静态资源：`robots.txt`、`sitemap.xml`、`privacy.html`、`_redirects`（旧 `/en.html` 301 到首页）随 Pages 发布。

**多语言**：不单独做 `/en` 路径。成熟做法是同一 URL + 用户偏好（`localStorage`）+ 浏览器 `Accept-Language` 默认语言；需要固定英文分享链接时用 `?lang=en`（写入偏好后地址栏会自动去掉参数）。

## 九、页面设计

- 设计说明：[doc/产品化/页面设计参考.md](../doc/产品化/页面设计参考.md)
- 产品清单：[doc/产品化/web产品.md](../doc/产品化/web产品.md)
- 视觉参考：[idea.hanfucn.com](https://idea.hanfucn.com)（浅色极简、蓝色 CTA、卡片工作台）

## 十、与本仓库的关系

- 推理逻辑复用 `backend/inpaint`，Web 侧通过 `backend/config_lite.py` 避免 GUI 依赖。
- `scripts/run_inpaint_lite.py` 与 `web/watermark-model/inpaint_core.py` 行为一致，便于本地对比调试。
