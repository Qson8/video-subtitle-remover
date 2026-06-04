#!/usr/bin/env bash
# 打包 Replicate / Cog 构建上下文：模型 + 精简 backend 代码
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WEB_MODEL="$(cd "$(dirname "$0")" && pwd)"
DEST="$WEB_MODEL/models"
BACKEND_DEST="$WEB_MODEL/backend"

mkdir -p "$DEST/sttn-auto" "$DEST/big-lama"
cp -f "$ROOT/backend/models/sttn-auto/infer_model.pth" "$DEST/sttn-auto/"
cp -f "$ROOT/backend/models/big-lama/big-lama.pt" "$DEST/big-lama/"

rm -rf "$BACKEND_DEST"
mkdir -p "$BACKEND_DEST"
cp "$ROOT/backend/config_lite.py" "$BACKEND_DEST/"
rsync -a --exclude='video' --exclude='__pycache__' "$ROOT/backend/inpaint/" "$BACKEND_DEST/inpaint/"
rsync -a --exclude='__pycache__' "$ROOT/backend/tools/" "$BACKEND_DEST/tools/"

echo "Cog 构建目录已就绪: $WEB_MODEL"
du -sh "$DEST"/* "$BACKEND_DEST"
