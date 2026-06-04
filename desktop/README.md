# VSR 桌面版 · 图片去水印

与 `web/` **在线 Web 产品并行**的独立产品线：本地推理、原生窗口、数据不出本机。

```
web/          →  在线 SaaS（Cloudflare Pages + Workers + Replicate）
desktop/      →  离线桌面版（PySide6 + 本地 API + 共享 UI 组件）
```

## 目录结构

| 路径 | 说明 |
|------|------|
| `desktop/app.py` | 桌面启动器：动态 config、静态服务、WebEngine 窗口 |
| `desktop/api/server.py` | 推理 API 产品入口（实现复用 `web/local_api.py`） |
| `desktop/ui/` | **桌面版专属**页面与文案（不修改 `web/watermark-web/`） |
| `web/watermark-web/` | 共享静态资源（样式、画布逻辑 `app.js`、图标等） |

## 完全离线支持

**可以。** 桌面版设计目标就是断网可用，整条链路不依赖外网：

| 环节 | 是否离线 | 说明 |
|------|----------|------|
| UI 界面 | ✅ | 本机 `127.0.0.1` 静态服务，无 CDN / Turnstile |
| AI 推理 | ✅ | STTN / LaMa 读取本地 `backend/models/` 权重 |
| 图片处理 | ✅ | 上传、结果下载均在本地 API 完成 |
| 外网请求 | 🚫 已阻断 | WebEngine 拦截器禁止访问非 localhost |

### 使用前需提前准备好（一次性）

1. **Python 虚拟环境** + `requirements.txt` + PyTorch  
2. **模型权重** 已放在 `backend/models/`（与视频去字幕主程序相同，不会在线下载）  
3. **首次推理** 会加载模型到内存/GPU，较慢属正常，与网络无关  

### 与 Web 版的差异

- Web 版：需要 Cloudflare、Replicate，必须联网  
- 桌面版：安装完成后可长期断网使用  

断网验证：启动 `./desktop/run.sh` 后，在系统设置中关闭 Wi‑Fi，上传图片并去水印，应能正常完成。

```bash
./desktop/run.sh
```

首次处理会加载 AI 模型，可能需要数十秒。

## 与 Web 在线版对比

| 维度 | Web 在线版 (`web/`) | 桌面版 (`desktop/`) |
|------|---------------------|---------------------|
| 定位 | 免安装、SEO、获客 | 离线、隐私、重度用户 |
| 推理 | Replicate 云端 GPU | 本机 CPU/GPU |
| 部署 | Cloudflare + R2 | 本地安装 / 打包分发 |
| 限额 | IP 日限 | 无限制 |
| 前端 | `watermark-web/index.html` | `desktop/ui/index.html` |
| 配置 | `config.js`（Pages 部署） | 运行时动态生成，**不写 Web 配置** |

## 开发说明

- 编辑器交互逻辑与 Web 共用 `web/watermark-web/app.js`
- 桌面专属文案在 `desktop/ui/i18n.desktop.js`，避免污染在线产品 i18n
- 联调 Web 产品请用 `./web/dev.sh`，与桌面版互不干扰

## 打包分发（后续）

可将 `desktop/app.py` 作为入口，用 QPT / PyInstaller 打包为 `.app` / `.exe`，需一并包含：

- `desktop/ui/`、`web/watermark-web/` 静态资源
- 模型权重与推理代码

详见 [doc/产品化/离线客户端.md](../doc/产品化/离线客户端.md)。
