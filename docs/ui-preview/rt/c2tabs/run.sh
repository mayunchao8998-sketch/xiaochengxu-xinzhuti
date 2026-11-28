#!/bin/bash
# C2 外壳交付第二道核（设计 09-24，审核派）：全岗位底栏各格「改前（C2 外壳落地前快照）/ 改后（当前树）」逐像素比。
# 帧取 pub100 已认的 123 帧里、页面是各岗位页签页的那些（看板、审批、提货、入库、流水、结算、计划、我的、现货、提计划、我的计划、提货任务）。
# 冻结三处（看板首屏、客户现货首屏、闻喜库页）的改前一律用审核认过的 pub100 改后图（同 pub101/watch.sh），必须 0 差。
# 只读代码；改前帧用 scratchpad/preC2_snapshot（15:3x，只有 pg-spot，没有别的模块、没有 add-tool / pickup-tool）。
cd "$(dirname "$0")/.."
PRE=/private/tmp/claude-501/-Users-machao-Desktop--------/e47318dd-0247-4d9f-ae2f-eba74d8444b3/scratchpad/preC2_snapshot/miniprogram
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
O=c2tabs; OUT=$O/report.txt; : > $OUT
FROZEN='^f(1|2|3|4|5|6|7|8|9|10|11|12|13|22|23|34|35|101|110|111|112)$'
TABPAGES='^(stock|planapprove|salesplan|settle|planexport|add|list|mine|customer|plan|myplan|wxtask)$'
awk -F'\t' -v T="$TABPAGES" '{split($4,a,"#"); if (a[1] ~ T) print}' pub100/done.txt > $O/frames.txt
: > $O/done.txt
while IFS=$'\t' read -r tag cfg key pg; do
  node -e "const c=require('./$cfg'); const one={...c, rows:[['','','$key',[['$pg','']]]]}; require('fs').writeFileSync('$O/one.js','module.exports='+JSON.stringify(one));" 2>/dev/null || { echo "$tag CFGFAIL" >> $OUT; continue; }
  for side in b a; do
    if [ $side = b ] && echo "$tag" | grep -qE "$FROZEN"; then cp pub100/${tag}_a.png $O/${tag}_b.png; continue; fi
    if [ $side = b ]; then R=$PRE; else R=; fi
    MP_ROOT=$R ISO_SPOT=1 REAL_ED=1 OVERLAY=pub100/ov.css node render2.js $O/${tag}_$side.html ./$O/one.js >/dev/null 2>&1 || echo "$tag RENDERFAIL $side" >> $OUT
    "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=426,898 --virtual-time-budget=2000 --screenshot=$PWD/$O/${tag}_$side.png file://$PWD/$O/${tag}_$side.html >/dev/null 2>&1
  done
  echo -e "$tag\t$cfg\t$key\t$pg" >> $O/done.txt
done < $O/frames.txt
(cd $O && python3 ../pub100/diffall.py 2>&1 | sed -E 's/ : / /' | while read -r l; do t=$(echo "$l" | awk '{print $1}'); if echo "$t" | grep -qE "$FROZEN"; then echo "[冻结] $l"; else echo "$l"; fi; done) >> $OUT
echo "帧数 $(wc -l < $O/done.txt | tr -d ' ')；冻结 0 差 $(grep -c '\[冻结\].*diffpx 0 ' $OUT)/$(grep -c '\[冻结\]' $OUT)；非冻结有差 $(grep -v '\[冻结\]' $OUT | grep 'diffpx' | grep -vc 'diffpx 0 ')" >> $OUT
