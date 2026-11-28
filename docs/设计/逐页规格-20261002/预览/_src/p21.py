# -*- coding: utf-8 -*-
# 21 额度页（climit）负数批次三类录入、批次/流水显示、待核
from common import *
import common
common.CSS+='''
.cl2 .br{padding:10px 14px 9px}.cl2 .br+.br{border-top:1px solid var(--line)}
.cl2 .h{display:flex;align-items:baseline}.cl2 .h b{font-size:15px;font-weight:700}.cl2 .h small{font-size:12px;color:var(--ink3);margin-left:8px;font-variant-numeric:tabular-nums}
.cl2 .h i{font-style:normal;margin-left:auto;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}.cl2 .h i u{text-decoration:none;font-size:11px;font-weight:600;color:var(--ink3);margin-left:2px}
.cl2 .nq{margin-top:7px}
.cl2 .tp{display:flex;gap:6px;margin:2px 0 10px}
.cl2 .pend{display:flex;align-items:center;margin-top:12px;padding:9px 12px;border-radius:14px;background:rgba(197,150,70,.16);border:1px solid rgba(255,244,222,.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.8);font-size:14px;font-weight:600;color:var(--warnfg)}
.cl2 .pend b{margin-left:auto;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}.cl2 .pend b u{text-decoration:none;font-size:11px;margin-left:2px}
.lite .cl2 .pend,.cl2.lite .pend{background:#F3E6CC;border:1px solid #DCC593;box-shadow:none}
.lgr2{display:flex;align-items:center;gap:12px;padding:10px 14px;position:relative}
.lgr2+.lgr2{border-top:1px solid var(--line)}
.lgr2 .lt{font-size:15px;font-weight:600;display:flex;align-items:center;gap:6px}.lgr2 .ls{font-size:12px;color:var(--ink3);margin-top:2px;font-variant-numeric:tabular-nums}
.lgr2 .am{margin-left:auto;text-align:right;font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}.lgr2 .am u{text-decoration:none;font-size:11px;color:var(--ink3);margin-left:2px}
.lgr2 .am.dn{color:var(--out)}.lgr2 .am.up{color:var(--ink-g)}
.pr{flex:none;width:30px;height:30px;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:14px;color:var(--ink2);background:radial-gradient(90% 90% at 30% 15%,rgba(255,255,255,.95),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.85)}
.lite .pr{background:#EDEBE6;border:1px solid #D2D4D4}
.pair{position:relative}.pair .lk{position:absolute;left:28px;top:40px;height:22px;width:2px;background:var(--ink4);opacity:.5;z-index:2}
.sw{position:relative}.sw .pr{position:absolute;right:48px;top:41px;z-index:3;width:28px;height:28px}
.pk{display:flex;align-items:center;padding:11px 14px;font-size:16px}.pk+.pk{border-top:1px solid var(--line)}.pk .v{margin-left:auto;font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}.pk .v u{text-decoration:none;font-size:11px;color:var(--ink3);margin-left:2px}.pk .d{font-size:12px;color:var(--ink3);margin-left:8px;font-variant-numeric:tabular-nums}
.pk.on{background:rgba(255,255,255,.55)}
'''
def sec(t,r=''): return '<div class="sec" style="display:flex">%s%s</div>'%(t,'<span style="margin-left:auto;font-weight:500">%s</span>'%r if r else '')
def nq(*x,c=3): return '<div class="nq" style="--c:%d">'%c+''.join('<div><small>%s</small><b class="%s">%s<u>%s</u></b></div>'%((y+('',))[:4] if len(y)<4 else y) if False else '<div><small>%s</small><b class="%s">%s<u>%s</u></b></div>'%(y[0],y[3] if len(y)>3 else '',y[1],y[2]) for y in x)+'</div>'
def rw(k,v,ph=False,foc=False,a=False,u=''):
    return '<div class="row%s" style="min-height:50px"><span class="k">%s</span><span class="v%s" style="%s">%s%s</span>%s</div>'%(' focus' if foc else '',k,' ph2' if ph else '','margin-left:auto;text-align:right;font-variant-numeric:tabular-nums' ,v,('<span class="unit" style="margin-left:3px">%s</span>'%u if u else ''),'<span class="a" style="margin-left:8px">›</span>' if a else '')
