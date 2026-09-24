#!/bin/bash
R=$(dirname "$0"); cd "$R"
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
cat real.css > pub/ov.css
cat >> pub/ov.css <<'CSS'
body{padding:12px!important;margin:0;background:#000!important}
.x-rolehd,.x-cap,.x-intro{display:none!important}
.x-row{margin:0!important;justify-content:flex-start!important;display:block!important}
.x-row>div{margin:0 0 40px!important}
.x-phone .mp .xm{display:inline-block;width:3.2em;height:.9em;border-radius:.45em;background:#DCD6CC;vertical-align:-.05em}
.x-phone .mp .rig .arm{animation:none!important;transform:rotate(-80deg)!important}
.x-phone .mp .rig .bd,.x-phone .mp .rig .hd,.x-phone .mp .rig .lid{animation:none!important}
.x-phone .mp .halo{animation:none!important}
.x-phone .pg-aiask .inp{display:flex!important;align-items:center}
.x-phone .pg-aiask .foot{bottom:26px!important}
.x-phone .pg-report .card,.x-phone .pg-report .sec{display:none!important}
CSS
for spec in "guest aiask#w" "guest aiask#c" "wenxi wxtask" "keeper detail" "keeper stock" "boss report" "boss planapprove" "sales profit"; do
  set -- $spec; role=$1; pg=$2; out=pub/${role}_${pg/\#/_}
  node -e "
const c=require('./pubcfg.js'); const rows=[['','','$role',[['$pg','']]]];
module.exports=0; require('fs').writeFileSync('pub/one.js','module.exports='+JSON.stringify({...c, rows}));" 
  ROLE=$role OVERLAY=pub/ov.css node render2.js $out.html ./pub/one.js >/dev/null
  sed -i '' 's#@@M#<span class="xm"></span>#g' $out.html
  "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=3 --window-size=426,898 --virtual-time-budget=2500 --screenshot=$PWD/$out.png file://$PWD/$out.html >/dev/null 2>&1
done
ls pub/*.png
