# -*- coding: utf-8 -*-
import common
from common import *
common.CSS+='''
.rp .br{padding:8px 14px 7px}.rp .br+.br{border-top:1px solid var(--line)}
.rp .br .h{display:flex;align-items:baseline}.rp .br .h b{font-size:15px;font-weight:700;color:var(--ink)}
.rp .br .h i{font-style:normal;margin-left:auto;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink)}.rp .br .h i u{text-decoration:none;font-size:12px;font-weight:600;color:var(--ink3);margin-left:2px}
.rp .br .id{display:flex;align-items:center;margin-top:2px;font-size:10px;color:var(--ink3);gap:6px;white-space:nowrap}
.rp .br .g3{display:grid;grid-template-columns:1fr 1fr 1fr;margin-top:6px}
.rp .br .g3 div{border-left:1px solid var(--line);padding-left:10px}.rp .br .g3 div:first-child{border-left:0;padding-left:0}
.rp .br .g3 small{display:block;font-size:10.5px;color:var(--ink3);font-weight:600}
.rp .br .g3 b{display:block;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:0}
.rp .br .g3 b.up{color:var(--ink-g)}
.rp .br .gp{margin-left:auto;height:18px;line-height:18px;padding:0 8px;border-radius:9px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 1px 2px rgba(30,36,40,.08);font-size:10px;font-weight:600;color:var(--ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
.rp .br.tot{background:rgba(255,255,255,.38)}
.rp .bk{padding:2px 6px 0;font-size:15px;color:var(--ink2);font-weight:600}
.rp .imp{display:flex;flex-wrap:wrap;gap:6px;padding:2px 4px 10px}
.rp .imp span{height:24px;line-height:24px;padding:0 10px;border-radius:12px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.9);font-size:11px;color:var(--ink3);font-weight:600}
.rp .imp span.bad{color:var(--warnfg)}
.rp .n4{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}
.rp .n4 .card2{margin:0;padding:12px 14px 12px}
.rp .n4 small{display:block;font-size:12px;color:var(--ink3);font-weight:600}
.rp .n4 b{display:block;font-size:26px;font-weight:700;margin:2px 0 2px;color:var(--ink);font-variant-numeric:tabular-nums}
.rp .n4 b u{font-size:13px;font-weight:500;text-decoration:none;margin-left:2px;color:var(--ink3)}
.rp .n4 em{font-style:normal;font-size:12px;font-weight:600;color:var(--ink2)}
.rp .n4 em.up{color:var(--ink-g)}.rp .n4 em.dn{color:var(--out)}
.rp .kv{display:flex;align-items:center;padding:11px 16px;font-size:14px;color:var(--ink2);gap:8px;min-height:44px}
.rp .kv b{margin-left:auto;font-size:16px;color:var(--ink);font-variant-numeric:tabular-nums}
.rp .kv+.kv{border-top:1px solid var(--line)}
.rp .fac{display:flex;gap:8px;padding:10px 14px 12px}
.rp .fac div{flex:1;text-align:center;border-radius:14px;padding:7px 0 6px;background:rgba(255,255,255,.45);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.9)}
.rp .fac small{display:block;font-size:11px;color:var(--ink3);font-weight:600}.rp .fac b{font-size:16px;font-variant-numeric:tabular-nums}
.rp .tb{display:grid;grid-template-columns:44px 1fr 1fr 1fr 1.1fr;gap:0;padding:9px 14px;font-size:12.5px;align-items:center;font-variant-numeric:tabular-nums;text-align:right}
.rp .tb>:first-child{text-align:left;font-weight:700;font-size:13.5px}
.rp .tb.h{font-size:11px;color:var(--ink3);font-weight:600;padding-bottom:4px}
.rp .tb b{font-size:13.5px}.rp .tb+.tb{border-top:1px solid var(--line)}.rp .tb.h+.tb{border-top:0}
.rp .vv{margin-left:auto}
.rp .sm{font-size:12px;color:var(--ink3)}
.rp .arw{color:var(--ink4);font-size:18px;margin-left:4px}
.rp .lay{display:grid;grid-template-columns:50px 1fr 1fr 1fr 1fr 1.15fr;padding:8px 12px;font-size:11.5px;font-variant-numeric:tabular-nums;text-align:right;align-items:center}
.rp .lay>:first-child{text-align:left}.rp .lay+.lay{border-top:1px solid var(--line)}
.rp .lay.h{font-size:11px;color:var(--ink3);font-weight:600}
'''
BK='<div class="bk">‹ 返回</div><div class="lt" style="padding-bottom:4px"><h1>经营报告</h1></div>'
def period(on=0,stamp=None,bad=False):
    s=stamp or ['截至 2026-10-03 00:40（北京时间）','成本口径 FIFO v1','取数完整']
    s=list(s)+['比较期 9-21～9-26']
    imp='<div class="imp">'+''.join('<span%s>%s</span>'%(' class="bad"' if (bad and i==2) else '',x) for i,x in enumerate(s))+'</div>'
    return seg(['本周','上周','本月','自选'],on)+'<div style="height:8px"></div>'+imp
