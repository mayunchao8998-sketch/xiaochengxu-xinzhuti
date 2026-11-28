# -*- coding: utf-8 -*-
# 问079：状态条缩略图 改前（灰块＋白线）与改后（照片缩略图／识别中青瓷图标块／失败琥珀图标块）2 倍局部对比
import io, os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inj import CSS, PRE
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OLD = '<style>.old{width:72px;height:88px;border-radius:16px;background:linear-gradient(135deg,#CFCABE,#A9A394);position:relative;overflow:hidden}.old i{position:absolute;left:0;right:0;top:46%;height:6px;background:rgba(255,255,255,.95);box-shadow:0 0 16px 4px rgba(92,170,172,.40)}.cell{display:flex;align-items:center;gap:20px}.lb{font-size:22px;font-weight:600;color:#25272A;margin:0 0 12px}</style>'
body = '''<body style="margin:0;background:linear-gradient(165deg,#F4F2EE,#EBE8E3 58%,#E2DED7);font-family:-apple-system,'PingFang SC',sans-serif;width:750px;height:480px;position:relative;color:#25272A">
<div id="r" style="padding:32px 32px 0;display:flex;gap:32px;flex-wrap:wrap"></div>
<script>
var R=document.getElementById("r");
function cell(l,h){var d=document.createElement("div");d.innerHTML='<div class="lb">'+l+'</div><div class="sbar" style="margin:0;padding:16px 20px;gap:16px;width:280px">'+h+'<div class="sbm"><div class="s1">'+l+'</div></div></div>';return d}
var c1=document.createElement("div");c1.innerHTML='<div class="lb">改前</div><div class="sbar" style="margin:0;padding:16px 20px;gap:16px;width:280px"><div class="old"><i></i></div><div class="sbm"><div class="s1">已回填</div></div></div>';R.appendChild(c1);
[["改后　有照片",thumb("ph"),"已回填"],["改后　识别中",thumb("rec"),"识别中"],["改后　识别失败",thumb("fail"),"只认出车牌"]].forEach(function(x){var d=document.createElement("div");d.innerHTML='<div class="lb">'+x[0]+'</div><div class="sbar" style="margin:0;padding:16px 20px;gap:16px;width:280px">'+x[1]+'<div class="sbm"><div class="s1">'+x[2]+'</div></div></div>';R.appendChild(d)});
</script></body>'''
fn = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/zoomt.html'
io.open(fn, 'w', encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8">' + CSS + OLD + '</head>' + PRE.replace('<script>','<script>',1) + body + '</html>')
png = os.path.join(OUT, '问079-状态条缩略图2倍对比.png')
subprocess.run([CH, '--headless=new', '--disable-gpu', '--user-data-dir=/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/ud3', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=750,480', '--virtual-time-budget=2000', '--screenshot=' + png, 'file://' + fn], capture_output=True, timeout=120)
print(png)
