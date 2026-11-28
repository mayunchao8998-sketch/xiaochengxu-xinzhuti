# -*- coding: utf-8 -*-
import io
from nA_common import *
exec(io.open(OLD + '/mF_task.py', encoding='utf-8').read().split('def fr(')[0].replace('from mF_common import *', ''))
gen.CSS += '''
.srb{position:absolute;left:16px;right:16px;bottom:64px;min-height:56px;border-radius:20px;padding:12px 16px;display:flex;align-items:center;gap:12px;background:rgba(36,40,44,.8);backdrop-filter:blur(20px) saturate(1.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 12px 28px rgba(20,24,28,.28);color:#fff;font-size:14px;font-weight:600;line-height:1.4}
.srb.frag{font-weight:500;font-size:13px;gap:8px;flex-wrap:wrap}.srb.frag span{padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.14)}
.lite .srb{background:#2B2F33;backdrop-filter:none;box-shadow:none}
.foc{outline:2px solid #1F5A5C;outline-offset:-2px;border-radius:12px;padding:0 8px}
'''
SPK = svg('M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 010 6', '#fff', 18, 2)
def cap(t): return '<div class=srb><span style="flex-shrink:0;display:flex">%s</span>%s</div>' % (SPK, t)
def frag(parts): return '<div class="srb frag">%s</div>' % ''.join('<span>%s</span>' % p for p in parts)
def pg(fold, foc, focn=None):
    h = THEAD('任务中心') + tiles() + gh('该我办的', '2') + ('' if fold else card_plan()) + card_settle(fold)
    if foc == 'hdr': h = h.replace('<div class=hdr>', '<div class="hdr foc">', 1)
    if foc == 'item':
        k = 0
        out = ''
        for part in h.split('<div class=fl3>'):
            if k == 0: out += part
            else: out += ('<div class="fl3 foc">' if k == focn else '<div class=fl3>') + part
            k += 1
        h = out
    return h
rows = [
 [fr('L331 改前　读屏把清单读成碎片', pg(False, 'hdr'), False, frag(['清单', '已完成（项）', '3', '总数（项）', '5'])),
  fr('L331-1 改后　清单合成一句：共几项、已完成几项', pg(False, 'hdr'), False, cap('清单：共 5 项，已完成 3 项，已折叠'))],
 [fr('L331-2 改后　展开后逐项读：状态在前', pg(True, 'item', 1), False, cap('已完成：查库存，第 1 项，共 5 项')),
  fr('L331-3 改后　当前项读「进行中」', pg(True, 'item', 4), False, cap('进行中：生成出账稿，第 4 项，共 5 项'))],
 [fr('L331-1 .lite　清单合成一句', pg(False, 'hdr'), True, cap('清单：共 5 项，已完成 3 项，已折叠')),
  fr('L331-4 .lite　未开始项', pg(True, 'item', 5), True, cap('未开始：提交审批，第 5 项，共 5 项'))],
]
bld('L331-任务中心读屏', 'L331 任务中心读屏：清单合成一句，逐项先读状态', '开启读屏的领导、业务经理。落点：任务中心任务卡清单。底部深色条为读屏朗读内容示意。第三排为 .lite 降级。', rows)
