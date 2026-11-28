# -*- coding: utf-8 -*-
from common import *
import common
common.CSS+='''
.cs .br{padding:9px 14px 8px}.cs .br+.br{border-top:1px solid var(--line)}
.cs .h{display:flex;align-items:baseline}.cs .h b{font-size:15px;font-weight:700;color:var(--ink)}
.cs .h i{font-style:normal;margin-left:auto;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink)}.cs .h i u{text-decoration:none;font-size:12px;font-weight:600;color:var(--ink3);margin-left:2px}
.cs .id{display:flex;align-items:center;margin-top:3px;font-size:11px;color:var(--ink3);gap:8px}
.cs .nq{margin-top:7px}
.stp{display:flex;align-items:center;gap:4px;margin-top:10px;font-size:12px;font-weight:600;color:var(--ink4);flex-wrap:nowrap}
.stp span{white-space:nowrap}.stp .ok{color:var(--ink3)}.stp .ok::after{content:" ✓"}
.stp .cur{color:var(--ink);padding:0 9px;height:22px;line-height:22px;border-radius:11px;background:rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(30,36,40,.1);display:inline-flex;align-items:center;gap:5px}
.stp .cur::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--warnfg)}
.stp i{font-style:normal;color:var(--ink4);font-weight:400}
.wait{display:flex;align-items:center;margin-top:8px;font-size:12px;color:var(--ink3)}
.wait b{margin-left:auto;font-size:12px;font-weight:700;color:var(--ink2);font-variant-numeric:tabular-nums}
.pearl{width:34px;height:34px;border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.95),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;flex:none}
.grow{display:flex;align-items:center;min-height:54px;padding:0 14px;gap:12px}.grow+.grow{border-top:1px solid var(--line)}.grow b{font-size:16px;font-weight:600;color:var(--ink)}.grow .a{margin-left:auto;color:var(--ink4)}
'''
TABS=[('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')]
def sec(t,r=''): return '<div class="sec" style="display:flex">%s%s</div>'%(t,('<span style="margin-left:auto;font-weight:500">%s</span>'%r if r else ''))
def ic(p): return '<span class="pearl"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7C756A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">%s</svg></span>'%p
BOX='<path d="M3 8l9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/>'
def nq(*x,c=3): return '<div class="nq" style="--c:%d">'%c+''.join('<div><small>%s</small><b>%s<u>%s</u></b></div>'%y for y in x)+'</div>'
def steps(L,cur,done=True):
    o=[]
    for i,n in enumerate(L):
        o.append('<span class="%s">%s</span>'%('cur' if i==cur else ('ok' if i<cur else ''),n))
    return '<div class="stp">'+'<i>›</i>'.join(o)+'</div>'
def f_entry():
    t='<div class="pg" style="padding-top:2px"><div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+uc('晋城分公司','张某某','业务经理','138****5521')+'<div style="height:10px"></div>'+sec('业务工具')
    t+='<div class="card2 nb"><div class="grow">'+ic('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>')+'<b>我的申请</b><span class="a">›</span></div><div class="grow">'+ic('<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>')+'<b>报表</b><span class="a">›</span></div></div>'
    t+=sec('单位寄存')+'<div class="card2 nb"><div class="grow" style="min-height:62px">'+ic(BOX)+'<b>单位寄存货</b><span class="a">›</span></div></div></div>'+tabbar(TABS,3)+mk(1,342,520)
    return frame('','我的 · 业务经理 · 单位寄存货入口',t,['入口在业务经理「我的」页，独立一组「单位寄存」，与自营业务工具分开；ROLE_TABS、看板不动'])