def n4(items):
    h='<div class="n4">'
    for l,v,u,d,c in items: h+='<div class="card2 nb"><small>%s</small><b>%s<u>%s</u></b><em class="%s">%s</em></div>'%(l,v,u,c,d)
    return h+'</div>'
def sec(t,r=''): return '<div class="sec" style="display:flex">%s<span style="margin-left:auto;font-weight:500">%s</span></div>'%(t,r)
CMP='较比较期（9-21～9-26）'
def f1(cls):
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)+n4([('毛利（未扣资金成本）','28,659','元','较比较期 +3,779','up'),('毛利率','3.2','%','较比较期 +0.0 个百分点','up'),('出库吨','186.4','吨','较比较期 +21.6 吨','up'),('销售额','90.55','万','较比较期 +11.05 万','up')])
    t+='<div class="card2 nb"><div class="kv">扣资金成本后收益<b>22,445 元</b></div><div class="kv"><span class="dot d-w" style="margin:0"></span>待核吨<b>3.2 吨</b></div><div class="kv" style="color:var(--ink-g);font-weight:600">AI 研判 · 毛利回升，成本略有上行<span class="arw vv">›</span></div></div>'
    if not cls: t+=mk(1,350,118)+mk(2,350,176)+mk(3,350,480)+mk(4,350,522)
    t+='</div><div class="fadeb"></div>'
    lg=None if cls else ['期间栏：本周／上周／本月／自选；印记固定三项（截至时刻、成本口径、取数完整与否）','四个大数各自带「较比较期」，比较区间写在印记行末的「比较期」小标（本周＝9-28～10-03 对 9-21～9-26，同天数）','「扣资金成本后收益」单列，不和毛利合并；待核吨为 0 也照显示','AI 研判收成一行，点开看全文；异常提示本帧不出（毛利率未跌破阈值、待核吨未超 5%）']
    return frame(cls,'本周结论（第一屏）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f2():
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)+n4([('毛利（未扣资金成本）','9,900','元','较比较期 −14,980','dn'),('毛利率','2.1','%','较比较期 −1.0 个百分点','dn'),('出库吨','98.0','吨','较比较期 −66.8 吨','dn'),('销售额','47.3','万','较比较期 −32.2 万','dn')])
    t+='<div class="card2 nb"><div class="ln" style="padding:10px 16px;color:var(--out);font-weight:600;gap:8px"><span class="dot d-e" style="margin:0"></span>待核吨 12.4 吨，超过出库吨的 5%</div></div>'
    t+='<div class="card2 nb"><div class="kv">扣资金成本后收益<b>6,800 元</b></div><div class="kv"><span class="dot d-e" style="margin:0"></span>待核吨<b>12.4 吨</b></div><div class="kv" style="color:var(--ink-g);font-weight:600">AI 研判 · 待核吨偏多，先清待核<span class="arw vv">›</span></div></div>'
    t+=mk(1,350,300)+'</div><div class="fadeb"></div>'
    return frame('','本周结论 · 异常提示出现（待核吨超 5%）',t,['异常提示只在毛利率较比较期跌超 2 个百分点、或待核吨超过当期出库吨 5% 时出现；待核吨这一行不受影响'])
