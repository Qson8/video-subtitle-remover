#!/usr/bin/env bash
# 本地联调：API(8787) + 前端(8788)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

API_PORT="${LOCAL_API_PORT:-8787}"
WEB_PORT="${LOCAL_WEB_PORT:-8788}"
BIND="${LOCAL_BIND:-0.0.0.0}"
API_LOG="${TMPDIR:-/tmp}/vsr-local-api.log"

export MPLCONFIGDIR="${MPLCONFIGDIR:-/tmp/mpl-cache}"
mkdir -p "$MPLCONFIGDIR"

PY="${ROOT}/.venv/bin/python"
if [[ ! -x "$PY" ]]; then
  echo "未找到虚拟环境: ${ROOT}/.venv"
  echo "请先执行:"
  echo "  python3 -m venv .venv"
  echo "  .venv/bin/pip install -r requirements.txt"
  exit 1
fi

WEB_DIR="${ROOT}/web/watermark-web"
CONFIG="${WEB_DIR}/config.js"
echo "同步 ${CONFIG}"
cat > "$CONFIG" <<EOF
// 由 web/dev.sh 自动生成；请用 http://127.0.0.1:${WEB_PORT} 打开页面，勿用 file://
window.WATERMARK_API_BASE = "http://127.0.0.1:${API_PORT}";
window.LOCAL_API_PORT = "${API_PORT}";
window.SITE_URL = "http://127.0.0.1:${WEB_PORT}";
window.TURNSTILE_SITE_KEY = "";
window.POLL_MAX_ATTEMPTS = 120;
EOF

free_port() {
  local port=$1
  if command -v lsof >/dev/null 2>&1; then
    local pids
    pids=$(lsof -ti ":$port" 2>/dev/null || true)
    if [[ -n "$pids" ]]; then
      echo "释放端口 $port (PID $pids)"
      kill -9 $pids 2>/dev/null || true
      sleep 0.5
    fi
  fi
}

free_port "$API_PORT"
free_port "$WEB_PORT"

cleanup() {
  kill "$API_PID" "$WEB_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

: >"$API_LOG"
echo "==> 启动本地 API :${API_PORT} (日志: ${API_LOG})"
LOCAL_API_BIND="${LOCAL_API_BIND:-${BIND}}" LOCAL_API_PUBLIC_HOST="${LOCAL_API_PUBLIC_HOST:-127.0.0.1}" \
  "$PY" "$ROOT/web/local_api.py" >>"$API_LOG" 2>&1 &
API_PID=$!

api_ok=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 0.5
  if curl -sf "http://127.0.0.1:${API_PORT}/api/health" >/dev/null 2>&1; then
    api_ok=1
    break
  fi
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo "API 进程已退出，最近日志:"
    tail -30 "$API_LOG"
    exit 1
  fi
done

if [[ "$api_ok" -ne 1 ]]; then
  echo "API 在 5s 内未响应 /api/health，最近日志:"
  tail -30 "$API_LOG"
  exit 1
fi

probe=$(curl -sf -X POST "http://127.0.0.1:${API_PORT}/api/remove" \
  -F "img=@${ROOT}/design/sponsor.png" \
  -F "areas=0.88,0.99,0.15,0.85" \
  -F "mode=sttn-auto" 2>/dev/null || true)
if echo "$probe" | grep -q '0.0.0.0'; then
  echo "警告: API 仍返回 0.0.0.0 下载地址，请确认已保存 web/local_api.py 并重启 dev.sh"
fi
if echo "$probe" | grep -q '"/files/'; then
  echo "API 自检通过（返回相对路径 /files/...）"
fi

echo "==> 启动前端 :${WEB_PORT} (bind ${BIND})"
cd "$WEB_DIR"
"$PY" -m http.server "$WEB_PORT" --bind "$BIND" &
WEB_PID=$!
sleep 0.8

if ! curl -sf "http://127.0.0.1:${WEB_PORT}/" -o /dev/null; then
  echo "前端启动失败，请检查端口 ${WEB_PORT}"
  exit 1
fi

echo ""
echo "  前端: http://127.0.0.1:${WEB_PORT}"
echo "        http://localhost:${WEB_PORT}"
echo "  API:  http://127.0.0.1:${API_PORT}/api/health"
echo "  说明: 必须通过 http 访问，不要用 file:// 打开 HTML"
echo "  按 Ctrl+C 停止"
echo ""
wait
