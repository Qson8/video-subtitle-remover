#!/usr/bin/env bash
# VSR 桌面版 — 离线客户端（与 web/ 在线产品并行）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PY="${ROOT}/.venv/bin/python"
if [[ ! -x "$PY" ]]; then
  echo "未找到虚拟环境: ${ROOT}/.venv"
  echo "请先执行:"
  echo "  python3 -m venv .venv"
  echo "  .venv/bin/pip install -r requirements.txt"
  exit 1
fi

export MPLCONFIGDIR="${MPLCONFIGDIR:-${HOME}/.vsr-desktop/mpl-cache}"
mkdir -p "$MPLCONFIGDIR"

exec "$PY" "$ROOT/desktop/app.py" "$@"
