#!/bin/bash
# 改前（02:32 镜像）/ 改后（当前代码）逐帧出图 + 逐像素比（设计 09-24）
cd "$(dirname "$0")/.."
MIR=/private/tmp/claude-501/-Users-machao-Desktop--------/e47318dd-0247-4d9f-ae2f-eba74d8444b3/scratchpad/mirror/miniprogram
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
: > pub100/list.txt
for cfg in flow91-复核C2第3块.js flow9.js flow80-复核第二批.js flow85-复核第三批.js flow89-复核第四批.js; do
  node -e "const c=require('./$cfg'); for (const r of c.rows) for (const f of r[3]) console.log('$cfg\t'+r[2]+'\t'+f[0]);" >> pub100/list.txt 2>/dev/null
done
i=0
while IFS=$'\t' read -r cfg key pg; do
  i=$((i+1)); tag=f$i
  node -e "const c=require('./$cfg'); const one={...c, rows:[['','','$key',[['$pg','']]]]}; require('fs').writeFileSync('pub100/one.js','module.exports='+JSON.stringify(one));" 2>/dev/null || { echo "$tag CFGFAIL $cfg $pg"; continue; }
  for side in b a; do
    if [ $side = b ]; then R=$MIR; else R=; fi
    MP_ROOT=$R ISO_SPOT=1 REAL_ED=1 OVERLAY=pub100/ov.css node render2.js pub100/${tag}_$side.html ./pub100/one.js >/dev/null 2>&1 || echo "$tag RENDERFAIL $side $cfg $pg"
    "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=426,898 --virtual-time-budget=2000 --screenshot=$PWD/pub100/${tag}_$side.png file://$PWD/pub100/${tag}_$side.html >/dev/null 2>&1
  done
  echo -e "$tag\t$cfg\t$key\t$pg" >> pub100/done.txt
done < pub100/list.txt
