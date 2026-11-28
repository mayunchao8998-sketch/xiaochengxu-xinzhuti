# -*- coding: utf-8 -*-
import sys, hashlib, re; sys.path.insert(0, '.')
from build import *
from run23 import TEAL, AMBER  # noqa
from run23 import case
ICON40 = ICON = "content:'';position:absolute;z-index:-1;left:50%;top:50%;width:32px;height:40px;transform:translate(-50%,-50%);box-sizing:border-box;border:3px solid #1F5A5C;border-radius:8px;background:linear-gradient(#1F5A5C,#1F5A5C) 6px 8px/16px 3px no-repeat,linear-gradient(#1F5A5C,#1F5A5C) 6px 18px/10px 3px no-repeat;"
GLASS = 'box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.45);'
CSS_IH = '<style>.ihw{width:200px;height:200px;border-radius:20px;position:relative;isolation:isolate;overflow:hidden;background:%s;%s}.ihw::before{%s}.ihw .ihimg{width:100%%;height:100%%;border-radius:inherit;background:transparent}</style>' % (TEAL, GLASS, ICON40)
CSS_DET = ('<style>.cmslot.has{isolation:isolate;background:%s;%s}.cmslot.has::before{%s}.cmslot.has .cmimg{background:transparent}'
  '.trkb{isolation:isolate;border-radius:12px;background:%s;%s}.trkb::before{%s}.trkb .trkimg{background:transparent;box-shadow:none}'
  '.trkb:has(.phbad){background:none;box-shadow:none}.trkb:has(.phbad)::before{display:none}.trkimg.phbad{background:%s;color:#7A5A1E;%s}</style>') % (TEAL, GLASS, ICON40, TEAL, GLASS, ICON40, AMBER, GLASS)
def wrap_ih(s):
    return re.sub(r'(<img class="ihimg"[^>]*>)', r'<div class="ihw">\1</div>', s)
b = io.open(SP + 'main_ihs.html', encoding='utf-8').read(); a = wrap_ih(b)
b = put_photo(b, 'class="ihpics"', 2); a = put_photo(a, 'class="ihpics"', 2)   # 前两张到图，第三张仍在加载
io.open(SP + 'c4_b.html', 'w', encoding='utf-8').write(b); io.open(SP + 'c4_a.html', 'w', encoding='utf-8').write(a + CSS_IH)
sel = "document.querySelector('.ihpics')"
print(4, shot(SP + 'c4_b.html', sel, SP + 'c4_b.png', pad=40), shot(SP + 'c4_a.html', sel, SP + 'c4_a.png', pad=40))
b = io.open(SP + 'main_det.html', encoding='utf-8').read() + '<style>.cmtiles .cmtile+.cmtile{margin-left:0}</style>'; a = b + CSS_DET
for k in ('b', 'a'):
    t = b if k == 'b' else a
    t = put_photo(t, 'class="cmtiles"', 1); t = put_photo(t, 'class="trkw"', 1)
    io.open(SP + 'c5_%s.html' % k, 'w', encoding='utf-8').write(t)
sel = "{getBoundingClientRect:function(){var a=document.querySelector('.psub').getBoundingClientRect(),b=document.querySelector('.trkw').getBoundingClientRect();return {left:0,top:a.top,width:750,height:b.bottom-a.top}}}"
print(5, shot(SP + 'c5_b.html', sel, SP + 'c5_b.png', pad=8), shot(SP + 'c5_a.html', sel, SP + 'c5_a.png', pad=8))
