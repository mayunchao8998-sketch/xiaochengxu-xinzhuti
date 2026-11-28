#!/bin/bash
# -*- coding: utf-8 -*-
# 问264 一键脚本：同一份卷（paper276.json）、同一个模型、程序判分，依次跑「基线、prompt-half、tools-full、one-round、think-on、think-off」，出对比表。
#   用法：  空跑：  bash lab/aieval/run264.sh --stub        （假模型，只验管道，不需要环境变量）
#           真调：  export CLOUDBASE_ENV_ID=… CLOUDBASE_API_KEY=…  然后  bash lab/aieval/run264.sh     （真调只由审核跑）
#   缺环境变量就报错退出，不提示输入、不打印密钥。每个变体整体限时 40 分钟；脚本整体建议外面再套 perl -e 'alarm 14400'。
#   只改请求，不改线上任何参数：prompt-half 在发出前砍半守则；tools-full 把工具说明整套给；one-round 打开程序预取（AI_PREROUTE=1）；think-on／think-off 给请求加 thinking 开关。
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
if [ "$MODE" = hunyuan ]; then
  [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY，退出（不会提示输入）" >&2; exit 2; }
fi
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
STAMP=$(date +%Y%m%d-%H%M); OUTD="$REPO/lab/aieval/out"; mkdir -p "$OUTD"
export UNITSTOCK_LEGACY_NEW=1
FILES=(); NAMES=(base prompt-half tools-full one-round think-on think-off)
for v in "${NAMES[@]}"; do
  F="$OUTD/264-$v-$STAMP.json"; VA="--variant $v"; [ "$v" = base ] && VA=""
  if [ "$MODE" = stub ] && { [ "$v" = think-on ] || [ "$v" = think-off ]; }; then VA="$VA"; fi
  echo "== $v"; perl -e 'alarm 2400; exec @ARGV' node lab/aieval/run276.js --root "$REPO" --model "$MODE" $VA --out "$F" | tail -1 || exit 2
  FILES+=("$F")
done
node lab/aieval/compare264.js "$OUTD/问264-变体对比-$STAMP.md" "${FILES[@]}"
