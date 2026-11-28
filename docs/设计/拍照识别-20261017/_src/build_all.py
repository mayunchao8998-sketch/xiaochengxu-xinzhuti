# -*- coding: utf-8 -*-
# 问044 第三次退补：改后＝改前同一份真渲染＋注入。python3 build_all.py → 写 问044-N.html/.png、检查结果 JSON
import io, os, json, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inj import *
from render import render
from PIL import Image
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(OUT, '_img'); os.makedirs(IMG, exist_ok=True)
NOANI = '<style>*{animation:none!important;transition:none!important}</style>'
def base_html(name):  # 改前：原 html 原样（只加关动画样式，保证截图稳定）
    fn = A + 'b_' + name + '.html'
    io.open(fn, 'w', encoding='utf-8').write(io.open(R + name + '.html', encoding='utf-8').read() + NOANI)
    return fn
CHK = {}
def rn(fn, png, w, minh, transp=False):
    i = render(fn, png, w, minh, transp=transp); return i
def pair_simple(no, bname, akey, w=750, minh=1000):
    b = rn(base_html(bname), IMG + '/%s_b.png' % no, w, minh)
    a = rn(build(akey, w), IMG + '/%s_a.png' % no, w, minh)
    return b, a
def with_sheet(no, bname, akey, w, H):
    # 详情卡 + 核对弹层（ai-confirm 真渲染）放进同一份 html，弹层自带暗遮罩
    cf = io.open(R + 'cf.html', encoding='utf-8').read()
    res = []
    for side, card_fn, sheet_key in (('b', base_html('detail'), None), ('a', build(akey, w), 'c3')):
        card = io.open(card_fn, encoding='utf-8').read()
        if sheet_key:
            sh = cf + CSS + PRE + SCN[sheet_key][1]
        else:
            sh = cf
        fn = A + 'ws_%s_%s.html' % (no, side)
        io.open(fn, 'w', encoding='utf-8').write(card + NOANI + sh)
        res.append(rn(fn, IMG + '/%s_%s.png' % (no, side), w, H))
    return res[0], res[1]
def merge(c, s):
    return {'sw': max(c['sw'], s['sw']), 'cw': c['cw'], 'ov': c['ov'] + s['ov'], 'ovl': c['ovl'] + s['ovl'], 'txt': c['txt'] + s['txt'], 'lab': c['lab'] + s['lab'], 'H': max(c['H'], s['H'])}
def run():
    R_ = {}
    R_['1'] = pair_simple('1', 'addf_a', 'a1', minh=1000)
    R_['9'] = pair_simple('9', 'addf_a', 'a9')
    R_['10'] = pair_simple('10', 'addf_a', 'a10')
    R_['11'] = pair_simple('11', 'addf_a', 'a11')
    R_['5'] = pair_simple('5', 'addf_b', 'a5')
    R_['2'] = pair_simple('2', 'detail', 'd2', minh=1520)
    R_['4'] = pair_simple('4', 'detailtip', 'd4', minh=1520)
    R_['6'] = pair_simple('6', 'detail', 'd6', minh=1520)
    R_['3'] = with_sheet('3', 'detail', 'd3', 750, 1520)
    R_['8'] = with_sheet('8', 'detail', 'd3', 640, 1400)
    R_['7'] = pair_simple('7', 'inv2', 'i7', minh=1700)
    return R_
if __name__ == '__main__':
    R_ = run()
    json.dump({k: [{x: v for x, v in s.items()} for s in p] for k, p in R_.items()}, io.open(A + 'checks.json', 'w', encoding='utf-8'), ensure_ascii=False)
    for k, (b, a) in R_.items():
        print(k, 'b', b['sw'], b['cw'], b['ov'], b['H'], '| a', a['sw'], a['cw'], a['ov'], a['H'])
