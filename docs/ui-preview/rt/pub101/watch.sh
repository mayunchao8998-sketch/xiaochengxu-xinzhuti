#!/bin/bash
# C2 批盯改：每 30 分钟对「上一次快照 → 现在」改过的页面出改前 / 改后图、逐像素比（设计 09-24，审核派）
# 盯三件：① 冻结三处（看板首屏、客户现货首屏、闻喜库页）0 差；② 新加的字里有没有说明性灰字；③ 标题、返回落点（对导航地图）
cd "$(dirname "$0")/.."
P=/Users/machao/Desktop/小程序-新主体
S=/private/tmp/claude-501/-Users-machao-Desktop--------/e47318dd-0247-4d9f-ae2f-eba74d8444b3/scratchpad/watch
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p $S; OUT=pub101/report.txt; : > $OUT
if [ ! -d $S/base/miniprogram ]; then mkdir -p $S/base && cp -R $P/miniprogram $S/base/ && echo "BASELINE 新取 $(date +%H:%M)" >> $OUT; exit 0; fi
BASE=$S/base/miniprogram
# 1 改了哪些文件
diff -rq $BASE $P/miniprogram 2>/dev/null | grep -v '\.bak' | sed -E "s#^Files $BASE/([^ ]+) and .*#M \1#; s#^Only in $P/miniprogram/?([^:]*): (.*)#A \1/\2#; s#^Only in $BASE/?([^:]*): (.*)#D \1/\2#" > $S/changed.txt
echo "== 改动文件 $(wc -l < $S/changed.txt | tr -d ' ') 个（$(date +%H:%M)）" >> $OUT; cat $S/changed.txt >> $OUT
[ -s $S/changed.txt ] || { echo "无改动" >> $OUT; exit 0; }
# 2 冻结三处 + 改动页的帧
FROZEN='^f(1|2|3|4|5|6|7|8|9|10|11|12|13|22|23|34|35|101|110|111|112)$'   # 09-24 修：awk 不认 \b，原来一帧冻结帧都没挑出来
PAGES=$(sed -E 's#^[MAD] ##' $S/changed.txt | grep -oE '^(pages|components)/[^/]+' | sed -E 's#^pages/##; s#^components/pg-spot#customer#; s#^components/#cmp:#' | sort -u)
awk -F'\t' -v F="$FROZEN" '$1 ~ F' pub100/done.txt > $S/frames.txt
for p in $PAGES; do awk -F'\t' -v p="$p" '{split($4,a,"#"); if (a[1]==p) print}' pub100/done.txt >> $S/frames.txt; done
sort -u $S/frames.txt -o $S/frames.txt
: > pub101/done.txt
while IFS=$'\t' read -r tag cfg key pg; do
  node -e "const c=require('./$cfg'); const one={...c, rows:[['','','$key',[['$pg','']]]]}; require('fs').writeFileSync('pub101/one.js','module.exports='+JSON.stringify(one));" 2>/dev/null || { echo "$tag CFGFAIL" >> $OUT; continue; }
  for side in b a; do
    if [ $side = b ]; then R=$BASE; else R=; fi
    # 冻结帧的「改前」一律用审核认过的 123 帧改后图（pub100），不跟着快照滚——冻结是对认过的样子 0 差
    if [ $side = b ] && echo "$tag" | grep -qE "$FROZEN"; then cp pub100/${tag}_a.png pub101/${tag}_b.png; continue; fi
    MP_ROOT=$R ISO_SPOT=1 REAL_ED=1 OVERLAY=pub100/ov.css node render2.js pub101/${tag}_$side.html ./pub101/one.js >/dev/null 2>&1 || echo "$tag RENDERFAIL $side" >> $OUT
    "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=426,898 --virtual-time-budget=2000 --screenshot=$PWD/pub101/${tag}_$side.png file://$PWD/pub101/${tag}_$side.html >/dev/null 2>&1
  done
  echo -e "$tag\t$cfg\t$key\t$pg" >> pub101/done.txt
done < $S/frames.txt
echo "== 逐像素（冻结帧必须 0）" >> $OUT
(cd pub101 && python3 ../pub100/diffall.py 2>&1 | sed -E 's/ : / /' | while read -r l; do t=$(echo "$l" | awk '{print $1}'); if echo "${t%_b}" | grep -qE "$FROZEN"; then echo "[冻结] $l"; else echo "[改动] $l"; fi; done) >> $OUT
# 3 新加的字（wxml 文本、js 弹窗 / toast / 标题）
echo "== 新加的字（看有没有说明性灰字）" >> $OUT
grep -E '^[MA] ' $S/changed.txt | sed -E 's#^[MA] ##' | grep -E '\.(wxml|js)$' | while read -r f; do
  if [ -f $BASE/$f ]; then diff $BASE/$f $P/miniprogram/$f; else sed 's/^/> /' $P/miniprogram/$f; fi | grep '^>' | grep -vE '^>\s*(//|<!--|\*)' | grep -oE "[>'\"\`][^<>'\"\`]*[一-龥][^<>'\"\`]*" | sed "s#^.#$f: #" 
done | sort -u >> $OUT
# 4 标题、返回、跳转
echo "== 标题 / 返回 / 跳转（新加或改的行）" >> $OUT
grep -E '^[MA] ' $S/changed.txt | sed -E 's#^[MA] ##' | grep -E '\.(js|json)$' | while read -r f; do
  if [ -f $BASE/$f ]; then diff $BASE/$f $P/miniprogram/$f; else sed 's/^/> /' $P/miniprogram/$f; fi | grep '^>' | grep -E 'navigationBarTitleText|setNavigationBarTitle|navigateBack|reLaunch|switchTab|redirectTo|navigateTo|goTab' | sed "s#^> *#$f: #" | cut -c1-220
done >> $OUT
# 5 往前滚快照
rm -rf $S/base_prev; mv $S/base $S/base_prev; mkdir -p $S/base && cp -R $P/miniprogram $S/base/
