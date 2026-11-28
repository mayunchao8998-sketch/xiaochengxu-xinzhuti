#!/bin/bash
# -*- coding: utf-8 -*-
# 问1166-03 描述变更闸回考：三版（改前 c67c49301／只去 getCoilDiff／最终 HEAD）同卷 paper276、同模型、程序判分，
#   出两份矩阵（tool:getCoilDiff、guide）→ 写 描述变更记录.json → 封 描述指纹（中间版→最终版）→ guidewatch --seal。
#   用法：真调  export CLOUDBASE_ENV_ID=… CLOUDBASE_API_KEY=…  再  bash lab/aieval/q1166_run.sh
#         空跑  bash lab/aieval/q1166_run.sh --stub     （假模型，副本里走完整流程，不碰已封存文件，不要环境变量）
#   钥匙只从环境变量取，不打印、不落盘；缺则报错退出。每次调用限时 60 秒，每版整体限时 40 分钟；工作目录用完即清。
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
if [ "$MODE" = hunyuan ]; then
  [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY，退出（不会提示输入）" >&2; exit 2; }
fi
OLD=${Q1166_OLD:-c67c49301}
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
MID=$(git log --grep="磅差工具退出工具列表" --format=%H -1); [ -n "$MID" ] || { echo "找不到中间版提交" >&2; exit 2; }; NEWSHA=$(git rev-parse --short HEAD)
[ -z "$(git status --porcelain -- cloudfunctions/ai cloudfunctions/aitrade lab/aieval)" ] || { echo "cloudfunctions／lab/aieval 有未提交改动，先提交再跑（三版必须对应提交）" >&2; exit 2; }
OUTD="$REPO/lab/aieval/out"; mkdir -p "$OUTD"; WORK=$(mktemp -d /private/tmp/q1166.XXXXXX)
_fail=0; _clean() { [ "$_fail" = 1 ] && cp "$WORK"/*.log "$OUTD"/ 2>/dev/null; rm -rf "$WORK"; }
trap _clean EXIT; trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 142' ALRM; trap 'exit 129' HUP
export UNITSTOCK_LEGACY_NEW=1
for v in old:$OLD mid:$MID; do n=${v%%:*}; s=${v#*:}; mkdir -p "$WORK/$n"; git archive "$s" | tar -x -C "$WORK/$n" || { echo "git archive $s 失败" >&2; exit 2; }
  for d in lab/node_modules lab/vendor/node_modules; do [ -e "$WORK/$n/$d" ] || { [ -e "$REPO/$d" ] && mkdir -p "$WORK/$n/$(dirname $d)" && ln -s "$REPO/$d" "$WORK/$n/$d"; }; done; done
run() {  # $1 根 $2 标签 $3 版本号
  RUN276_HEAD="$3" perl -e 'alarm 2400; exec @ARGV' node "$REPO/lab/aieval/run276.js" --root "$1" --model "$MODE" --out "$WORK/$2.json" 2>&1 | grep -v '^\[ai\]' | tee "$WORK/$2.log" | tail -2
}
echo "== 改前 $OLD"; run "$WORK/old" old "$OLD"
echo "== 中间版（只去 getCoilDiff）${MID:0:9}"; run "$WORK/mid" mid "${MID:0:9}"
echo "== 最终 $NEWSHA"; run "$REPO" new "$NEWSHA"
for f in old mid new; do [ -s "$WORK/$f.json" ] || { _fail=1; echo "$f 没跑出结果，日志已拷到 $OUTD/" >&2; exit 3; }; done
DRY=""; [ "$MODE" = stub ] && DRY="--dry"
node lab/aieval/tools/q1166_matrix.js --old "$WORK/old.json" --mid "$WORK/mid.json" --new "$WORK/new.json" --old-dir "$WORK/old/cloudfunctions/ai" --mid-dir "$WORK/mid/cloudfunctions/ai" --model "$MODE" $DRY || { _fail=1; exit 4; }
cp "$WORK/old.json" "$OUTD/q1166-$MODE-old.json"; cp "$WORK/mid.json" "$OUTD/q1166-$MODE-mid.json"; cp "$WORK/new.json" "$OUTD/q1166-$MODE-new.json"
if [ "$MODE" = hunyuan ]; then
  node lab/aieval/tools/descwatch.js --seal | tail -1 || exit 5   # 最终版（guide 一项）已在脚本里记过，这里再过一遍闸并封
  node lab/aieval/tools/guidewatch.js --seal | tail -1 || exit 5
  node lab/aieval/tools/descwatch.js | tail -1
else echo "空跑：未执行 descwatch／guidewatch 的 --seal（真跑才封）"; fi
echo "落盘：lab/aieval/out/q1166-$MODE-{old,mid,new}.json；矩阵在 lab/aieval/矩阵前后差/（空跑在 lab/aieval/out/q1166-dry/）"
