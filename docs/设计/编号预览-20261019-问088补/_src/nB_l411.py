# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_pg import *
gen.CSS += '''
.tbs{display:flex;gap:4px;margin:12px 16px 0;height:44px;padding:4px;border-radius:22px;background:rgba(255,255,255,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 0 0 .5px rgba(60,50,40,.08)}
.tbs div{flex:1;display:flex;align-items:center;justify-content:center;border-radius:18px;font-size:14px;color:#5F6368}
.tbs div.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17) 52%,rgba(255,255,255,.4));box-shadow:inset 0 2px 0 rgba(255,255,255,.6)}
.lite .tbs{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .tbs div.on{background:#CDE5E4}
.dcard{margin:12px 16px 0;padding:16px}
.dcard .rh{display:flex;align-items:center;gap:8px}.dcard .rh b{flex:1;font-size:15px}
.dcard .rs{font-size:13px;color:#25272A;margin-top:8px}.dcard .rt2{font-size:12px;color:#5F6368;margin-top:4px}
.aib{margin-top:12px;padding:12px;border-radius:16px;background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(66,146,150,.10) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(66,146,150,.28)}
.aib .t1{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#1F5A5C}.aib .t1 span{margin-left:auto}
.aib .cells2{background:none;box-shadow:none;border-radius:0;margin-top:8px}
.aib .dq{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px;color:#25272A}.aib .dq i{font-style:normal;color:#5F6368;font-size:12px;width:64px}
'''
def card(code, kind, tail, ai=None):
    h = '<div class="g dcard"><div class=rh><span class=blu>改价</span><b>出库单 %s</b><span class=%s>%s</span></div><div class=rs>%s</div><div class=rt2>%s</div>' % (code, 'cer' if tail == '已批准' else 'gry', tail, kind[0], kind[1])
    if ai:
        tip, cells, sug, res, adopted = ai
        h += '<div class=aib><div class=t1>AI 提示　%s<span class=%s>%s</span></div>%s<div class=dq><i>AI 建议</i>%s</div><div class=dq><i>审批结果</i>%s</div></div>' % (tip, 'cer' if adopted else 'gry', '已采纳' if adopted else '未采纳', cells, sug, res)
    return h + '</div>'
def cells(p, g, d): return CE(('成交单价（元）', p), ('指导价（元）', g), ('相差（元）', d), big=16)
C_A = card('CK-1012-04', ('某某钢构　三级螺纹 25　申请改单价', '10-18 09:12　王审批人　已驳回'), '已驳回')
def page(ai, summary=False):
    c1 = card('CK-1012-04', ('某某钢构　三级螺纹 25　申请改单价', '业务经理 周经理 提交　10-18 09:12　已驳回'), '已驳回',
              ('卖低了', cells('3,900.00', '4,000.00', '100.00'), '驳回', '驳回', True) if ai else None)
    c2 = card('CK-1012-06', ('某某建工　盘螺 8　申请改单价', '业务经理 周经理 提交　10-17 16:40　已批准'), '已批准',
              ('压价', cells('4,120.00', '4,200.00', '80.00'), '驳回', '批准', False) if ai else None)
    c3 = card('CK-1012-02', ('某某路桥　三级螺纹 32　申请作废', '业务经理 周经理 提交　10-16 11:05　已批准'), '已批准')
    top = '<div class=tbs><div>待审批</div><div class=on>已处理</div></div>'
    sm = ''
    if summary:
        sm = '<div class="g" style="margin:12px 16px 0;padding:12px 8px">%s</div>' % CE(('AI 提示（条）', '2'), ('已采纳（条）', '1'), ('未采纳（条）', '1'), big=20)
    return HD('审批') + top + sm + c1 + c2
a = [FR('L411 改前　已处理卡只有申请与结果', page(False)),
     FR('L411-1 改后　卡内多一块：AI 提示、建议、结果，标采纳', page(True))]
b = [FR('L411-2 改后　已处理页顶多一排汇总数格', page(True, True)),
     FR('L411-1 .lite　已处理卡', page(True), True)]
bld('L411-审批记录附AI提示', 'L411 审批记录附 AI 提示与采纳情况', '落点：审批页「已处理」（pages/approve）。仅公司领导、贸易分公司领导、运维可见；没有 AI 提示的卡不显示这一块。第二排右为 .lite 降级。', [a, b])
