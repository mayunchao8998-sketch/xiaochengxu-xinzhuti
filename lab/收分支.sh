#!/bin/bash
# 问371（11-01）：分支并入后收工作区。不 rm、不 --force；目录只 mv 到 ~/.Trash。
# 用法：bash lab/收分支.sh 名字 [目标分支，默认 local-20260925]
set -e
NAME="$1"; TARGET="${2:-local-20260925}"
[ -n "$NAME" ] || { echo "用法：bash lab/收分支.sh 名字 [目标分支]"; exit 2; }
SRC="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
WT="${WT_ROOT:-$HOME/wt}/$NAME"
[ -d "$WT" ] || { echo "没有这个工作区：$WT"; exit 1; }
git -C "$SRC" rev-parse --verify -q "refs/heads/$TARGET" >/dev/null || { echo "目标分支不存在：$TARGET"; exit 1; }
# 1) 无未提交改动（含未跟踪文件）
if [ -n "$(git -C "$WT" status --porcelain)" ]; then echo "✗ 有未提交改动，不收："; git -C "$WT" status --short | head -20; exit 1; fi
# 2) 已并入目标分支
git -C "$SRC" merge-base --is-ancestor "refs/heads/$NAME" "refs/heads/$TARGET" || { echo "✗ 分支 $NAME 还没并入 $TARGET，不收"; exit 1; }
# 3) 先拆掉依赖符号链接（只删链接本身，不碰主仓的依赖），再 worktree remove（不加 --force）
for d in tools lab/vendor lab/automator; do [ -L "$WT/$d/node_modules" ] && rm "$WT/$d/node_modules"; done
if [ -d "$WT/lab/node_modules" ] && [ ! -L "$WT/lab/node_modules" ]; then
  find "$WT/lab/node_modules" -maxdepth 1 -type l -exec rm {} \;
  mkdir -p "$HOME/.Trash"; mv "$WT/lab/node_modules" "$HOME/.Trash/node_modules-$NAME-$(date +%H%M%S)"
fi
if ! git -C "$SRC" worktree remove "$WT"; then
  echo "✗ worktree remove 拒绝（有被忽略的残留文件？）。先看 $WT，把要弃的 mv 到 ~/.Trash 再重跑"; exit 1
fi
git -C "$SRC" branch -d "$NAME" 2>/dev/null && echo "已删已并入的分支名 $NAME" || true
echo "✓ 已收：$WT"
