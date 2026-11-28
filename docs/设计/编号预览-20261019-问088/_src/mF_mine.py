# -*- coding: utf-8 -*-
from mF_common import *
gen.CSS += '''
.ucard{margin:52px 16px 0;height:92px;border-radius:24px;padding:16px 20px;display:flex;flex-direction:column;justify-content:center;background:linear-gradient(160deg,#7A838E,#4F5760);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 10px 24px rgba(40,46,54,.22);color:#fff}
.ucard b{font-size:20px}.ucard span{font-size:12px;color:#E6E8EA;margin-top:4px}
.glab{font-size:12px;color:#8A8F96;padding:20px 24px 8px}
.mgrid{margin:0 16px;display:flex;flex-wrap:wrap;overflow:hidden;padding:0}
.mt{width:50%;box-sizing:border-box;min-height:64px;display:flex;align-items:center;gap:12px;padding:12px 12px 12px 16px;font-size:14px;color:#25272A;position:relative}
.mt:nth-child(odd){border-right:.5px solid rgba(60,66,72,.11)}.mt:nth-child(n+3){border-top:.5px solid rgba(60,66,72,.11)}
.mi{width:32px;height:32px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.8);box-shadow:inset 0 1px 0 #fff,0 1px 4px rgba(40,30,20,.1)}
.setr{margin:16px 16px 0;min-height:56px;display:flex;align-items:center;padding:0 16px;font-size:15px}.setr span{margin-left:auto;color:#8A8F96}
.arow{padding:12px 16px}.arow+.arow{border-top:.5px solid rgba(60,66,72,.12)}
.arow .t{display:flex;align-items:center;gap:8px;min-height:44px;font-size:15px;font-weight:600}.arow .t .pc{margin-left:auto}
.arow .c3x{display:flex}.arow .c3x>div{flex:1;text-align:center}.arow .c3x>div+div{border-left:.5px solid rgba(60,66,72,.16)}.arow .c3x .k{font-size:11px;color:#5F6368}.arow .c3x .v{font-size:15px;font-weight:700;margin-top:2px;white-space:nowrap;font-variant-numeric:tabular-nums}
.hrow{display:flex;align-items:center;gap:12px;min-height:60px;padding:8px 16px}.hrow+.hrow{border-top:.5px solid rgba(60,66,72,.12)}
.hrow .n{flex:1;font-size:15px;font-weight:600}.hrow .n small{display:block;font-size:11px;font-weight:400;color:#8A8F96;margin-top:2px;font-variant-numeric:tabular-nums}
.tag3.gy{color:#6B6F74;background:rgba(120,126,134,.16);box-shadow:none}.lite .tag3.gy{background:#EAEAE7}
.mon{display:flex;align-items:center;gap:8px;margin:12px 16px 0}.mon .m{flex:1;display:flex;align-items:center;justify-content:center;height:44px;font-size:16px;font-weight:700}
.mon .ar{width:44px;height:44px;margin:0;display:flex;align-items:center;justify-content:center;font-size:20px;color:#43464A;gap:0}.mon .ar.off{opacity:.3}
.rv{margin:12px 16px 0;padding:12px 16px}
.rv .hh{font-size:12px;color:#5F6368;font-weight:600;display:flex;align-items:center;min-height:32px}.rv .hh span{margin-left:auto}
.rv .rr{display:flex;align-items:center;min-height:44px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}.rv .rr b{margin-left:auto;font-size:16px;font-variant-numeric:tabular-nums}
.cg.big{margin:12px 16px 0;padding:12px 8px}.cg .gr3 .v{font-size:22px}
'''
def sh(): return svg('M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', '#3F7FBF', 18, 1.9)
def cal(): return svg('M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 14h2', '#8A74B0', 18, 1.9)
def ico(n): return svg(IC[n][0], IC[n][1], 18, 1.9)
BASE = [('check', '我的申请'), ('yen', '出库定价'), ('list', '结算'), ('box', '单位寄存货'), ('spark', '山晋智能体'), ('pie', '建议设置'), ('doc', 'AI 记住的')]
def tile(i, t): return '<div class=mt><span class=mi>%s</span>%s</div>' % (i, t)
def mine(extra=None, lite=False):
    ts = [tile(ico(n), t) for n, t in BASE]
    if extra: ts.append(tile(*extra))
    if len(ts) % 2: ts.append('<div class=mt></div>')
    return '<div class=ucard><b>FAKE_周经理</b><span>业务经理</span></div><div class=glab>业务工具</div><div class="mgrid gl">%s</div><div class="setr gl">设置<span>›</span></div>' % ''.join(ts)
def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
TOAST = '<div class=toastx>已撤销</div>'
def seg(i, a=('已放行', '放行历史')): return '<div class=seg>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if k == i else '', t) for k, t in enumerate(a))
GR = [('起草提货计划', '10-05', '6', '10-17'), ('设置提醒', '10-12', '2', '10-16'), ('发送站内通知', '10-14', '3', '10-18')]
def arow(n, d, u, l):
    return '<div class=arow><div class=t>%s%s</div><div class=c3x><div><div class=k>放行日期</div><div class=v>%s</div></div><div><div class=k>已用（次）</div><div class=v>%s</div></div><div><div class=k>最近使用</div><div class=v>%s</div></div></div></div>' % (n, pc('撤销'), d, u, l)
