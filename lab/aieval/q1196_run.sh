#!/bin/bash
# -*- coding: utf-8 -*-
# 问1196-04「慢／超时」那一格同卷真调：基线（问904 动手前）／问904 之后 A 批前／现版，同卷（只含慢题 10 道）、同模型、程序判分，出耗时与对错矩阵。
#   用法：真调  export CLOUDBASE_ENV_ID=… CLOUDBASE_API_KEY=…  再  [Q1196_REP=3] bash lab/aieval/q1196_run.sh
#         空跑  bash lab/aieval/q1196_run.sh --stub     （假模型，走完整流程，不要环境变量）
#   版本：Q1196_BASE 默认 c5137a3b8^（问904 首个提交的上一个）；Q1196_PRE 默认 424884cf5（问1196-01 A 批第一个提交的上一个）；现版＝本克隆 HEAD。
#   Q1196_REP＝每版重复跑几遍（默认 1，真调建议 3，抹平耗时抖动）。钥匙只从环境变量取，不打印不落盘；每次调用限时 60 秒，每遍限时 20 分钟。
#   不封存任何指纹、不写描述变更记录；工作目录用完即清。
set -u
MODE=hunyuan; [ "${1:-}" = "--stub" ] && MODE=stub
if [ "$MODE" = hunyuan ]; then
  [ -n "${CLOUDBASE_ENV_ID:-}" ] && [ -n "${CLOUDBASE_API_KEY:-}" ] || { echo "缺环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY，退出（不会提示输入）" >&2; exit 2; }
fi
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO" || exit 2
BASE=${Q1196_BASE:-$(git rev-parse --short c5137a3b8^ 2>/dev/null)}; PRE=${Q1196_PRE:-424884cf5}; NEW=$(git rev-parse --short HEAD)
REP=${Q1196_REP:-1}; case "$REP" in ''|*[!0-9]*) echo "Q1196_REP 须为正整数" >&2; exit 2;; esac; [ "$REP" -ge 1 ] || { echo "Q1196_REP 须为正整数" >&2; exit 2; }
for s in "$BASE" "$PRE"; do git cat-file -e "$s^{commit}" 2>/dev/null || { echo "找不到提交 $s" >&2; exit 2; }; done
[ -z "$(git status --porcelain -- cloudfunctions/ai cloudfunctions/aitrade lab/aieval)" ] || { echo "cloudfunctions／lab/aieval 有未提交改动，先提交再跑（版本必须对应提交）" >&2; exit 2; }
OUTD="$REPO/lab/aieval/out"; mkdir -p "$OUTD"; WORK=$(mktemp -d /private/tmp/q1196.XXXXXX)
_fail=0; _clean() { [ "$_fail" = 1 ] && cp "$WORK"/*.log "$OUTD"/ 2>/dev/null; rm -rf "$WORK"; }
trap _clean EXIT; trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 142' ALRM; trap 'exit 129' HUP
export UNITSTOCK_LEGACY_NEW=1
for v in base:$BASE pre:$PRE; do n=${v%%:*}; s=${v#*:}; mkdir -p "$WORK/$n"; git archive "$s" | tar -x -C "$WORK/$n" || { echo "git archive $s 失败" >&2; exit 2; }
  for d in lab/node_modules lab/vendor/node_modules; do [ -e "$WORK/$n/$d" ] || { [ -e "$REPO/$d" ] && mkdir -p "$WORK/$n/$(dirname $d)" && ln -s "$REPO/$d" "$WORK/$n/$d"; }; done; done
node lab/aieval/tools/q1196_matrix.js --make-paper "$WORK/slow.json" || exit 2
PAPER_REL=$(python3 -c 'import os,sys;print(os.path.relpath(sys.argv[1],sys.argv[2]))' "$WORK/slow.json" "$REPO/lab/aieval")   # run276 的 --paper 相对 lab/aieval 解析
run() {  # $1 根 $2 标签 $3 版本号
  RUN276_HEAD="$3" perl -e 'alarm 1200; exec @ARGV' node "$REPO/lab/aieval/run276.js" --root "$1" --model "$MODE" --paper "$PAPER_REL" --out "$WORK/$2.json" 2>&1 | grep -v '^\[ai\]' | tee "$WORK/$2.log" | tail -2
}
LB=""; LP=""; LN=""
for i in $(seq 1 "$REP"); do
  echo "== 基线 $BASE 第 $i 遍"; run "$WORK/base" "base$i" "$BASE"; LB="$LB,$WORK/base$i.json"
  echo "== 问904后A批前 $PRE 第 $i 遍"; run "$WORK/pre" "pre$i" "$PRE"; LP="$LP,$WORK/pre$i.json"
  echo "== 现版 $NEW 第 $i 遍"; run "$REPO" "new$i" "$NEW"; LN="$LN,$WORK/new$i.json"
done
for f in $(echo "$LB$LP$LN" | tr ',' ' '); do [ -s "$f" ] || { _fail=1; echo "$(basename $f) 没跑出结果，日志已拷到 $OUTD/" >&2; exit 3; }; done
# 问1196-04：真调闸——任一遍有调用失败（401／超时等）或没有逐次证据就整轮作废，不出矩阵（此前钥匙过期全 401，却照常出了毫秒级读数）；逐题证据副本留 out 供审核核
if [ "$MODE" = hunyuan ]; then
  for f in $(echo "$LB$LP$LN" | tr ',' ' '); do
    node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const bad=r.tot["调用失败"]||0;const ev=r.rows.reduce((a,x)=>a+((x.evid||[]).length),0);if(bad>0||ev===0){console.error(process.argv[1].split("/").pop()+" 真调不成立：调用失败 "+bad+"，逐次证据 "+ev+" 条，失败类型 "+JSON.stringify(r.tot["失败类型"]));process.exit(1)}' "$f" || { _fail=1; cp "$WORK"/*.log "$OUTD"/ 2>/dev/null; exit 5; }
  done
  mkdir -p "$OUTD/q1196-evid"; cp $(echo "$LB$LP$LN" | tr ',' ' ') "$OUTD/q1196-evid/" 2>/dev/null
fi
node lab/aieval/tools/q1196_matrix.js --base "${LB#,}" --pre "${LP#,}" --new "${LN#,}" --model "$MODE" --out "$OUTD/q1196-$MODE" || { _fail=1; exit 4; }
echo "落盘：lab/aieval/out/q1196-$MODE/q1196-慢超时矩阵.json（未封存任何指纹）"
