#!/bin/bash
# 逐帧单独出图（同一台渲染器、同一窗口大小），给像素比对用
R=$(dirname "$0"); cd "$R"; mkdir -p pub91
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
cat real.css > pub91/ov.css
cat >> pub91/ov.css <<'CSS'
body{padding:12px!important;margin:0;background:#000!important}
.x-rolehd,.x-cap,.x-intro{display:none!important}
.x-row{margin:0!important;justify-content:flex-start!important;display:block!important}
.x-row>div{margin:0 0 40px!important}
*{animation:none!important;transition:none!important}
CSS
for spec in "g1 customer#a" "g1 stock#a" "g2 customer#p" "g2 stock#p" "g4 customer#s1" "g4 stock#s1" "g4 customer#s2" "g4 stock#s2" "g3 stock#r" "k1 stock#k"; do
  set -- $spec; key=$1; pg=$2; out=pub91/${key}_${pg/\#/_}
  node -e "
const c=require('./flow91-复核C2第3块.js'); const row=c.rows.find(r=>r[2]==='$key');
const one={...c, rows:[[ '', '', '$key', [['$pg','']] ]]};
require('fs').writeFileSync('pub91/one.js','module.exports='+JSON.stringify(one));"
  ISO_SPOT=1 REAL_ED=1 OVERLAY=pub91/ov.css node render2.js $out.html ./pub91/one.js >/dev/null || echo "RENDER FAIL $spec"
  "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=426,898 --virtual-time-budget=2500 --screenshot=$PWD/$out.png file://$PWD/$out.html >/dev/null 2>&1
done
ls pub91/*.png
