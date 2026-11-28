# -*- coding: utf-8 -*-
# nB_ 公共：问 AI 会话类页面（沿用 mF_common 的样式与小函数，只读引用，不改原文件）
import sys, os
sys.dont_write_bytecode = True
OLD = '/Users/machao/Desktop/小程序-新主体/docs/设计/编号预览-20261019-问088/_src'
sys.path.insert(0, OLD)
from mF_common import *
from nA_ibx import *
HERE = os.path.dirname(os.path.abspath(__file__))
OUTB = os.path.abspath(os.path.join(HERE, '..'))
import subprocess, time

def bld(name, title, meta, rows, n=2):
    gen.OUT = OUTB
    for t in range(15):
        try:
            SHEET(name, title, meta, rows, n, OUTB, h=len(rows) * 890 + 130)
            break
        except subprocess.CalledProcessError:
            fp = os.path.join(OUTB, name + '.png')
            if os.path.exists(fp) and time.time() - os.path.getmtime(fp) < 40: break
            if t == 14: raise
            time.sleep(8)
    print(name, 'done')

def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
C1 = cells3('86.400', '28.000', '58.400')

# ---- 共用片段（对话页）----
A1 = A('三级螺纹 25 现在这样：', C1, SCOPE)
A2 = A('盘螺 8 现在这样：', cells3('32.600', '6.000', '26.600'), SCOPE)
def conv(n=2):
    s = TOP() + UM(Q) + A1
    if n > 1: s += UM('盘螺 8 还剩几吨') + A2
    return s
def opr(t, cel=False, tag=''):
    return '<div class="opr%s"><span>%s</span>%s</div>' % (' on' if cel else '', t, ('<span class=tg2>%s</span>' % tag) if tag else '')
def tip(t, warn=False):
    return '<div style="margin:12px 16px 0;padding:10px 14px;border-radius:16px;font-size:13px;color:%s;background:%s;box-shadow:inset 0 0 0 1px rgba(255,255,255,.7)">%s</div>' % ('#4A4E54', 'linear-gradient(158deg,rgba(214,160,92,.22),rgba(255,255,255,.5))' if warn else 'rgba(255,255,255,.55)', t)
def mark(t):
    ln = '<i style="flex:1;height:1px;background:rgba(66,146,150,.35)"></i>'
    return '<div style="display:flex;align-items:center;gap:12px;margin:16px 16px 0">%s%s%s</div>' % (ln, pc(t, 'cel'), ln)
UP = svg('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', '#43464A', 20, 2)
def upbtn(): return '<span class=tg>%s</span>' % UP
