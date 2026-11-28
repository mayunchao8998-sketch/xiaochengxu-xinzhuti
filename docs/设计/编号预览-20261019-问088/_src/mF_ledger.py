# -*- coding: utf-8 -*-
from mF_common import *
gen.CSS += '''
.lbk{margin:12px 16px 0;padding:12px 16px}
.lbk .gt{display:flex;align-items:center;gap:8px;min-height:32px}.lbk .gk{font-size:14px;font-weight:700}.lbk .gt .bdg,.lbk .gt .shs{margin-left:auto}
.lbk .shs{font-size:12px;color:#5C78A8}
.lbk .ln{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;border-top:.5px solid rgba(60,66,72,.12)}.lbk .ln .a{margin-left:auto;font-weight:700;color:#8A4A42;font-variant-numeric:tabular-nums}.lbk .ln small{display:block;font-size:11px;color:#8A8F96;margin-top:2px}
.hdai{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;font-size:11px;font-weight:600;color:#5C78A8;background:rgba(92,120,168,.14);margin-left:8px}
.lacts{display:flex;gap:8px;margin:16px 16px 0;justify-content:flex-end}
.lacts .pc{height:44px;border-radius:22px;padding:0 20px;font-size:14px}
.cmt{display:flex;gap:12px;padding:8px 0}.cmt+.cmt{border-top:.5px solid rgba(60,66,72,.12)}
.cmt .av{width:32px;height:32px;border-radius:50%;flex-shrink:0;background:linear-gradient(135deg,#B9C3D6,#8E9BB4);display:flex;align-items:center;justify-content:center;font-size:13px;color:#fff;font-weight:700}
.cmt .av.ai{background:linear-gradient(135deg,rgba(92,170,172,.55),rgba(66,146,150,.3));color:#1F5A5C}.cmt .av.b{background:linear-gradient(135deg,#D8CDB6,#B3A483)}
.cmt .mn{flex:1;min-width:0}.cmt .nm{font-size:13px;font-weight:700;display:flex;align-items:center;gap:8px}.cmt .nm small{font-weight:400;color:#8A8F96;font-size:11px}
.cmt .tx{font-size:14px;margin-top:4px;line-height:1.5}.cmt .pr{display:flex;gap:8px;margin-top:8px}.cmt .pr .pc{height:32px}
.cmt .c3x{display:flex;margin-top:8px}.cmt .c3x>div{flex:1;text-align:center}.cmt .c3x>div+div{border-left:.5px solid rgba(60,66,72,.16)}.cmt .c3x .k{font-size:11px;color:#5F6368}.cmt .c3x .v{font-size:15px;font-weight:700;margin-top:2px;white-space:nowrap;font-variant-numeric:tabular-nums}
.cin{display:flex;align-items:center;gap:8px;margin-top:8px}.cin .f{flex:1;height:44px;border-radius:22px;padding:0 16px;display:flex;align-items:center;font-size:14px;color:#25272A;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.12)}
.cin .f.phx{color:#80848A}.lite .cin .f{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.2)}
.shd.tall{max-height:640px}
'''
def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
def tagc(t, c='#1F5A5C'): return '<span class=tag3>%s</span>' % t
def page(ver=False, share=False, cmt=False, n2=2):
    hd = '<div class=hd3x><span class=bk>%s</span><b>出账稿</b><span class=hdai>AI 整理</span></div>' % svg('M15 5l-7 7 7 7', '#43464A', 20, 2)
    cells = GRID([('销售额（万元）', '386.420'), ('毛利（万元）', '18.760'), ('库存货值（万元）', '241.350')])
    b1 = '<div class="lbk gl"><div class=gt><span class=gk>出账稿 2026 年 9 月</span>%s<span class=shs>出处 ›</span></div>%s</div>' % ('<span class=bdg style="margin-left:0">第 3 版</span>' if ver else '', cells)
    bd = lambda n: '<span class=bdg>批注 %d</span>' % n if cmt else ''
    b2 = '<div class="lbk gl"><div class=gt><span class=gk>亏损单 2 张</span>%s</div><div class=ln><div style="flex:1">JH-1012-03　某某钢构<small>售价低于账面成本层</small></div><span class=a>-0.040 万元</span></div><div class=ln><div style="flex:1">JH-1009-07　某某建工<small>售价低于账面成本层</small></div><span class=a>-0.180 万元</span></div></div>' % bd(n2)
    b3 = '<div class="lbk gl"><div class=gt><span class=gk>跌价风险</span>%s</div><div class=ln><div style="flex:1">盘螺 8　账面高于市价</div><span class=a>-1.260 万元</span></div></div>' % bd(1)
    b4 = '<div class="lbk gl"><div class=gt><span class=gk>已出库未开票</span></div>%s</div>' % GRID([('张数（张）', '7'), ('吨数（吨）', '96.500'), ('金额（万元）', '37.442')])
    acts_ = pc('复制') + pc('导出') + (pc('分享', 'cel') if share else '')
    return hd + b1 + b2 + b3 + b4 + '<div class=lacts>%s</div>' % acts_