def stock(cls):
    rows=[('HRB400E Φ18','36.500','30.300','48',1),('HRB400E Φ20','12.000','7.200','16',1),('HRB400E Φ25','18.800','核对中','25',0)]
    def one(r):
        big='<i style="%s">%s%s</i>'%('color:var(--warnfg)' if r[4] else 'color:var(--ink3);font-size:18px',r[2],'<u>吨</u>' if r[4] else '')
        return '<div class="br"><div class="h"><b>%s</b>%s</div>%s</div>'%(r[0],big,nq(('件数',r[3],'件'),('账面',r[1],'吨'),('可用',r[2] if r[4] else '—','吨' if r[4] else ''),c=3))
    c=''.join(one(r) for r in rows)
    pills='<div style="display:flex;gap:8px;margin:4px 0 12px">'+''.join('<span class="chip" style="padding:0 14px;height:32px;font-size:13px;%s"><span class="dot %s" style="width:6px;height:6px"></span>%s</span>'%('color:var(--ink);font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.66))' if on else '','d-i' if on else 'd-g',n) for n,on in [('晋城分公司 ▾',1)])+'</div>'
    t='<div class="pg cs" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div><div class="lt" style="padding-bottom:2px"><h1 style="font-size:28px">单位寄存货</h1></div>'+pills+seg(['结存','入库','出库','流水'],0)+'<div style="height:10px"></div><div class="card2 nb">'+c+'</div><div style="display:flex;gap:10px;margin-top:12px"><div class="btn" style="flex:1">申请入库</div><div class="btn line" style="flex:1">申请出库</div></div></div>'
    lg=None
    if not cls: t+=mk(1,350,180)+mk(2,350,330)+mk(3,350,590); lg=['结存按单位、规格；一行＝一个规格，右上大号＝可用吨数（小于账面琥珀色、核对中不出数），下面三格件数、账面、可用，词照现有客户存货页；全页无任何金额','结存／入库／出库／流水四段，同一页内切换','申请入口两颗胶囊，主次分明']
    return frame(cls,'单位寄存货 · 主页（结存）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def apply(direction,L,cur,who,wait,spec,ton,pcs,plate,day,op):
    c='<div class="card2 nb cs" style="padding:12px 16px"><div class="mr"><b style="font-size:13px;color:var(--ink3)">%s</b><span class="tag w" style="margin-left:auto">待%s</span></div>'%(direction,who)
    c+='<div class="h" style="margin-top:6px"><b>%s</b><i>%s<u>吨</u></i></div><div class="id"><span class="plate" style="font-size:12px">%s</span><span>晋城分公司</span></div>'%(spec,ton,plate)
    c+=nq(('件数',pcs,'件'),('日期',day,''),('经办',op,''))
    c+=steps(L,cur)+'<div class="wait">现在在<b style="margin-left:6px;margin-right:auto;font-weight:700">%s</b>等了 <b style="margin-left:4px">%s</b></div></div>'%(who,wait)
    return c
def f_in():
    c=apply('入库申请',['建龙','采购岗','库管'],1,'采购岗','1 天','HRB400E Φ18','6.200','48','晋A·12345','10-03','张某某')
    c2=apply('入库申请',['建龙','采购岗','库管'],2,'库管','2 小时','HRB400E Φ25','18.800','25','晋A·66012','10-02','张某某')
    t='<div class="pg" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div><div class="lt" style="padding-bottom:2px"><h1 style="font-size:28px">入库申请</h1></div>'+seg(['进行中','已办完'],0)+'<div style="height:10px"></div>'+c+'<div style="height:10px"></div>'+c2+'</div>'+mk(1,350,270)
    return frame('','单位寄存货 · 入库申请（建龙 → 采购岗 → 库管）',t,['每张申请带三节点进度：已过 ✓、当前＝白玻璃胶囊＋琥珀点、未到灰字；底行写现在在谁手里、等了多久'])
def f_out():
    c=apply('出库申请',['业务经理','领导','库管','闻喜库'],1,'领导','5 小时','HRB400E Φ18','4.800','16','晋H·12345','10-03','张某某')
    c2=apply('出库申请',['业务经理','领导','库管','闻喜库'],3,'闻喜库','1 天','HRB400E Φ20','12.000','16','晋H·67890','10-02','张某某')
    t='<div class="pg" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div><div class="lt" style="padding-bottom:2px"><h1 style="font-size:28px">出库申请</h1></div>'+seg(['进行中','已办完'],0)+'<div style="height:10px"></div>'+c+'<div style="height:10px"></div>'+c2+'</div>'+mk(1,350,270)
    return frame('','单位寄存货 · 出库申请（业务经理 → 领导 → 库管 → 闻喜库）',t,['同入库，四节点；节点名照现有岗位，流程不增不减'])
def cover(kind,code,big,plate,sub):
    return '<div class="ac nb" style="border-radius:22px;margin-bottom:10px"><div class="top"><div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;font-weight:700;padding:3px 13px;border-radius:13px;background:rgba(255,255,255,.18);color:#fff"><span class="dot" style="background:var(--in-fill);width:7px;height:7px;margin-right:5px"></span>%s</span><span class="no" style="margin-left:auto">%s</span></div><div style="display:flex;align-items:flex-end;margin-top:12px"><span style="font-size:42px;font-weight:700;line-height:1">%s<small style="font-size:14px;font-weight:500;margin-left:4px;color:rgba(255,255,255,.8)">吨</small></span><span class="plate" style="margin-left:auto;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.4)">%s</span></div><div style="font-size:12px;color:rgba(255,255,255,.75);margin-top:6px;display:flex;gap:8px"><span>%s</span><span style="margin-left:auto">48 件</span></div></div></div>'%(kind,code,big,plate,sub)
def kvv(rows): return '<div class="grp card2" style="margin-bottom:10px">'+''.join('<div class="row" style="min-height:46px"><span class="k">%s</span><span class="v">%s</span></div>'%(x[0],x[1]) for x in rows)+'</div>'
def f_det(cls):
    t='<div class="pg" style="padding-top:2px">'+cover('寄存入库单','RK-0918','6.200','晋A·12345','晋城分公司')+'<div style="padding:4px 8px 10px;font-size:13px;color:var(--ink2)"><span class="dot d-w"></span>待采购岗</div>'+kvv([('货权单位','晋城分公司',''),('规格','HRB400E Φ18',''),('日期','10-03',''),('经办','张某某','')])+'<div class="card2 nb" style="padding:12px 16px">'+steps(['建龙','采购岗','库管'],1)+'</div><div class="card2 nb" style="margin-top:10px"><div class="ln" style="padding:12px 16px">更正记录<span style="margin-left:auto;color:var(--ink4)">›</span></div></div></div>'
    lg=None
    if not cls: t+=mk(1,350,130); lg=['版式 D＝单位寄存货详情：封面深色玻璃块（吨数、车牌、单位、件数），下接状态、信息格、节点进度、更正记录；全页无金额']
    return frame(cls,'单位寄存货 · 详情（版式 D）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def slot(t,done):
    if done: return '<div style="flex:1;height:92px;border-radius:12px;background:linear-gradient(135deg,rgba(111,140,123,.55),rgba(92,112,100,.70));box-shadow:inset 0 1px 0 rgba(255,255,255,.45);display:flex;align-items:flex-end;padding:8px;font-size:15px;font-weight:600;color:#fff">%s ✓</div>'%t
    return '<div style="flex:1;height:92px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(60,66,72,.14);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--ink2);gap:4px;border:1px dashed var(--ink4)"><span style="font-size:22px">＋</span>%s</div>'%t
def wcard():
    return '<div class="card2 nb"><div class="row" style="min-height:56px"><span class="plate" style="font-size:17px;padding:4px 10px">晋H·12345</span><span class="v" style="margin-left:12px;font-size:16px">李师傅</span><span class="chip warn">待上传</span></div><div class="row" style="min-height:44px"><span class="tag">单位寄存货</span><span class="v" style="margin-left:8px;font-size:14px">晋城分公司</span></div><div class="row" style="min-height:48px;font-size:16px"><span class="v" style="font-weight:500">HRB400E Φ18</span><span style="font-weight:600">4.800 吨</span></div><div style="padding:10px 12px"><div class="btn" style="height:52px;font-size:17px">上传凭证</div></div></div>'
def f_wx(cls):
    t='<div class="pg"><div class="lt"><h1>提货任务</h1></div><div class="seg g2" style="height:52px"><b class="on" style="font-size:16px">待上传</b><b style="font-size:16px">已完成</b><b style="font-size:16px">库存</b></div><div style="height:10px"></div>'+wcard()+'</div>'+tabbar([('☰','提货任务')],0)
    lg=None
    if not cls: t+=mk(1,342,185); lg=['闻喜库寄存货提货任务（出库链末端：业务经理→领导→库管→闻喜库）：作业链、步骤、上传凭证不动，只换 V2 材质；任务卡加「单位寄存货」标识＋单位名；无 AI 入口']
    return frame(cls,'闻喜库 · 寄存货提货任务 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_wxs(cls):
    sh='<div class="mask"></div><div class="sheet" style="height:560px"><div class="sh-hd">上传凭证<i>✕</i></div><div style="padding:14px 16px 0"><div style="display:flex;gap:10px;margin-bottom:10px">%s%s</div><div style="display:flex;gap:10px">%s%s</div><div class="gh">实发件数</div><div class="grp"><div class="row" style="min-height:54px"><span class="v">HRB400E Φ18</span><span style="font-size:17px;font-weight:600">48<span class="unit">件</span></span></div></div><div style="display:flex;align-items:center;gap:12px;margin-top:14px"><span class="chip warn" style="height:30px">还差 2 组</span><div class="btn dis" style="flex:1;height:54px">提交</div></div></div></div>'%(slot('盖章提货单',1),slot('盖章出库单',1),slot('车头照片',0),slot('车尾照片',0))
    t='<div class="pg"><div class="lt"><h1>提货任务</h1></div>'+wcard()+'</div>'+sh
    lg=None
    if not cls: t+=mk(1,335,690); lg=['上传凭证弹层照现有：四组照片＋实发件数，别的不加']
    return frame(cls,'闻喜库 · 寄存货提货任务 · 上传凭证 · '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_corr():
    def cr(who,t,rows,why):
        return '<div class="br"><div class="h"><b style="font-size:14px">%s</b><span style="margin-left:auto;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums">%s</span></div><div class="nq" style="--c:2;margin-top:7px">%s</div><div style="margin-top:6px;font-size:12px;color:var(--ink2)">原因：%s</div></div>'%(who,t,''.join('<div><small>%s 前值</small><b>%s<u>%s</u></b></div><div><small>%s 后值</small><b class="up">%s<u>%s</u></b></div>'%(r[0],r[1],r[3],r[0],r[2],r[3]) for r in rows),why)
    c=cr('马某某','10-03 09:12',[('重量','6.200','6.080','吨')],'磅单复核差 0.120 吨')
    c2=cr('张某某','10-02 16:40',[('件数','48','46','件')],'现场少卸 2 件')
    t='<div class="pg cs" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div><div class="lt" style="padding-bottom:2px"><h1 style="font-size:28px">更正流水</h1></div><div class="card2 nb">'+c+c2+'</div></div>'+mk(1,350,200)
    return frame('','单位寄存货 · 更正流水（只追加，不覆盖）',t,['每条更正：经办人、时间；前值、后值两格对齐；原因一行；已确认流水不改不删，只追加'])
if __name__=='__main__': write('20-单位寄存货',[f_entry(),stock(''),stock('lite'),f_in(),f_out(),f_det(''),f_det('lite'),f_wx(''),f_wxs(''),f_corr()])
