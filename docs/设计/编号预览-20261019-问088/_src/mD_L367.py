# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.vbar{display:flex;align-items:center;gap:8px;margin:0 16px}
.vbar .kb{flex:1;height:48px;border-radius:24px;font-size:16px}
.vbar .tg2{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(60,66,72,.14);flex-shrink:0}
.rec{position:absolute;left:50%;transform:translateX(-50%);bottom:260px;width:200px;padding:16px;border-radius:24px;text-align:center;z-index:6}
.wv{display:flex;align-items:center;justify-content:center;gap:4px;height:40px}.wv i{width:4px;border-radius:2px;background:#429296;display:block}
'''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
MIC = '<svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke="#1F5A5C" stroke-width=2 stroke-linecap=round stroke-linejoin=round><rect x=9 y=3 width=6 height=12 rx=3 /><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>'
KEY = '<svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=2 stroke-linecap=round stroke-linejoin=round><rect x=3 y=6 width=18 height=12 rx=3 /><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/></svg>'
def vb(txt='按住说话'): return '<div class=vbar><span class=tg2>%s</span><span class="kb f">%s</span></div>' % (KEY, txt)
def q(): return q4(QA['库管']) + '<div class=foot>内容由AI生成</div>'
def wave(): return '<div class=wv>%s</div>' % ''.join('<i style="height:%dpx"></i>' % h for h in [10, 18, 28, 16, 34, 22, 12, 26, 18, 8])
def a1(l): return TOP() + INB(role='库管'), ''
def a2(l): return TOP() + '<div style="position:absolute;left:0;right:0;bottom:130px">' + vb() + '</div>' + q(), ''
def a3(l): return TOP() + '<div class="rec g"><div class=wv style="margin-bottom:8px">%s</div><div style="font-size:18px;font-weight:700">0:04</div><div style="font-size:14px;margin-top:4px">松手结束</div></div>' % ''.join('<i style="height:%dpx"></i>' % h for h in [10, 18, 28, 16, 34, 22, 12, 26, 18, 8]) + '<div style="position:absolute;left:0;right:0;bottom:130px">' + vb('松手结束') + '</div>' + q(), ''
def a4(l): return TOP() + UM('三级螺纹 25 还剩几吨') + A('三级螺纹 25 现在这样：', cells3('86.400', '28.000', '58.400'), SCOPE) + INB(role='库管', left=''), ''
rws = [[mk('改前　输入栏没有按住说话', a1), mk('改后　切到语音：整条为「按住说话」', a2)],
       [mk('改后　按住时　显示录音时长，松手即结束', a3), mk('改后　松手后转成文字发出', a4)],
       [mk('改后 .lite 降级　按住说话', a2, True), mk('改后 .lite 降级　录音中', a3, True)]]
SH('L367-按住说话', 'L367 嘈杂厂区提供「按住说话」，松手即结束，不做停顿自动识别',
   '左改前、右改后；第二排为录音中与结果，第三排为 .lite。落在：库管、业务经理，问 AI 页输入栏。', rws)
