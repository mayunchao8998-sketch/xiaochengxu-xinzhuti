# -*- coding: utf-8 -*-
# W 外部单位寄存 界面预览（审核 10-17 派）。只出图；字段、状态、权限以 cloudfunctions/api/extconsign.js 为准。样例均为虚构。
import os, sys
B='/Users/machao/Desktop/小程序-新主体/docs/设计/补画-寄存期初与AI运行状态-20261010/_src'
sys.path.insert(0,B)
import lib, gen
_noop=lambda *a,**k: None
def _load(f):
    src=open(os.path.join(B,f),encoding='utf-8').read()
    g=dict(lib.__dict__); g['gen']=gen; g['__name__']='x'; g['out']=_noop
    exec(compile(src.replace('from lib import *','').replace('from p10 import *','').replace('import gen\n',''),f,'exec'),g)
    g['out']=_noop
    return g
_old=lib.out; lib.out=_noop
P10=_load('p10.py'); g11=dict(P10)
src11=open(os.path.join(B,'p11.py'),encoding='utf-8').read().replace('from p10 import *','')
src11=src11[:src11.rindex('\nbody=')]
exec(compile(src11,'p11','exec'),g11)
lib.out=_old
OUT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
gen.OUT=OUT
U=g11['U']; CSt=g11['CSt']; CS=g11['CS']; tg=g11['tg']; CSS10=g11['CSS10']; CSS11=g11['CSS11']; G=lib.G; cell=lib.cell

CSSW='''<style>
.u{font-variant-numeric:tabular-nums}
.u .uc{margin:2px 16px 12px;border-radius:22px;padding:14px 18px 16px;color:#fff;position:relative;overflow:hidden;background:linear-gradient(165deg,rgba(128,136,142,.94),rgba(78,86,92,.90));border:1px solid rgba(255,255,255,.32);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.18),0 12px 30px rgba(50,56,62,.24)}
.u .uc:before{content:'';position:absolute;left:-20%;top:-70%;width:140%;height:110%;background:radial-gradient(60% 60% at 30% 40%,rgba(255,255,255,.28),transparent 70%)}
.u .uc .b1{font-size:12px;color:rgba(255,255,255,.78);position:relative}.u .uc .b2{font-size:22px;font-weight:700;margin-top:2px;position:relative}.u .uc .b3{font-size:12px;color:rgba(255,255,255,.78);margin-top:6px;position:relative}
.u .gsec{font-size:12px;color:#766F65;padding:6px 22px 6px}
.u .gp{display:grid;grid-template-columns:1fr 1fr;margin:0 16px 12px}
.u .gpi{display:flex;align-items:center;gap:10px;height:54px;padding:0 14px;border-bottom:.5px solid rgba(120,108,92,.14);border-right:.5px solid rgba(120,108,92,.14)}
.u .gpi:nth-child(2n){border-right:0}.u .gpi:nth-last-child(-n+2){border-bottom:0}
.u .gpi .ic{width:28px;height:28px;border-radius:9px;background:rgba(118,112,104,.14);display:flex;align-items:center;justify-content:center;font-size:13px;color:#6A6358;flex-shrink:0}
.u .gpi .tx{font-size:14px;color:#2A251C}
.u .gpi.tge{background:repeating-linear-gradient(135deg,rgba(118,112,104,.06) 0 6px,transparent 6px 12px)}
.u .setr{margin:0 16px;height:54px;padding:0 14px;display:flex;align-items:center;gap:10px;font-size:14px;color:#2A251C}
.u .rqs{display:flex;border-bottom:.5px solid rgba(120,108,92,.14)}.u .rqs div{flex:1;padding:12px 16px}.u .rqs div+div{border-left:.5px solid rgba(120,108,92,.14)}
.u .rqs .k{font-size:12px;color:#766F65}.u .rqs .n{font-size:24px;font-weight:700;color:#2A251C}.u .rqs .n i{font-style:normal;font-size:11px;font-weight:500;color:#766F65;margin-left:3px}
.u .tr{display:grid;align-items:center;padding:9px 16px;border-bottom:.5px solid rgba(120,108,92,.14);font-size:13px;color:#2A251C;column-gap:8px}
.u .tr:last-child{border:0}.u .tr.h{font-size:11px;color:#766F65;padding:8px 16px 6px}.u .tr .r{text-align:right}.u .tr .g{color:#766F65}.u .tr.sw{background:rgba(138,106,46,.08)}
.u .sub{font-size:11px;color:#766F65;margin-top:3px}
.u .nm2{font-size:15px;font-weight:600;color:#2A251C}
.u .big2{font-size:20px;font-weight:700;color:#2A251C}.u .big2 i{font-style:normal;font-size:11px;font-weight:500;color:#766F65;margin-left:2px}
.u .lk{display:flex;align-items:center;justify-content:space-between;min-height:50px;padding:0 16px;border-bottom:.5px solid rgba(120,108,92,.14);font-size:14px;color:#2A251C}.u .lk:last-child{border:0}.u .lk .v{display:flex;align-items:center;white-space:nowrap;color:#766F65;font-size:14px}.u .lk .ar{color:#B3ACA0;margin-left:8px}
.u .lk .v.fz{color:#A29A8F}
.u .mon{display:inline-block;margin:0 6px 10px;padding:5px 14px;border-radius:14px;font-size:13px;color:#2A251C;background:rgba(255,255,255,.7);box-shadow:0 0 0 .5px rgba(120,108,92,.18)}
.u .mc{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.u .mc span{padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;color:#3E5240;background:rgba(255,255,255,.85);box-shadow:0 0 0 .5px rgba(120,108,92,.2)}
.u .err{margin:10px 16px 0;font-size:13px;color:#8A6A2E;line-height:1.5}
.u .err.in{margin:10px 0 0}
.u .toast{position:absolute;left:24px;right:24px;bottom:96px;z-index:6;padding:12px 16px;border-radius:16px;font-size:13px;line-height:1.5;color:#FDFBF7;background:rgba(60,56,50,.88);text-align:center}
.u .lg{display:flex;gap:10px;padding:9px 16px;border-bottom:.5px solid rgba(120,108,92,.14);font-size:12px}.u .lg:last-child{border:0}
.u .lg .t{width:78px;color:#766F65;flex-shrink:0}.u .lg .a{flex:1;color:#2A251C}.u .lg .a b{font-weight:600}.u .lg .a span{color:#766F65;display:block;margin-top:2px}
.u .vch{padding:10px 16px;border-bottom:.5px solid rgba(120,108,92,.14)}.u .vch:last-child{border:0}
.u .rad{width:18px;height:18px;border-radius:50%;border:1.5px solid #B3ACA0;flex-shrink:0}.u .rad.on{border:5px solid #6E8270}
.u .pk{display:flex;align-items:center;gap:12px;min-height:50px;padding:0 4px;font-size:14px;color:#2A251C;border-bottom:.5px solid rgba(120,108,92,.14)}.u .pk:last-child{border:0}.u .pk .s{margin-left:auto;font-size:12px;color:#766F65}
.u .fd .i.lock{color:#A29A8F}
.u .ft.one .bt{flex:1}
.u .ph{height:560px}
.u .dim{opacity:.55}
</style>'''

