# -*- coding: utf-8 -*-
# 问029 追加：按钮文字对齐检查。每个按钮：文字中心与按钮中心水平偏差 <=4px、文字到左右边 >=16px。改前栏同样要过。
# 汇总所有帧的 .chk.json 的 align 列表（由 kshot.js 的 E5C_CHECK 写出）。
import json, glob, os
base = os.path.join(os.path.dirname(__file__), '..', '_tmp')
nB = nb = 0; cB = cb = 0; hitB = []; hitb = []
for f in sorted(glob.glob(base + '/s[1345]/*.png.chk.json')):
    d = json.load(open(f)); n = os.path.basename(f).replace('.png.chk.json', '')
    if '__before' in n: cb += d.get('alignChecked', 0); hitb += [(n, h) for h in d.get('align', [])]
    else: cB += d.get('alignChecked', 0); hitB += [(n, h) for h in d.get('align', [])]
for n, h in hitb: print('改前命中', n, h)
for n, h in hitB: print('青瓷命中', n, h)
print('检查按钮 改前 %d 个／青瓷 %d 个；不达标 改前 %d 条／青瓷 %d 条' % (cb, cB, len(hitb), len(hitB)))
