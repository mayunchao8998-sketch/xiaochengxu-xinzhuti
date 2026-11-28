#!/bin/bash
cd "$(dirname "$0")/.."
S=/private/tmp/claude-501/-Users-machao-Desktop--------/e47318dd-0247-4d9f-ae2f-eba74d8444b3/scratchpad
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for k in b a; do
  if [ $k = b ]; then root=$S/snap/miniprogram; else root=; fi
  node -e "const c=require('./flow99-盘螺按吨.js'); const one={...c, rows:[['','','w',[['wxtask#$k','']]]]}; require('fs').writeFileSync('pub99/one.js','module.exports='+JSON.stringify(one));"
  MP_ROOT=$root ISO_SPOT=1 REAL_ED=1 OVERLAY=pub99/ov.css node render2.js pub99/wx_$k.html ./pub99/one.js >/dev/null || echo "RENDER FAIL $k"
  "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=426,898 --virtual-time-budget=2500 --screenshot=$PWD/pub99/wx_$k.png file://$PWD/pub99/wx_$k.html >/dev/null 2>&1
done