def hero(pend):
    t='<div class="card2 nb" style="padding:14px 16px 12px"><div style="font-size:13px;font-weight:600;color:var(--ink3)">可用额度</div><div style="font-size:40px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15;margin-top:2px">86.400<span style="font-size:14px;font-weight:600;color:var(--ink3);margin-left:4px">万元</span></div><div style="height:6px;border-radius:3px;background:rgba(60,66,72,.12);margin:10px 0 12px"><div style="width:71%;height:6px;border-radius:3px;background:linear-gradient(90deg,#8A9A90,#6B7D72)"></div></div>'
    t+=nq(('已预付','300.000','万元'),('已用','213.600','万元'),('使用率','71','%'))
    if pend: t+='<div class="pend"><span class="dot d-w" style="margin:0 8px 0 0"></span>待核<b>1.200<u>万元</u></b></div>'
    return t+'</div>'
TYPES=['更正','退款','调批次']
def form(typ,rows,btn,foc=''):
    t=sec('记一笔')+'<div class="card2 nb" style="padding:12px 14px 6px">'+seg(['增加额度','冲减额度'],1)+'<div style="height:8px"></div>'+seg(TYPES,typ)+'<div style="height:6px"></div>'+rows+'</div><div class="btn dg" style="margin-top:12px">%s</div>'%btn
    return t