def f3():
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)
    t+='<div class="card2 nb"><div class="kv" style="min-height:0"><span style="font-size:14px">毛利较比较期 +3,779 元，其中</span></div><div class="fac"><div><small>量</small><b>+2,356</b></div><div><small>价</small><b>+2,140</b></div><div><small>成本</small><b>−717</b></div></div></div>'
    rows=[('Φ18','62.4','4,850','4,690','160','9,984'),('Φ25','48.2','4,820','4,655','165','7,953'),('Φ20','36.0','4,830','4,675','155','5,580'),('Φ12','21.8','4,900','4,760','140','3,052'),('盘螺Φ8','11.0','5,050','4,930','120','1,320'),('其他','7.0','4,900','4,790','110','770')]
    t+=sec('按规格')+'<div class="card2 nb"><div class="lay h"><span></span><span>出库吨</span><span>均售价</span><span>FIFO 成本</span><span>每吨毛利</span><span>合计毛利</span></div>'
    for r in rows: t+='<div class="lay"><b style="font-size:13px">%s</b><span>%s</span><span>%s</span><span>%s</span><span>%s</span><b>%s</b></div>'%r
    t+='<div class="lay" style="background:rgba(255,255,255,.35)"><b style="font-size:13px">合计</b><span>186.4</span><span>4,858</span><span>4,704</span><span>154</span><b>28,659</b></div></div>'
    t+=mk(1,350,152)+mk(2,350,300)+'</div><div class="fadeb"></div>'
    return frame('','毛利从哪来（第 2 块）· 量价成本三因素＋规格排行',t,['三项相加精确等于毛利变化（逐规格按 FIFO 拆）；舍入余差只在显示层并入绝对值最大的一项，并列时按 量＞价＞成本','每行五项：出库吨、均售价、FIFO 成本、每吨毛利、合计毛利，合计行各项由合计重算、毛利列各行相加＝28,659；点开一行进批次明细（下一帧）'])
def f4(branch=False):
    L=[('RK-0915 行2 → CK-0929 行1','9-15 入 → 9-29 出','18.0','4,700','4,840','+140','4,690 → 4,850 ↑160',0),('RK-0921 行1 → CK-0929 行1','9-21 入 → 9-29 出','2.0','4,650','4,840','+190','4,700 → 4,850 ↑150',0),('RK-0921 行1 → CK-1001 行1','9-21 入 → 10-1 出','30.4','4,650','4,853','+203','4,700 → 4,880 ↑180',0),('RK-0928 行1 → CK-1002 行1','9-28 入 → 10-2 出','12.0','4,783','4,860','+77','4,800 → 4,890 ↑90',1)]
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)+'</div><div class="mask"></div><div class="sheet rp" style="height:640px"><div class="sh-hd">Φ18 批次明细<i>✕</i></div><div style="padding:10px 16px">'
    if not branch:
        t+='<div class="sm" style="padding:0 4px 8px;font-weight:600">账面成本层，不等于实物批次</div><div class="card2 nb">'
        def g3(x): return '<div class="g3">'+''.join('<div><small>%s</small><b class="%s">%s</b></div>'%y for y in x)+'</div>'
        for a,d,w,c,p,m,g,e in L:
            t+='<div class="br"><div class="h"><b>%s</b>%s<i>%s<u>吨</u></i></div><div class="id"><span>%s</span><span class="gp">指导价 %s</span></div>%s</div>'%(d,'<span class="tag w">估</span>' if e else '',w,a,g,g3([('进价','',c),('售价','',p),('每吨毛利','up',m)]))
        t+='<div class="br tot"><div class="h"><b>合计</b><i>62.4<u>吨</u></i></div>'+g3([('加权进价','','4,690'),('加权售价','','4,850'),('毛利','up','9,984')])+'</div>'
        t+='</div>'+mk(1,350,250)
        lg=['一行＝一条入库明细行×一条出库明细行，同一入库行被几条出库行扣就列几行；每行带入库日→出库日、进价、售价、指导价涨跌；暂估批标「估」；标注固定写「账面成本层，不等于实物批次」，合计对平 Φ18：62.4 吨、进价 4,690、售价 4,850、毛利 9,984']
    else:
        t+='<div class="card2 nb"><div class="br"><div class="h"><b>Φ18</b><i>62.4<u>吨</u></i></div><div class="g3"><div><small>FIFO 成本</small><b>4,690</b></div><div><small>每吨毛利</small><b class="up">+160</b></div><div><small>合计毛利</small><b class="up">9,984</b></div></div></div></div>'
        lg=['分公司、科室领导：批次层整块服务端不下发，只回按规格汇总；弹层里没有入库单号、日期、逐批进价']
    t+='</div></div>'
    return frame('','批次明细半屏（sheet）· '+('公司领导／运维' if not branch else '分公司、科室领导：无批次层'),t,lg)
