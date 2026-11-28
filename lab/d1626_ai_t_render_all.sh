#!/bin/bash
# E13补：把 render_out/ai_t/_data 下 JSON 展开并截图到 render_out/ai_t/<名>.png。可带一个名字通配（如 'res_*'）。
# 自起 headless Chrome（每张独立 user-data-dir，四路并行，单张 90 秒封顶，跑完自退）；不碰别的进程。
cd "$(dirname "$0")/.."
D=lab/render_out/ai_t; W=/tmp/ai_t_w; mkdir -p $W
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
LIST=""
for j in $D/_data/*.json; do n=$(basename "$j" .json)
  case "$n" in p23_*) continue;; esac   # p23_* 是 E13 旧样本（读失败壳），前图留在 前/；本轮用 p23n_*
  if [ -n "$1" ] && [[ "$n" != $1 ]]; then continue; fi
  node lab/e5b_expand.js "$j" $W/$n.html && sed -i '' 's#<canvas class="stockcv" data-wx="canvas">#<div class="stockcv"></div>#; s#</canvas>##g' $W/$n.html && LIST="$LIST $n"
done
shot() { n=$1; D=$2; W=$3; CH="$4"; perl -e 'alarm 90; exec @ARGV' "$CH" --headless=new --disable-gpu --user-data-dir=$W/ud_$n --hide-scrollbars --force-device-scale-factor=1 --window-size=750,${H:-2200} --virtual-time-budget=1500 --screenshot="$D/$n.png" "file://$W/$n.html" >/dev/null 2>&1; rm -rf $W/ud_$n; }
export -f shot
echo $LIST | tr ' ' '\n' | xargs -P 4 -I{} bash -c 'shot {} "'$D'" "'$W'" "'"$CH"'"'
