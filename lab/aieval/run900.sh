#!/bin/bash
# -*- coding: utf-8 -*-
# 问900 一键脚本：关思考 vs 现行，同卷同模型同判分。只读分数，不改题。
#   对照三组：base（现行，不发关思考字段）、effort-none（reasoning_effort:"none"）、think-off（thinking:{type:"disabled"}）
#   卷：差距卷 PAPER_GAP（默认 paper276.json）、留出卷 PAPER_HELD（默认 paper350.heldout.json；留出卷只看分，不按它改任何东西）
#   用法：空跑 bash lab/aieval/run900.sh --stub；真调：export CLOUDBASE_ENV_ID=… CLOUDBASE_API_KEY=… 后 bash lab/aieval/run900.sh（真调只由审核跑）
#   每组整体限时 40 分钟；某一步确实需要思考时给「单步开关」（opts.thinkOn，带限时），不整批开。输出对比表到 lab/aieval/out/问900-*.md
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
if [ "$MODE" = hunyuan ]; then
  [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY，退出" >&2; exit 2; }
fi
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
STAMP=$(date +%Y%m%d-%H%M); OUTD="$REPO/lab/aieval/out"; mkdir -p "$OUTD"
export UNITSTOCK_LEGACY_NEW=1
for P in "${PAPER_GAP:-paper276.json}" "${PAPER_HELD:-paper350.heldout.json}"; do
  FILES=()
  for v in base effort-none think-off; do
    F="$OUTD/900-${P%.json}-$v-$STAMP.json"; VA="--variant $v"; [ "$v" = base ] && VA=""
    echo "== $P $v"; perl -e 'alarm 2400; exec @ARGV' node lab/aieval/run276.js --root "$REPO" --model "$MODE" --paper "$P" $VA --out "$F" | tail -1 || exit 2
    FILES+=("$F")
  done
  node lab/aieval/compare264.js "$OUTD/问900-${P%.json}-对比-$STAMP.md" "${FILES[@]}"
done
