#!/bin/bash
# -*- coding: utf-8 -*-
# 问276 一键脚本：同一份卷（paper276.json）、同一个模型、程序判分，分别跑「改前 bb617b11」和「现在 HEAD」，出前后对照表。
#   用法：  真调：  export CLOUDBASE_ENV_ID=… CLOUDBASE_API_KEY=…   然后   bash lab/aieval/run276.sh
#           空跑：  bash lab/aieval/run276.sh --stub        （假模型，不要环境变量，验管道）
#   缺环境变量就报错退出，不提示输入、不打印密钥。每次模型调用限时 60 秒；每版整体限时 40 分钟（perl alarm），脚本整体建议外面再套 perl -e 'alarm 5400'。
#   改前代码 git archive 解到 /private/tmp 下，跑完整个目录 mv 进 ~/.Trash。
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
if [ "$MODE" = hunyuan ]; then
  [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY，退出（不会提示输入）" >&2; exit 2; }
fi
OLD=${RUN276_OLD:-bb617b11}
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
STAMP=$(date +%Y%m%d-%H%M); OUTD="$REPO/lab/aieval/out"; mkdir -p "$OUTD"
WORK=$(mktemp -d /private/tmp/run276.XXXXXX)
# 问1090-03：成功、失败、被信号杀（含 perl alarm 的 ALRM）都清工作目录；失败时日志先拷到输出目录再清
_fail=0; _clean() { [ "$_fail" = 1 ] && cp "$WORK"/*.log "$OUTD"/ 2>/dev/null; rm -rf "$WORK"; }
trap _clean EXIT; trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 142' ALRM; trap 'exit 129' HUP
export UNITSTOCK_LEGACY_NEW=1
HEADSHA=$(git rev-parse --short HEAD)
git archive "$OLD" | tar -x -C "$WORK" || { echo "git archive $OLD 失败" >&2; exit 2; }
# 草稿区里没有 node_modules：借本仓的（只读链接）
for d in lab/node_modules lab/vendor/node_modules; do [ -e "$WORK/$d" ] || { [ -e "$REPO/$d" ] && mkdir -p "$WORK/$(dirname $d)" && ln -s "$REPO/$d" "$WORK/$d"; }; done
run() {  # $1 根目录 $2 标签 $3 版本号
  RUN276_HEAD="$3" perl -e 'alarm 2400; exec @ARGV' node "$REPO/lab/aieval/run276.js" --root "$1" --model "$MODE" --out "$WORK/$2.json" 2>&1 | grep -v '^\[ai\]' | tee "$WORK/$2.log" | tail -3
}
echo "== 改前 $OLD"; run "$WORK" old "$OLD"
echo "== 现在 $HEADSHA"; run "$REPO" new "$HEADSHA"
[ -s "$WORK/old.json" ] && [ -s "$WORK/new.json" ] || { _fail=1; echo "某一版没跑出结果，日志已拷到 $OUTD/（工作目录已清）" >&2; exit 3; }
TAG=真调; [ "$MODE" = stub ] && TAG=桩空跑
node "$REPO/lab/aieval/compare276.js" "$WORK/old.json" "$WORK/new.json" "$OUTD/问276-${TAG}对比-$STAMP.md"
cp "$WORK/old.json" "$OUTD/问276-${TAG}-改前-$STAMP.json"; cp "$WORK/new.json" "$OUTD/问276-${TAG}-现在-$STAMP.json"