def fen(f):
    n=int(round(f)); a=abs(n); s='{:,}'.format(a//100)+'.'+'%02d'%(a%100); return ('-' if n<0 else '')+s
def tn(kg): return '%.3f'%(kg/1000.0)
def hd(t): return '<div class=hd2><span class=bk>‹</span><b>%s</b></div>'%t
def seg(items,on): return '<div class=seg>%s</div>'%''.join('<div%s>%s</div>'%(' class=on' if i==on else '',t) for i,t in enumerate(items))
def gl(x,st=''): return '<div class=gl%s>%s</div>'%((' style="%s"'%st) if st else '',x)
def rt(l,r): return '<div class=rt><span class=spec>%s</span>%s</div>'%(l,r)
def tr(cols,tpl,h=False,sw=False,rights=()):
    return '<div class="tr%s%s" style="grid-template-columns:%s">%s</div>'%(' h' if h else '',' sw' if sw else '',tpl,''.join('<span class="%s">%s</span>'%('r' if i in rights else '',c) for i,c in enumerate(cols)))
def ft(*bs): return '<div class="ft%s">%s</div>'%(' one' if len(bs)==1 else '',''.join(bs))
def bt(t,main=False,off=False): return '<div class="bt%s%s">%s</div>'%(' main' if main else '',' off' if off else '',t)
def sheet(title,inner,btns='',tagx=''):
    return '<div class=shadow></div><div class=sh><div class=grab></div><div class=at style="margin-bottom:8px"><span class=sht style="margin:0">%s</span>%s</div>%s%s</div>'%(title,tagx,inner,('<div class=ft style="position:static;padding:16px 0 0">%s</div>'%btns) if btns else '')
def fd(l,v,ph=False,cur=False,lock=False,e=''):
    return '<div class="fd%s"><span class=l>%s</span><span class="i%s%s">%s</span>%s</div>'%(' cur' if cur else '',l,' p' if ph else '',' lock' if lock else '',v,('<span class=e>%s</span>'%e) if e else '')
def mine(entries,boss=False,tail=''):
    # entries: list of (glyph,name)；奇数个补斜纹空格
    cells=''.join('<div class=gpi><div class=ic>%s</div><div class=tx>%s</div></div>'%e for e in entries)
    if len(entries)%2: cells+='<div class="gpi tge"></div>'
    rq=''
    if boss: rq='<div class=rqs><div><div class=k>注册申请</div><div class=n>0<i>人在等</i></div></div><div><div class=k>改单申请</div><div class=n>1<i>张在等</i></div></div></div>'
    return '<div class=gsec>业务工具</div><div class=gl style="margin:0 16px 12px">%s<div class=gp style="margin:0">%s</div></div><div class=gl style="margin:0 16px"><div class=setr><div class="ic" style="width:28px;height:28px;border-radius:9px;background:rgba(118,112,104,.14);text-align:center;line-height:28px;font-size:13px;color:#6A6358">铃</div>设置</div></div>'%(rq,cells)
def ucard(role): return '<div class=uc><div class=b1>山晋国贸</div><div class=b2>示例姓名</div><div class=b3>%s</div></div>'%role
def tag_st(s):
    return {'issued':tg('已出','am'),'paid':tg('已到账','ok'),'draft':tg('草稿','gr'),'void':tg('已作废','gr'),'active':tg('启用','ok'),'closed':tg('已停用','gr')}[s]

# ---- 样例数据（按 extconsign.js 的整数算法算）----
def mk(month,days_kg,rates):
    # days_kg: 每日日终千克列表；rates：[(from,fen)]
    y,m=month.split('-'); n=len(days_kg); sumkg=0; sumfen=0; norate=0; rows=[]
    for i,kg in enumerate(days_kg):
        d='%s-%02d'%(month,i+1); f=None
        for fr,fe in rates:
            if fr<=d: f=fe
        if f is None: norate+=1
        rows.append((d,kg,0 if f is None else f))
        if kg>0: sumkg+=kg; sumfen+=kg*(0 if f is None else f)
    return dict(days=rows,tonDays=sumkg/1000.0,amount=int(round(sumfen/1000.0)),noRate=norate)
RATES=[('2026-07-03',45),('2026-09-16',50)]
SEP=mk('2026-09',[12480]*9+[18480]*10+[11480]*11,RATES)
SEP1=mk('2026-09',[12480]*9+[18480]*2+[11480]*19,RATES)   # v1：把 9-20 的出库单误录成 9-12
AUG=mk('2026-08',[12480]*31,RATES)
JUL=mk('2026-07',[10000]*31,RATES)
JUL_TD='%.3f'%JUL['tonDays']
def money(x): return fen(x)+'<i>元</i>'
def mcell(k,v,u=''): return '<div class=cc><span class=k>%s</span><span class=v>%s%s</span></div>'%(k,v,('<u>%s</u>'%u) if u else '')
def mrow(*cs): return '<div class=cs>%s</div>'%''.join(cs)

frames={}   # page -> [(sub,title,api,phone)]
def add(pg,sub,title,api,ph): frames.setdefault(pg,[]).append((sub,title,api,ph))

# ===== W00 我的页入口对照 =====
add('W00','a','普通客户的「我的」','不变（未绑定外部单位）',U(ucard('客户')+mine([('✓','我的申请')])))
add('W00','b','库管的「我的」（非管理岗）','不变',U(ucard('库管')+mine([('✓','我的申请'),('表','收发存报表'),('订','装订清单')])))

# ===== W01 我的寄存货 =====
add('W01','a','外部账号「我的」：业务工具多一格「我的寄存」','只绑定了外部单位的客户账号可见',U(ucard('客户')+mine([('✓','我的申请'),('仓','我的寄存')])))
def stockrow(spec,tons,pc,rv,av,avp):
    return '<div class=row>'+rt(spec,'<span class=big2>%s<i>吨</i></span>'%tons)+mrow(mcell('件数',pc,'件'),mcell('已占用',rv,'吨'),mcell('可用',av,'吨'),mcell('可用件数',avp,'件'))+'</div>'
STK=gl(stockrow('Φ20 HRB400E','12.480','186','0.000','12.480','186')+stockrow('Φ25 HRB400E','3.020','44','1.500','1.520','22')+stockrow('Φ16 HRB400E','8.640','120','0.000','8.640','120'))
def mystock(closed):
    h=hd('我的寄存')
    t='<div class=ttl style="font-size:22px;display:flex;align-items:center;justify-content:space-between">晋南甲货栈%s</div>'%(tag_st('closed') if closed else '')
    sm=gl(mrow(mcell('在库合计','24.140','吨'),mcell('可用合计','22.640','吨')),'margin-bottom:12px;padding:12px 16px')
    return h+'<div class=pg>'+t+seg(['库存','流水','账单'],0)+sm+STK+'</div>'
add('W01','b','库存：规格、在库吨、件数、已占用、可用','qExtMine',U(mystock(False),ft(bt('申请出库',True))))
add('W01','c','货主已停用：库存照看，「申请出库」置灰','qExtMine（status=closed）',U(mystock(True),ft(bt('申请出库',True,True))))

# ===== W02 流水 =====
def frow(kind,spec,tons,pc,date,code,truck=''):
    return '<div class=row>'+rt('%s　%s'%(kind,spec),'<span class=big2 style="font-size:17px">%s<i>吨</i></span>'%tons)+mrow(mcell('件数',pc,'件'),mcell('日期',date),mcell('单号',code),mcell('车牌',truck or '—'))+'</div>'
FL=gl(frow('出库','Φ25 HRB400E','1.500','22','10-12','CK2610006','晋M·A1234')+frow('入库','Φ16 HRB400E','6.000','82','09-10','RK2609011')+frow('出库','Φ20 HRB400E','7.000','102','09-20','CK2609017','晋M·B5678'))
def flowpage(extra=''):
    return hd('我的寄存')+'<div class=pg><div class=ttl style="font-size:22px">晋南甲货栈</div>'+seg(['库存','流水','账单'],1)+'<div class=mon>全部月份 ▾</div>'+FL+'</div>'+extra
add('W02','a','流水：入库、出库逐条（只含已到日期的单）','qExtFlows',U(flowpage()))
add('W02','b','点「全部月份」半屏选月份','qExtFlows {month}',U(flowpage(),sheet('选月份','<div class=pk><span>全部月份</span><div class="rad on" style="margin-left:auto"></div></div><div class=pk><span>2026-10</span><div class=rad style="margin-left:auto"></div></div><div class=pk><span>2026-09</span><div class=rad style="margin-left:auto"></div></div><div class=pk><span>2026-08</span><div class=rad style="margin-left:auto"></div></div>')))

# ===== W03 账单列表（外部） =====
def brow(m,st,td,amt,issued,nr=0):
    t=tg('%d 天无费率'%nr,'am') if nr else ''
    return '<div class=row>'+rt('<span>%s</span>'%m,'<span>%s%s</span>'%(t+' ' if t else '',tag_st(st)))+mrow(mcell('吨·天',td),mcell('金额',fen(amt),'元'),mcell('出账日',issued))+'</div>'
BL=gl(brow('2026-09','issued','%.3f'%SEP['tonDays'],SEP['amount'],'10-02')+brow('2026-08','paid','%.3f'%AUG['tonDays'],AUG['amount'],'09-02')+brow('2026-07','paid',JUL_TD,JUL['amount'],'08-03',JUL['noRate']))
add('W03','a','仓储费账单列表：只含已出、已到账（草稿、作废看不到）','qExtBills',U(hd('我的寄存')+'<div class=pg><div class=ttl style="font-size:22px">晋南甲货栈</div>'+seg(['库存','流水','账单'],2)+BL+'</div>'))
add('W03','b','还没有账单时','qExtBills（list 为空）',U(hd('我的寄存')+'<div class=pg><div class=ttl style="font-size:22px">晋南甲货栈</div>'+seg(['库存','流水','账单'],2)+'<div style="text-align:center;padding:90px 0;font-size:15px;color:#766F65">暂无账单</div></div>'))

# ===== W04 账单详情（外部） =====
def ratetbl(rates): return gl(tr(['起始日','元/吨·天'],'1fr 1fr',h=True,rights=(1,))+''.join(tr([a,fen(b)],'1fr 1fr',rights=(1,)) for a,b in rates),'margin-top:12px')
def daytbl(rows,sw=()):
    return gl(tr(['日期','日终在库（吨）','元/吨·天'],'1fr 1fr 1fr',h=True,rights=(1,2))+''.join(tr([d[5:],tn(kg),fen(f)],'1fr 1fr 1fr',sw=(d in sw),rights=(1,2)) for d,kg,f in rows),'margin-top:12px')
def billhead(m,st,B_,extra=''):
    return gl('<div class=row>'+rt('<span style="font-size:17px">%s</span>'%m,tag_st(st))+mrow(mcell('吨·天','%.3f'%B_['tonDays']),mcell('金额',fen(B_['amount']),'元'),mcell('%s'%('到账日' if st=='paid' else '出账日'),extra))+'</div>')
add('W04','a','账单详情（已出）：吨·天、金额、分段费率、每日明细','qExtBill',U(hd('仓储费账单')+'<div class=pg>'+billhead('2026-09','issued',SEP,'10-02')+ratetbl(RATES)+daytbl(SEP['days'][:5])+'</div>'))
add('W04','b','已到账：到账日取代出账日','qExtBill（paidAt）',U(hd('仓储费账单')+'<div class=pg>'+billhead('2026-08','paid',AUG,'09-05')+ratetbl(RATES)+daytbl(AUG['days'][:5])+'</div>'))
add('W04','c','每日明细往下滑：费率段切换、在库变化','qExtBill（days）',U(hd('仓储费账单')+'<div class=pg style="padding-top:4px">'+daytbl(SEP['days'][12:21],sw=('2026-09-16',))+'</div>'))

# ===== W05 管理侧 名册 =====
add('W05','a','管理侧「我的」：业务工具多一格「外部寄存」','运维、公司领导、分公司领导、业务经理可见；库管不出',U(ucard('公司领导')+mine([('额','预付额度'),('结','月末试结'),('表','收发存报表'),('订','装订清单'),('寄','外部寄存')],boss=True)))
def adminhead(on): return hd('外部寄存')+'<div class=pg style="padding-top:2px">'+seg(['名册','待出账','账单'],on)
def unitrow(name,host,st,rate=None):
    cs=[mcell('对接单位',host)]+([mcell('现行费率',rate,'元/吨·天')] if rate else [])
    return '<div class="row%s">'%(' dim' if st=='closed' else '')+rt('<span>%s</span>'%name,tag_st(st))+mrow(*cs)+'</div>'
add('W05','b','名册：外部单位含已停用，现行费率','qExtConsignors',U(adminhead(0)+gl(unitrow('晋南甲货栈','贸易分公司','active','0.50')+unitrow('太行乙仓储','仓储物流分公司','active','0.45')+unitrow('汾河丙货运','建材分公司','closed','0.45'))+'</div>',ft(bt('新建单位',True))))
add('W05','c','业务经理（贸易分公司）看到的名册：只有本单位对接的，无费率、无新建','qExtConsignors（非运维、非领导：不给 rates）',U(adminhead(0)+gl(unitrow('晋南甲货栈','贸易分公司','active'))+'</div>'))

# ===== W06 新建/编辑 =====
add('W06','a','新建外部单位：全称、简称、对接单位','saveExtConsignor（无 id）',U(hd('新建外部单位')+'<div class=pg><div class="gl fm">'+fd('全称','晋南甲货栈')+fd('简称','晋南甲',cur=True)+fd('对接单位','贸易分公司 ▾')+'</div></div>',ft(bt('保存',True))))
add('W06','b','编辑：全称锁定，简称、对接单位、状态可改','saveExtConsignor（带 id、rev）',U(hd('编辑外部单位')+'<div class=pg><div class="gl fm">'+fd('全称','晋南甲货栈',lock=True)+fd('简称','晋南甲')+fd('对接单位','贸易分公司 ▾')+'<div class=fd><span class=l>状态</span><span class=i style="padding:6px 0">'+seg(['启用','停用'],0).replace('margin:0 0 12px','margin:0')+'</span></div></div></div>',ft(bt('保存',True))))
add('W06','c','改了对接单位保存后','saveExtConsignor 返回 onlyNewDocs',U(hd('编辑外部单位')+'<div class=pg><div class="gl fm">'+fd('全称','晋南甲货栈',lock=True)+fd('简称','晋南甲')+fd('对接单位','建材分公司 ▾')+'</div></div><div class=toast>已保存</div>',ft(bt('保存',True))))

# ===== W07 单位页与费率 =====
def unitpage(extra=''):
    return hd('晋南甲货栈')+'<div class=pg style="padding-top:2px">'+gl('<div class=lk><span>对接单位</span><span class=v>贸易分公司<span class=ar>›</span></span></div><div class=lk><span>状态</span><span class=v>启用<span class=ar>›</span></span></div><div class=lk><span>绑定账号</span><span class=v>示例客户甲<span class=ar>›</span></span></div>')+'<div class=gsec style="padding-left:6px">费率</div>'+gl(tr(['起始日','元/吨·天'],'1fr 1fr',h=True,rights=(1,))+tr(['2026-07-03','0.45'],'1fr 1fr',rights=(1,))+tr(['2026-09-16','0.50'],'1fr 1fr',rights=(1,)))+'</div>'
add('W07','a','单位页：对接单位、状态、绑定账号、费率段（只能往后加，没有改和删）','qExtConsignors（rates）',U(unitpage(),ft(bt('加一段',True))))
def rateform(frm,yuan,err=''):
    return '<div class="gl fm" style="margin-top:6px">'+fd('起始日',frm,cur=True)+fd('元/吨·天',yuan)+'</div>'+(('<div class="err in">%s</div>'%err) if err else '')
add('W07','b','加一段费率：起始日、元/吨·天（最多两位小数）','setExtFeeRate',U(unitpage(),sheet('加一段费率',rateform('2026-11-01','0.55'),bt('取消')+bt('保存',True))))
add('W07','c','起始日早于已出账单的下个月：被拒','setExtFeeRate 错误文案',U(unitpage(),sheet('加一段费率',rateform('2026-09-20','0.55','起始日不能早于 2026-10-01'),bt('取消')+bt('保存',True))))
add('W07','d','起始日不晚于最后一段：被拒','setExtFeeRate 错误文案',U(unitpage(),sheet('加一段费率',rateform('2026-09-10','0.55','起始日须晚于 2026-09-16'),bt('取消')+bt('保存',True))))

# ===== W08 绑定账号 =====
def acct(n,s,on): return '<div class=pk><div class="rad%s"></div><span>%s</span><span class=s>%s</span></div>'%(' on' if on else '',n,s)
add('W08','a','单位页点「绑定账号」半屏：选客户账号','bindExtUser {userId, consignorId}',U(unitpage(),sheet('绑定账号',acct('示例客户甲','已绑本单位',False)+acct('示例客户乙','未绑定',True)+acct('示例客户丙','未绑定',False),bt('取消')+bt('绑定',True))))
add('W08','b','点已绑账号：解绑（传空）','bindExtUser {consignorId:""}',U(unitpage(),sheet('解绑账号','<div style="font-size:15px;color:#2A251C;padding:6px 0 0">解绑 示例客户甲</div>',bt('取消')+bt('解绑',True))))
add('W08','c','选了非客户账号：被拒','bindExtUser 错误文案',U(unitpage(),sheet('绑定账号',acct('示例业务员丁','',True)+'<div class="err in">只能绑定客户账号</div>',bt('取消')+bt('绑定',True,True))))

# ===== W09 待出账与出账 =====
def duerow(name,host,months,closed=False):
    return '<div class="row%s">'%(' dim' if closed else '')+rt('<span>%s</span>'%name,tag_st('closed') if closed else '')+mrow(mcell('对接单位',host))+'<div class=mc>%s</div></div>'%''.join('<span>%s ›</span>'%m for m in months)
DUE=gl(duerow('晋南甲货栈','贸易分公司',['2026-09'])+duerow('太行乙仓储','仓储物流分公司',['2026-08','2026-09'])+duerow('汾河丙货运','建材分公司',['2026-09'],True))
add('W09','a','待出账：各单位还没出账的月份（点月份去出账）','qExtFeeDue',U(adminhead(1)+DUE+'</div>'))
add('W09','b','点月份半屏：生成账单草稿','genExtFeeBill {consignorId, month}',U(adminhead(1)+DUE+'</div>',sheet('生成 2026-09 账单','<div class="gl" style="padding:12px 16px">'+mrow(mcell('单位','晋南甲货栈'),mcell('月份','2026-09'))+'</div>',bt('取消')+bt('生成草稿',True))))
today_days=[(('2026-10-%02d'%(i+1)),12480 if i<9 else 11480,50) for i in range(17)]
pv_ton=sum(k for _,k,_ in today_days)/1000.0; pv_amt=int(round(sum(k*f for _,k,f in today_days)/1000.0))
add('W09','c','本月至今预估：只读，不写账','qExtFeePreview',U(hd('本月至今预估')+'<div class=pg style="padding-top:2px">'+gl('<div class=row>'+rt('<span style="font-size:17px">晋南甲货栈 2026-10</span>','')+mrow(mcell('算到','10-17'),mcell('吨·天','%.3f'%pv_ton),mcell('预估金额',fen(pv_amt),'元'))+'</div>')+daytbl(today_days[-5:])+'</div>'))
LST=gl(brow('2026-09','draft','%.3f'%SEP['tonDays'],SEP['amount'],'—').replace('<span>2026-09</span>','<span>晋南甲货栈　2026-09</span>')+brow('2026-08','paid','%.3f'%AUG['tonDays'],AUG['amount'],'09-02').replace('<span>2026-08</span>','<span>晋南甲货栈　2026-08</span>')+brow('2026-08','issued','301.500',int(round(301500*45/1000.0)),'09-02').replace('<span>2026-08</span>','<span>太行乙仓储　2026-08</span>'))
add('W09','d','账单列表：按月、按单位，状态标在行上','qExtFeeBills {month?, consignorId?}',U(adminhead(2)+'<div class=mon>全部月份 ▾</div>'+LST+'</div>'))
add('W09','e','日终在库为负：拒绝出账，列出要核的单号','genExtFeeBill 错误文案',U(adminhead(1)+DUE+'</div>',sheet('不能出账','<div class="err in" style="margin:0 0 8px">有 2 天日终在库为负</div><div class=gl style="padding:4px 16px">'+tr(['CK2609017','CK2609019'],'1fr 1fr')+'</div>',bt('知道了',True))))

# ===== W10 账单详情（管理侧） =====
def logs(rows): return gl(''.join('<div class=lg><span class=t>%s</span><span class=a><b>%s</b> %s<span>%s</span></span></div>'%r for r in rows),'margin-top:12px')
def adminbill(st,extra,logrows,ver='v2',nr=0,B_=SEP,month='2026-09',hostline=True):
    head=gl('<div class=row>'+rt('<span style="font-size:17px">晋南甲货栈 %s</span>'%month,'<span>%s %s</span>'%('<span class=ctype>%s</span>'%ver,tag_st(st)))+mrow(mcell('吨·天','%.3f'%B_['tonDays']),mcell('金额',fen(B_['amount']),'元'),mcell('对接单位','贸易分公司'))+'</div>')
    return hd('账单')+'<div class=pg style="padding-top:2px">'+head+logs(logrows)+'</div>'
L_GEN=('10-01 09:12','领导甲','生成账单','2026-09 合计 %s 元'%fen(SEP['amount']))
L_ISS=('10-02 10:05','领导甲','出账','2026-09 %s 元'%fen(SEP['amount']))
L_PAID=('10-08 15:30','运维乙','登记到账','2026-10-08 转账')
L_VOID=('10-03 11:20','领导甲','作废','9 月 20 日出库单日期录错')
add('W10','a','草稿（公司领导）：重算、出账','qExtFeeBill；genExtFeeBill / issueExtFeeBill',U(adminbill('draft','',[L_GEN]),ft(bt('重算'),bt('出账',True))))
add('W10','b','已出：登记到账、作废','qExtFeeBill；markExtFeePaid / voidExtFeeBill',U(adminbill('issued','',[L_GEN,L_ISS]),ft(bt('作废'),bt('登记到账',True))))
add('W10','c','已到账：无操作按钮','qExtFeeBill（paidAt）',U(adminbill('paid','',[L_GEN,L_ISS,L_PAID])))
add('W10','d','已作废（v1）：作废原因、人、时间；可重出新版','qExtFeeBill（voidReason、voidBy、voidAt）',U(hd('账单')+'<div class=pg style="padding-top:2px">'+gl('<div class=row>'+rt('<span style="font-size:17px">晋南甲货栈 2026-09</span>','<span><span class=ctype>v1</span> '+tag_st('void')+'</span>')+mrow(mcell('吨·天','%.3f'%SEP1['tonDays']),mcell('金额',fen(SEP1['amount']),'元'),mcell('对接单位','贸易分公司'))+'<div class=why><b>作废原因</b>9 月 20 日出库单日期录错</div></div>')+logs([L_GEN,L_ISS,L_VOID])+'</div>',ft(bt('重出新版',True))))
add('W10','e','点「登记到账」半屏：到账日期、备注','markExtFeePaid {paidAt, note}',U(adminbill('issued','',[L_GEN,L_ISS]),sheet('登记到账','<div class="gl fm" style="margin-top:6px">'+fd('到账日期','2026-10-08',cur=True)+fd('备注','转账')+'</div>',bt('取消')+bt('确认到账',True))))
add('W10','f','点「作废」半屏：原因至少两个字','voidExtFeeBill {reason}',U(adminbill('issued','',[L_GEN,L_ISS]),sheet('作废账单','<div class="gl fm" style="margin-top:6px">'+fd('原因','9 月 20 日出库单日期录错',cur=True)+'</div>',bt('取消')+bt('确认作废',True))))
add('W10','g','运维看同一张草稿：只有「重算」，没有「出账」','genExtFeeBill（运维可）；issueExtFeeBill（运维不可）',U(adminbill('draft','',[L_GEN]),ft(bt('重算',True))))

# ===== W11 版本链与重算差 =====
def ver(v,st,amt,sub,cur=False):
    return '<div class=vch><div class=rt><span class=spec>%s%s</span>%s</div>%s</div>'%(v,'　当前' if cur else '',tag_st(st),mrow(mcell('金额',fen(amt),'元'),mcell('说明',sub)))
add('W11','a','同月版本链：v1 作废 → v2 新版（旧版永远留着）','qExtFeeBill（replaces、replacedBy）',U(hd('晋南甲货栈 2026-09 版本')+'<div class=pg style="padding-top:2px">'+gl(ver('v2','issued',SEP['amount'],'替代 v1',True)+ver('v1','void',SEP1['amount'],'已被 v2 替代'))+'</div>'))
diff=7*100  # 仅示意：现单据重算比账单多 7.00 元
add('W11','b','已出账单与现单据重算的差（只读）','qExtFeeBill（recalc）',U(hd('晋南甲货栈 2026-09')+'<div class=pg style="padding-top:2px">'+gl('<div class=row>'+rt('与现单据重算对比','')+mrow(mcell('账单金额',fen(SEP['amount']),'元'),mcell('现重算',fen(SEP['amount']+diff),'元'),mcell('差','+'+fen(diff),'元'))+mrow(mcell('日终为负天数','0','天'),mcell('日期不对单据','0','张'))+'</div>')+'</div>'))

# ===== W12 内部代办：选货主 =====
add('W12','a','内部代办入库、提计划时选货主：多出「外部全称　寄存」','stockOwnerList',U(hd('选货主')+'<div class=pg style="padding-top:2px"></div>',sheet('货主','<div class=pk><div class="rad on"></div><span>自营</span></div><div class=pk><div class=rad></div><span>晋南甲货栈</span><span class=s>寄存</span></div><div class=pk><div class=rad></div><span>太行乙仓储</span><span class=s>寄存</span></div>',bt('取消')+bt('确定',True))))

TITLES={
 'W00':('我的页入口对照','非管理岗与普通客户的「我的」与现在一致','方案 §四、§六 6','普通客户、库管等非管理岗'),
 'W01':('我的寄存货','外部单位自己看货','方案 §〇 1、§四','绑定了外部单位的客户账号'),
 'W02':('流水','外部单位看入库出库','方案 §四','绑定了外部单位的客户账号'),
 'W03':('仓储费账单列表','外部单位看已出账单','方案 §〇 2、§五 5.2、§四','绑定了外部单位的客户账号'),
 'W04':('账单详情','分段费率、吨天、金额','方案 §五 5.1、5.2','绑定了外部单位的客户账号'),
 'W05':('外部单位名册','管理侧入口与名册','方案 §二、§五 5.4、§三','运维、公司领导全看；分公司领导、业务经理只看本单位对接的'),
 'W06':('新建与编辑单位','全称建好不改、对接单位可改','方案 §二、§五 5.4、§九 D','运维、公司领导'),
 'W07':('费率','只往后加的分段','方案 §二、§五 5.4、§九 D','运维、公司领导'),
 'W08':('绑定客户账号','把客户账号绑到外部单位','方案 §四、§五 5.4、§九 B','运维、公司领导'),
 'W09':('待出账与出账','待出账月份、本月预估、账单列表','方案 §五 5.3、§九 C E','运维、公司领导、分公司领导；业务经理只读'),
 'W10':('账单详情与状态','草稿、已出、已到账、已作废','方案 §五 5.2、5.3','公司领导、分公司领导；运维按钮少'),
 'W11':('版本链与重算差','作废后重出、旧版留着','方案 §九 C D','运维、公司领导、分公司领导'),
 'W12':('内部代办选货主','入库导入、提计划的货主下拉','方案 §三、§六 2','对接单位的业务经理、库管、本单位领导；公司领导'),
}
import math
for pg in sorted(frames):
    fs=frames[pg]; t=TITLES[pg]
    cells_=[cell('%s%s · %s　（%s）'%(pg,s,ti,api),p) for s,ti,api,p in fs]
    rows=[G(*cells_[i:i+3]) for i in range(0,len(cells_),3)]
    body=CSS10+CSS11+CSSW+''.join(rows)
    name='%s-%s'%(pg,t[0])
    hh=lib.page('%s　%s'%(pg,t[0]),'%s；%s；谁看得到：%s。样例数据均为虚构。'%(t[1],t[2],t[3]),body) if hasattr(lib,'page') else None
    n=min(3,len(cells_)); nrow=len(rows)
    gen.shot(hh,name,3*391+2*28+80 if n==3 else n*391+(n-1)*28+80,110+nrow*660+30)
    print(name,len(cells_))
