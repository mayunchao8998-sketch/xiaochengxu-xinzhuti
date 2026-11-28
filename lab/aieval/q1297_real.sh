#!/bin/bash
# -*- coding: utf-8 -*-
# 问1297-07 getReceivables 描述变更的真模型回考：改前（OLD，默认 1e0a0d0a7）与现版（HEAD）同卷 paper276、同模型，各出分
#   用法（审核跑）：钥匙从钥匙串进环境变量后  bash lab/aieval/q1297_real.sh；空跑加 --stub
#   钥匙只从环境变量取，不打印、不落盘。每版限时 40 分钟，工作目录用完即清。
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
[ "$MODE" = hunyuan ] && { [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量，退出" >&2; exit 2; }; }
OLD=${Q1297_OLD:-1e0a0d0a7}
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
WORK=$(mktemp -d /private/tmp/q1297.XXXXXX); trap 'rm -rf "$WORK"' EXIT; trap 'rm -rf "$WORK"; exit 142' ALRM; trap 'rm -rf "$WORK"; exit 143' TERM
export UNITSTOCK_LEGACY_NEW=1
mkdir -p "$WORK/old"; git archive "$OLD" | tar -x -C "$WORK/old" || exit 2
for d in lab/node_modules lab/vendor/node_modules; do [ -e "$WORK/old/$d" ] || { [ -e "$REPO/$d" ] && mkdir -p "$WORK/old/$(dirname $d)" && ln -s "$REPO/$d" "$WORK/old/$d"; }; done
run() { RUN276_HEAD="$3" perl -e 'alarm 2400; exec @ARGV' node "$REPO/lab/aieval/run276.js" --root "$1" --model "$MODE" --out "$WORK/$2.json" 2>&1 | grep -v '^\[ai\]' | tail -2; }
echo "== 改前 $OLD"; run "$WORK/old" old "$OLD"
echo "== 现版 $(git rev-parse --short HEAD)"; run "$REPO" new "$(git rev-parse --short HEAD)"
