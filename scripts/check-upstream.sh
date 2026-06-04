#!/usr/bin/env bash
# 检查源仓库 upstream 是否有新提交（相对当前分支）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BASE_BRANCH="${1:-$(git branch --show-current)}"
UPSTREAM="${UPSTREAM_REMOTE:-upstream}"
UPSTREAM_REF="${UPSTREAM_REF:-main}"

if ! git remote get-url "$UPSTREAM" &>/dev/null; then
  echo "未配置 upstream 远程。请执行："
  echo "  git remote add upstream https://github.com/YaoFANGUK/video-subtitle-remover.git"
  exit 1
fi

echo "==> fetch $UPSTREAM"
git fetch "$UPSTREAM" --quiet

UPSTREAM_FULL="$UPSTREAM/$UPSTREAM_REF"
if ! git rev-parse --verify "$UPSTREAM_FULL" &>/dev/null; then
  echo "找不到 $UPSTREAM_FULL"
  exit 1
fi

BEHIND=$(git rev-list --count "$BASE_BRANCH".."$UPSTREAM_FULL" 2>/dev/null || echo 0)
AHEAD=$(git rev-list --count "$UPSTREAM_FULL".."$BASE_BRANCH" 2>/dev/null || echo 0)

echo ""
echo "分支: $BASE_BRANCH"
echo "对比: $UPSTREAM_FULL"
echo "  落后 upstream: $BEHIND 个提交"
echo "  领先 upstream: $AHEAD 个提交"
echo ""

if [ "$BEHIND" -eq 0 ]; then
  echo "✓ 已包含 upstream 全部提交"
  exit 0
fi

echo "⚠ upstream 有新提交，最近 $BEHIND 条："
git log --oneline "$BASE_BRANCH".."$UPSTREAM_FULL" | head -20
echo ""
echo "变更文件概览："
git diff --stat "$BASE_BRANCH".."$UPSTREAM_FULL" | tail -20
echo ""
echo "试合并: git checkout -b upstream-sync && git merge $UPSTREAM_FULL"
echo "详见: doc/产品化/上游同步.md"