def vrow(n, t, on, tag=''):
    return '<div class="opr%s"><span class="rad%s"></span><div style="flex:1"><div>%s</div><div style="font-size:11px;font-weight:400;color:#8A8F96;margin-top:2px">%s 封存</div></div>%s</div>' % (' on' if on else '', ' on' if on else '', n, t, '<span class=tag3>%s</span>' % tag if tag else '')
BTN = '<div class=sb2 style="margin-top:16px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%%,rgba(66,146,150,.17) 52%%,rgba(255,255,255,.40) 100%%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22)">%s</div>'
def sheet390(sel=1, latest=False):
    v = vrow('第 3 版', '10-18 17:40', latest or sel == 0, '最新') + vrow('第 2 版', '10-12 09:15', (not latest) and sel == 1) + vrow('第 1 版', '10-05 18:02', (not latest) and sel == 2)
    if latest: v = v.replace('class="opr"', 'class="opr dm"')
    sw = '<div class=opr><span>始终分享最新</span><span class="swc%s"></span></div>' % ('' if latest else ' off')
    return SH('分享出账稿', v + sw + BTN % '分享')
rows = [
 [fr('L390 改前　出账稿底部只有「复制｜导出」', page()), fr('L390-1 改后　首块标题行多版本号，底部多「分享」', page(True, True))],
 [fr('L390-2 点「分享」：逐版选，选中第 2 版', page(True, True), False, sheet390(1)), fr('L390-3 打开「始终分享最新」：版本置灰，跟随第 3 版', page(True, True), False, sheet390(0, True))],
 [fr('L390-1 .lite　版本号与分享胶囊', page(True, True), True), fr('L390-2 .lite　分享半屏', page(True, True), True, sheet390(1))],
]
build('L390-文稿版本分享', 'L390 文稿每次封存是一个版本，分享时可选哪一版或「始终分享最新」', '公司领导的出账稿页（周报同一做法）。第三排为 .lite 降级。', rows)

# ---- L391 评论线程 ----
def cm(av, nm, tm, tx, pr='', extra='', cls=''):
    return '<div class=cmt><span class="av %s">%s</span><div class=mn><div class=nm>%s<small>%s</small></div><div class=tx>%s</div>%s%s</div></div>' % (cls, av, nm, tm, tx, extra, '<div class=pr>%s</div>' % pr if pr else '')
def sheet391(state):
    c1 = cm('马', 'FAKE_马总', '10-18 09:12', 'JH-1012-03 为什么低于成本层', pc('回复') + (pc('已交给 AI', 'dim') if state in ('ai',) else pc('交给 AI', 'cel')))
    c2 = cm('王', 'FAKE_小王', '10-18 09:30', '已核对，是让价 10 元每吨', pc('回复'), '', 'b')
    c3 = ''
    if state == 'ai':
        c3 = cm('AI', 'AI 回应', '10-18 09:31', '按账面成本层核对：', '', '<div class=c3x><div><div class=k>售价（元/吨）</div><div class=v>4,000.00</div></div><div><div class=k>成本层（元/吨）</div><div class=v>4,010.00</div></div><div><div class=k>差额（元/吨）</div><div class=v>-10.00</div></div></div>', 'ai')
    inp = '<div class=cin><div class="f phx">写批注</div>%s</div>' % pc('发送', 'cel')
    return SH('亏损单 批注 3 条' if state == 'ai' else '亏损单 批注 2 条', c1 + c2 + c3 + inp)
rows = [
 [fr('L391 改前　稿件上没有批注入口', page()), fr('L391-1 改后　各块标题行多「批注 N」胶囊', page(cmt=True))],
 [fr('L391-2 点「批注 2」：人的回复由人处理，每条旁有「交给 AI」', page(cmt=True), False, sheet391('human')), fr('L391-3 点「交给 AI」后：AI 只回应这一条，其余仍是人', page(cmt=True, n2=3), False, sheet391('ai'))],
 [fr('L391-1 .lite　批注胶囊', page(cmt=True), True), fr('L391-3 .lite　批注半屏', page(cmt=True, n2=3), True, sheet391('ai'))],
]
build('L391-批注线程交给AI', 'L391 稿件批注线程：点了「交给 AI」才由 AI 回应，其余由人处理', '公司领导的出账稿页（周报批注同一半屏）。第三排为 .lite 降级。', rows)
