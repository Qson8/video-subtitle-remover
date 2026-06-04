# 图片去水印 Web 产品化

基于本仓库 STTN / LaMa 推理能力，配合 Cloudflare（Pages + Workers + R2）与 Replicate GPU 的完整落地包。

```
watermark-web (Pages)  →  watermark-worker (API)  →  Replicate (Cog)  →  R2 存储结果
```

## 目录结构

| 目录 | 说明 |
|------|------|
| `watermark-web/` | 静态前端：中英切换、进度条、对比滑块、Turnstile、框选上传 |
| `watermark-worker/` | Cloudflare Workers API（异步任务 + R2 + Replicate） |
| `watermark-model/` | Replicate Cog 推理包 |

## 一、本地仅测推理（不部署 CF）

```bash
# 使用项目已有模型
python scripts/run_inpaint_lite.py -i test.jpg -o out.png --areas "0.88,0.99,0.15,0.85" --mode sttn-auto
```

## 二、部署 Replicate 推理

```bash
cd web/watermark-model
./prepare_models.sh          # 复制模型 + backend 代码到构建目录
cog predict -i image=@../../test/test.jpg -i areas="0.88,0.99,0.15,0.85"

cog login
cog push r8.im/<用户名>/vsr-watermark
```

在 Replicate 控制台复制 **Model version ID**（形如 `abc123...`）。

## 三、部署 Cloudflare Worker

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

## 四、部署前端 Pages

1. 修改 `watermark-web/config.js`：

```js
window.WATERMARK_API_BASE = "https://vsr-watermark-api.<你的子域>.workers.dev";
```

2. CF Pages → 创建项目 → 上传 `watermark-web` 文件夹（或 Git 连接该子目录）。

3. 将 Pages 域名填入 Worker 的 `ALLOWED_ORIGINS`。

本地预览前端：

```bash
# 推荐：一键启动（会自动释放占用端口）
./web/dev.sh

# 或手动（需先结束占用 8787/8788 的旧进程）
MPLCONFIGDIR=/tmp/mpl-cache .venv/bin/python web/local_api.py
cd web/watermark-web && python3 -m http.server 8788 --bind 0.0.0.0
```

浏览器打开 http://127.0.0.1:8788 或 http://localhost:8788。

若页面打不开、curl 显示 `Empty reply from server`，说明旧 Python 进程僵死，执行：

```bash
lsof -ti :8788 | xargs kill -9
lsof -ti :8787 | xargs kill -9
./web/dev.sh
```

## 五、API 说明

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

## 六、成本与风控

- **Turnstile**：`watermark-web/config.js` 配置 `TURNSTILE_SITE_KEY`，Worker Secret 配置 `TURNSTILE_SECRET_KEY`
- **限流**：Worker 变量 `DAILY_FREE_LIMIT`（默认每 IP 每日 30 次）
- **R2 清理**：Worker Cron 每日删除 7 天前文件（见 `wrangler.toml.example`）
- Replicate 按次 GPU 计费；CF 免费额度见 [web/README.md](../../web/README.md)

## 七、前端产品化清单（已完成）

| 能力 | 说明 |
|------|------|
| 中英界面 | 单 URL，默认英文；`localStorage` + 顶栏切换；浏览器为中文时自动中文；可选 `?lang=zh` 分享 |
| SEO | `seo.js`：OG/Twitter、canonical、JSON-LD（WebApplication + FAQ） |
| 隐私页 | `privacy.html` / `privacy-en.html` |
| 效果示例 | `assets/demo*.jpg` 三组 Before/After |
| 每日配额 | 顶栏徽章，来自 `GET /api/health` 的 `remaining` / `dailyLimit` |
| 下载 | Blob 预取，跨域结果也可本地下载 |
| 换算法重试 | 结果区一键切换 STTN ↔ LaMa |
| 爬虫 | `robots.txt`、`sitemap.xml` |

部署 Pages 时在 `config.js` 设置 `SITE_URL` 为生产域名（用于 OG 与 sitemap 绝对 URL）。

## 八、与本仓库的关系

- 推理逻辑复用 `backend/inpaint`，Web 侧通过 `backend/config_lite.py` 避免 GUI 依赖。
- `scripts/run_inpaint_lite.py` 与 `web/watermark-model/inpaint_core.py` 行为一致，便于本地对比调试。