def f5():
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)
    t+=sec('谁卖的','出库吨 · 毛利 · 较比较期')+'<div class="card2 nb">'
    for n,w,g,d in [('张某某','72.6','11,420','+1,130'),('李某某','51.0','8,203','+1,980'),('王某某','38.4','5,960','−240'),('赵某某','24.4','3,076','+909')]:
        t+='<div class="kv"><span style="font-weight:600;color:var(--ink)">%s</span><span class="sm">%s 吨</span><b>%s</b><span class="sm" style="width:58px;text-align:right">%s</span><span class="arw">›</span></div>'%(n,w,g,d)
    t+='</div>'+sec('货和钱压在哪')+'<div class="card2 nb"><div class="kv">在库吨<b>1,286.4 吨</b></div><div class="kv" style="display:block"><div style="display:flex">账面货值（现行口径·非 FIFO）<b>612.8 万</b></div></div><div class="kv">库龄 30 天以上<b>318.0 吨</b></div><div class="kv">预付额度占用<b>71.4%</b></div><div class="kv">应收<b>128.6 万</b></div></div>'
    t+=mk(1,350,250)+mk(2,350,430)+'</div><div class="fadeb"></div>'
    return frame('','谁卖的 ＋ 货和钱压在哪（第 3、4 块）',t,['预付额度占用一行只给公司领导、贸易分公司领导；运维、其他分公司领导、科室领导不出这一行','每个业务经理一行：出库吨、毛利、较比较期；点开看卖给哪些客户（分公司、科室领导只看本单位）','只放五个数；账面货值名称固定带「现行口径·非 FIFO」，不走 FIFO'])
def f6(cls=''):
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)+sec('卡在哪','4 项')+'<div class="card2 nb">'
    for d,n,v in [('d-w','暂估没转实际价','12.0 吨'),('d-w','结算没核','3 批'),('d-e','等审批超过 24 小时','2 单'),('d-g','卡在谁手里','')]:
        t+='<div class="kv"><span class="dot %s" style="margin:0"></span>%s<b style="font-size:14px">%s</b><span class="arw">›</span></div>'%(d,n,v)
    for n in ('张某某','马某某'):
        t+='<div class="kv" style="padding-left:38px"><span style="color:var(--ink2)">%s</span><b style="font-size:14px">1</b><span class="arw">›</span></div>'%n
    t+='</div>'+mk(1,350,190)+'</div><div class="fadeb"></div>'
    return frame(cls,'卡在哪（第 5 块）· 只列有数的',t,['只列有数的事项，整块无事项就不出；每行点开进对应单据，不另出说明文字'])
def f7():
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0,['截至 2026-10-03 00:40（北京时间）','成本口径 FIFO v1','取数不完整'],True)+n4([('毛利（未扣资金成本）','28,659','元','取数不完整，暂不比较',''),('毛利率','3.2','%','取数不完整，暂不比较',''),('出库吨','186.4','吨','取数不完整，暂不比较',''),('销售额','90.55','万','取数不完整，暂不比较','')])
    t+='<div class="card2 nb"><div class="kv">扣资金成本后收益<b>22,445 元</b></div><div class="kv"><span class="dot d-w" style="margin:0"></span>待核吨<b>3.2 吨</b></div><div class="kv" style="color:var(--ink3);font-weight:600">AI 研判 · 数据不全，暂不研判</div></div>'
    t+='<div class="card2 nb"><div class="ln" style="padding:10px 16px;font-weight:600;gap:8px"><span class="dot d-w" style="margin:0"></span>毛利变化暂不拆分（原因：取数不完整）</div></div>'
    t+=mk(1,350,176)+mk(2,350,470)+'</div><div class="fadeb"></div>'
    return frame('','取数不完整 · 绝对数照出，比较／拆分／研判都不出',t,['取数不完整：「较比较期」不出数，只写「取数不完整，暂不比较」；印记标不完整','三因素不拆，块顶改写原因并进第 5 块；AI 研判只写「数据不全，暂不研判」。口径版本不同时同样处理，原因写「版本不同」'])
def f8():
    t='<div class="pg rp" style="padding-top:4px">'+BK+period(0)+n4([('毛利（未扣资金成本）','−1,260','元','较比较期 −26,140','dn'),('毛利率','—','','较比较期 —',''),('出库吨','−2.0','吨','较比较期 −166.8 吨','dn'),('销售额','−0.96','万','较比较期 −80.46 万','dn')])
    t+='<div class="card2 nb"><div class="kv">扣资金成本后收益<b>−4,360 元</b></div><div class="kv"><span class="dot d-w" style="margin:0"></span>待核吨<b>4.0 吨</b></div></div>'+mk(1,350,176)+mk(2,350,400)+'</div><div class="fadeb"></div>'
    return frame('','有效出库吨 ≤ 0 · 比率显示「—」',t,['W≤0：只有以吨为分母的比率（毛利率、均价、每吨毛利）及其较比较期显示「—」，不除零；毛利、出库吨、销售额及其较比较期（两期相减）照出，可为负','待核吨照显示，5% 提示不判断、不出'])
write('18-领导周报-经营报告',[f1(''),f1('lite'),f2(),f3(),f4(),f4(True),f5(),f6(),f7(),f8()])
