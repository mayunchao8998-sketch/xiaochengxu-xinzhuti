# -*- coding: utf-8 -*-
# 主按钮与小胶囊 2 倍局部放大图（device-scale-factor=2），样式直接取 inj.py 的 CSS
import io, os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inj import CSS
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CH = '/Applications/Google Chrome.app/Contents/MacOS/Chrome'
CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
body = '''<body style="margin:0;background:linear-gradient(165deg,#F4F2EE,#EBE8E3 58%,#E2DED7);font-family:-apple-system,'PingFang SC',sans-serif;width:750px;height:520px;position:relative;color:#25272A">
<div style="padding:32px 32px 0;font-size:24px;font-weight:600">主按钮（青瓷渐变＋2px 青瓷描边）与次按钮（白玻璃）</div>
<div class="entry" style="margin-top:20px"><div class="bt m">拍照识别</div><div class="bt s">相册</div></div>
<div style="padding:32px 32px 0;font-size:24px;font-weight:600">状态胶囊</div>
<div style="display:flex;gap:12px;padding:20px 32px 0"><span class="pill ai">已识别 5</span><span class="pill low">待核对 4</span><span class="pill edit">已改 1</span><span class="pill miss">未识别 2</span></div>
<div style="padding:32px 32px 0;font-size:24px;font-weight:600">字段小标签</div>
<div style="display:flex;gap:12px;padding:20px 32px 0;position:relative;height:48px"><span class="itag ai" style="margin:0">识别</span><span class="itag low" style="margin:0">待核对</span><span class="itag edit" style="margin:0">识别 12.480</span><span class="itag miss" style="margin:0">未识别</span></div>
</body>'''
fn = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/zoom.html'
io.open(fn, 'w', encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8">' + CSS + '</head>' + body + '</html>')
png = os.path.join(OUT, '问044-12-主按钮与胶囊2倍放大.png')
subprocess.run([CH, '--headless=new', '--disable-gpu', '--user-data-dir=/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/ud2', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=750,520', '--virtual-time-budget=2000', '--screenshot=' + png, 'file://' + fn], capture_output=True, timeout=120)
print(png)
