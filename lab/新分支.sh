#!/bin/bash
# 问371（11-01）：开分支只用这个脚本——git worktree 开工作区，不再整份 git clone。
# 用法：bash lab/新分支.sh 名字 [基线分支，默认 local-20260925]
# 结果：~/wt/名字（分支名同），依赖符号链接共用主仓那一份。
set -e
NAME="$1"; BASE="${2:-local-20260925}"
[ -n "$NAME" ] || { echo "用法：bash lab/新分支.sh 名字 [基线分支]"; exit 2; }
case "$NAME" in */*|*..*|.*) echo "名字不许含 / 或 .. 或以点开头"; exit 2;; esac
SRC="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"   # 主仓（依赖的来源）
WT="${WT_ROOT:-$HOME/wt}/$NAME"
[ -e "$WT" ] && { echo "已存在：$WT"; exit 1; }
git -C "$SRC" rev-parse --verify -q "refs/heads/$BASE" >/dev/null || { echo "基线分支不存在：$BASE"; exit 1; }
git -C "$SRC" rev-parse --verify -q "refs/heads/$NAME" >/dev/null && { echo "分支已存在：$NAME（换个名字）"; exit 1; }
mkdir -p "$(dirname "$WT")"
git -C "$SRC" worktree add -b "$NAME" "$WT" "$BASE"

# 依赖：四处 node_modules。锁文件与主仓一致才共用，不一致的不硬共用（报出来自己装）。
link_dir() {   # 整个 node_modules 链接
  local d="$1"
  [ -d "$SRC/$d/node_modules" ] || return 0
  if cmp -s "$SRC/$d/package-lock.json" "$WT/$d/package-lock.json"; then
    ln -s "$SRC/$d/node_modules" "$WT/$d/node_modules"; echo "共用 $d/node_modules"
  else echo "⚠ $d 的 package-lock.json 与主仓不同，未共用，请在该目录自行 npm ci"; fi
}
link_dir tools
link_dir lab/vendor
link_dir lab/automator
# lab/node_modules 里 adm-zip、wx-server-sdk 是指向本工作区 lab/stubs 的替身，必须各自一份；其余逐项链接
if [ -d "$SRC/lab/node_modules" ]; then
  if cmp -s "$SRC/lab/package-lock.json" "$WT/lab/package-lock.json"; then
    mkdir "$WT/lab/node_modules"
    for p in "$SRC"/lab/node_modules/* "$SRC"/lab/node_modules/.[!.]*; do
      b="$(basename "$p")"
      case "$b" in adm-zip|wx-server-sdk|.bin) cp -R "$p" "$WT/lab/node_modules/$b";; *) ln -s "$p" "$WT/lab/node_modules/$b";; esac
    done
    echo "共用 lab/node_modules（替身 adm-zip／wx-server-sdk 与 .bin 单独拷）"
  else echo "⚠ lab 的 package-lock.json 与主仓不同，未共用，请跑 lab/setup_deps.sh"; fi
fi
echo "✓ 工作区就绪：$WT（分支 $NAME，基线 $BASE）"