def pg(inner): return '<div class="pg cl2" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div><div class="lt" style="padding-bottom:2px"><h1 style="font-size:28px">额度</h1></div>'+inner+'</div>'
def f_corr(cls):
    r=rw('原批','第 2 批',a=True)+rw('金额','50,000.00',u='元')+rw('日期','10-03',a=True)+rw('凭证号','凭证号',ph=True)+rw('原因','原因',ph=True,foc=True)
    t=pg(hero(0).replace('<div class="card2 nb"','<div class="card2 nb" style="display:none"',1) if False else form(0,'<div class="grp" style="background:none;box-shadow:none">'+r+'</div>','记上这笔更正'))
    lg=None
    if not cls: t+=mk(1,350,230)+mk(2,350,300)+mk(3,350,520); lg=['冲减额度下多一行类型三选一，叫法备选一：更正／退款／调批次；备选二：录错作废／退款退回／挪批次','更正：原批必选（点开选批次），原因必填，凭证号照旧；备注并入原因','原因必填；主按钮文案随类型变化']
    return frame(cls,'额度 · 记一笔 · 冲减 · 更正 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_pick():
    rows=[('第 1 批','09-01','0.000',0),('第 2 批','09-15','22.500',1),('第 3 批','09-28','60.000',0),('第 4 批','10-02','40.000',0)]
    c=''.join('<div class="pk%s"><b>%s</b><span class="d">%s</span><span class="v">%s<u>万元</u></span></div>'%(' on' if r[3] else '',r[0],r[1],r[2]) for r in rows)
    base=pg(form(0,'<div class="grp" style="background:none;box-shadow:none">'+rw('原批','选批次',ph=True,foc=True,a=True)+rw('金额','50,000.00',u='元')+'</div>','记上这笔更正'))
    sh='<div class="mask"></div><div class="sheet" style="height:420px"><div class="sh-hd">选原批<i>✕</i></div><div style="padding:12px 16px"><div class="card2 nb" style="padding:0">'+c+'</div></div></div>'
    return frame('','额度 · 选原批（半屏）',base+sh+mk(1,350,360),['每行：批次、打款日、剩余万元；选中＝白底；已用完的批次也能选（更正的是录入，不看剩余）'])
def f_ref():
    r=rw('金额','30,000.00',u='元')+rw('日期','10-03',a=True)+rw('退款凭证号','退款凭证号',ph=True,foc=True)+rw('原因','原因',ph=True)
    t=pg(form(1,'<div class="grp" style="background:none;box-shadow:none">'+r+'</div>','记上这笔退款')+mk(1,350,300))
    return frame('','额度 · 记一笔 · 冲减 · 退款',t,['退款：不选原批，凭证号必填（叫「退款凭证号」），原因必填'])
def f_re():
    r='<div class="sw"><span class="pr">⇅</span>'+rw('从','第 2 批',a=True)+rw('到','第 4 批',a=True)+'</div>'+rw('金额','40,000.00',u='元')+rw('日期','10-03',a=True)+rw('原因','原因',ph=True,foc=True)
    t=pg(form(2,'<div class="grp" style="background:none;box-shadow:none">'+r+'</div>','记上这笔调整')+mk(1,350,300))
    return frame('','额度 · 记一笔 · 冲减 · 调批次',t,['调批次：从、到两批成对（中间玻璃小键示意方向），金额一次填，系统记两条；原因必填'])
def batch(n,d,rem,tot,used,adj_k,adj_v,adj_c=''):
    return '<div class="br"><div class="h"><b>第 %s 批</b><small>%s</small><i>%s<u>万元</u></i></div>%s</div>'%(n,d,rem,nq(('共',tot,'万元'),('已用',used,'万元'),(adj_k,adj_v,'万元',adj_c)))
def f_list():
    b=batch('2','09-15','22.500','100.000','72.500','更正','−5.000','dn')+batch('3','09-28','27.000','60.000','30.000','退款','−3.000','dn')+batch('4','10-02','44.000','40.000','0.000','调入','+4.000','up')
    L='<div class="lgr2"><span class="pr">−</span><div><div class="lt">更正<span class="gcap">第 2 批</span></div><div class="ls">10-03 凭证 PZ-1003</div></div><div class="am dn">−5.000<u>万元</u></div></div>'
    L+='<div class="lgr2"><span class="pr">↩</span><div><div class="lt">退款<span class="gcap">第 3 批</span></div><div class="ls">10-03 退款凭证 TK-0912</div></div><div class="am dn">−3.000<u>万元</u></div></div>'
    L+='<div class="pair"><span class="lk"></span><div class="lgr2"><span class="pr">⇅</span><div><div class="lt">调批次<span class="gcap">第 2 批</span></div><div class="ls">10-03</div></div><div class="am dn">−4.000<u>万元</u></div></div><div class="lgr2" style="border-top:0"><span class="pr" style="opacity:.0"></span><div><div class="lt">调批次<span class="gcap">第 4 批</span></div><div class="ls">10-03</div></div><div class="am up">+4.000<u>万元</u></div></div></div>'
    t=pg(sec('额度批次')+'<div class="card2 nb">'+b+'</div>'+sec('额度流水')+'<div class="card2 nb">'+L+'</div>')+mk(1,350,300)+mk(2,350,600)+mk(3,350,720)
    return frame('','额度 · 批次与流水里的三类记录',t,['批次行第三格显示该批受到的调整：更正、退款、调入；负数中灰红、正数中灰绿；右上剩余已含调整','流水：更正、退款各一行，批次胶囊指明原批','调批次占两行，左侧细线相连，一行 −（从）一行 ＋（到）'])
def f_pend(cls):
    t=pg(hero(1)+sec('额度批次')+'<div class="card2 nb">'+batch('4','10-02','44.000','40.000','0.000','调入','+4.000','up')+'</div>')
    lg=None
    if not cls: t+=mk(1,350,300); lg=['待核金额不为 0 时，额度卡数格下多一条琥珀玻璃行「待核 X 万元」；为 0 不出，生产现状不变']
    return frame(cls,'额度 · 待核金额不为 0 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
if __name__=='__main__': write('21-额度页冲减与待核',[f_corr(''),f_pick(),f_ref(),f_re(),f_list(),f_pend(''),f_corr('lite'),f_pend('lite')])

def f_over():
    h=hero(1).replace('</div></div></div>','</div></div></div>')
    h=h[:-6]+'<div class="pend" style="margin-top:8px"><span class="dot d-e" style="margin:0 8px 0 0"></span>超额退款<b>0.800<u>万元</u></b></div></div>'
    t=pg(h+sec('额度批次')+'<div class="card2 nb">'+batch('3','09-28','27.000','60.000','30.000','退款','−3.000','dn')+'</div>')+mk(1,350,330)
    return frame('','额度 · 待核与超额退款并出',t,['超额退款不为 0 时，在待核行下再加一行，标签「超额退款」、右侧粗数；为 0 不出'])
