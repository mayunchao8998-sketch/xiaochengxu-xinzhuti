# -*- coding: utf-8 -*-
# 问088补 公共：输入栏合成终态（左「+」、文字区、上一问、麦克风、发送）与统一换名。
# 改前帧（标签含「改前」）仍画旧输入栏；其余帧画终态。nA_common、nB_ai 都引用本文件。
import sys, os
sys.dont_write_bytecode = True
OLD = '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261019-问088/_src'
if OLD not in sys.path: sys.path.insert(0, OLD)
import mF_common as _m
import lcommon as _lc
IBX_OLD = _m.IBX
_svg = _m.svg
PLUS_BTN = '<span class=snap>%s</span>' % _svg('M12 5v14M5 12h14', '#43464A', 22, 2)
_UP = _svg('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', '#43464A', 20, 2)
_lc.gen.CSS += '''
.ib3{gap:4px!important;padding:6px 4px!important}
.ib3 .tx3{min-width:0;padding:0 4px}
'''

def IBX(text=None, ph='发消息问我…', left=True, right='', send='arrow', multi=False, dis=False, mid=''):
    """终态输入栏；改前版用 IBX_OLD。mid 里含 tg cel 表示麦克风在录音态。"""
    rec = 'tg cel' in (mid or '')
    new_mid = '<span class=tg>%s</span>%s' % (_UP, _m.mic(rec))
    new_left = PLUS_BTN if left is True else left
    fin = IBX_OLD(text, ph, new_left, right, send, multi, dis, new_mid)
    old = IBX_OLD(text, ph, left, right, send, multi, dis, mid)
    return '\x01' + fin + '\x02' + old + '\x03'

def _res(s, old):
    if not isinstance(s, str) or '\x01' not in s: return s
    out = []; i = 0
    while True:
        a = s.find('\x01', i)
        if a < 0: out.append(s[i:]); break
        b = s.find('\x02', a); c = s.find('\x03', b)
        out.append(s[i:a]); out.append(s[b + 1:c] if old else s[a + 1:b]); i = c + 1
    return ''.join(out)

_FR0 = _lc.FR
def FR(lab, body, lite=False, ex=''):
    o = u'改前' in lab
    return _FR0(lab, _res(body, o), lite, _res(ex, o))

# 全目录统一去掉测试前缀 FAKE_（来源在只读的老公共件里，出图前统一替换）
import mshot as _ms
_S0 = _ms.shot
def _shot(html, name, w, h): return _S0(html.replace('FAKE_', ''), name, w, h)
_lc.shot = _shot; _lc.gen.shot = _shot
for _n in ('SHEET', 'build', 'three', 'G'):
    _f = getattr(_lc, _n, None)
    if hasattr(_f, '__globals__'): _f.__globals__['shot'] = _shot