def auth(kind='on'):
    b = THEAD('AI 授权')
    if kind in ('hist', 'hist2'):
        b += seg(1)
        H = [('发送站内通知', '10-14 10:05', '放行'), ('设置提醒', '10-12 14:03', '放行'), ('起草提货计划', '10-05 16:45', '放行')]
        if kind == 'hist2': H = [('设置提醒', '10-18 09:12', '撤销')] + H
        return b + '<div class="gl" style="margin:12px 16px 0;overflow:hidden">%s</div>' % ''.join('<div class=hrow><div class=n>%s<small>%s</small></div><span class="tag3%s">%s</span></div>' % (n, t, ' gy' if a == '撤销' else '', a) for n, t, a in H)
    if kind == 'empty': return b + seg(0) + '<div style="text-align:center;margin-top:120px;font-size:15px;color:#5F6368">没有已放行的类别</div>'
    rows = GR if kind != 'after' else [g for g in GR if g[0] != '设置提醒']
    return b + seg(0) + '<div class="gl" style="margin:12px 16px 0;overflow:hidden">%s</div>' % ''.join(arow(*g) for g in rows) + (TOAST if kind == 'after' else '')
def sheet396():
    return SH('撤销放行「设置提醒」', '<div class="opr cn" style="color:#7A2F28">撤销</div><div class="opr cn">取消</div>')
rows = [
 [fr('L396 改前　我的 → 业务工具，没有 AI 授权', mine()), fr('L396-1 改后　业务工具多一格「AI 授权」', mine((sh(), 'AI 授权')))],
 [fr('L396-2 点「AI 授权」：已放行的类别，每类可撤销', auth('on')), fr('L396-3 切到「放行历史」：放行与撤销的时间', auth('hist'))],
 [fr('L396-4 点「撤销」：确认半屏', auth('on'), False, sheet396()), fr('L396-5 撤销后：设置提醒移出已放行，放行历史多一条撤销记录', auth('after'))],
 [fr('L396-6 撤销后的放行历史：最上一条为撤销', auth('hist2')), fr('L396-4 .lite　撤销半屏', auth('on'), True, sheet396())],
]
build('L396-AI授权页', 'L396 我的 → AI 授权：列出已放行类别，可撤销，有放行历史', '全岗位。类别只列高风险动作（起草提货计划、设置提醒、发送站内通知），只读查询无需授权，到货表导出永远问不进此页。第四排右为 .lite 降级。', rows)

# ---- L397 月度回顾 ----
def review(kind='now'):
    b = THEAD('月度回顾')
    if kind == 'off':
        return b + '<div style="text-align:center;margin-top:120px;font-size:15px;color:#5F6368">AI 记住未开启</div><div style="display:flex;justify-content:center;margin-top:16px">%s</div>' % pc('去开启', 'cel')
    m, last = ('2026 年 9 月', True) if kind == 'last' else ('2026 年 10 月', False)
    mon = '<div class=mon><span class=ar>‹</span><span class=m>%s</span><span class="ar%s">›</span></div>' % (m, ' off' if not last else '')
    lock = '<div style="display:flex;justify-content:center;margin-top:8px"><span class=bdg>%s仅本人可见</span></div>' % svg('M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z', '#1F5A5C', 14, 2)
    if kind == 'last': g = [('提问（次）', '124'), ('AI 帮了（件）', '31'), ('导出（张）', '9')]
    else: g = [('提问（次）', '86'), ('AI 帮了（件）', '13'), ('导出（张）', '5')]
    hero = '<div class="cg big">%s</div>' % GRID(g)
    A_, D_ = (('56', '27', '15'), ('14', '9', '8')) if kind == 'last' else (('41', '18', '12'), ('6', '5', '2'))
    ask = '<div class="rv gl"><div class=hh>我问得最多</div><div class=rr>查库存（次）<b>%s</b></div><div class=rr>提计划（次）<b>%s</b></div><div class=rr>待开票（次）<b>%s</b></div></div>' % A_
    did = '<div class="rv gl"><div class=hh>AI 帮我做了</div><div class=rr>起草提货计划（份）<b>%s</b></div><div class=rr>导出表格（张）<b>%s</b></div><div class=rr>设置提醒（条）<b>%s</b></div></div>' % D_
    return b + mon + lock + hero + ask + did
rows = [
 [fr('L397 改前　我的 → 业务工具，没有月度回顾', mine()), fr('L397-1 改后　业务工具多一格「月度回顾」', mine((cal(), '月度回顾')))],
 [fr('L397-2 点「月度回顾」：本月一张卡，我问了什么、AI 帮了什么', review('now')), fr('L397-3 没开记忆：不出回顾，只给开启入口', review('off'))],
 [fr('L397-4 点左箭头：上月那张', review('last')), fr('L397-2 .lite　本月回顾', review('now'), True)],
]
build('L397-月度回顾', 'L397 每月一张「月度回顾」卡：我问了什么、AI 帮了什么', '业务经理、领导（需开记忆，仅本人可见）。数据来源：记忆里本人的提问与动作记录，按自然月汇总（需新增月度统计，现有只有运维用的近 14 天）。第三排右为 .lite 降级。', rows)
