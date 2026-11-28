# -*- coding: utf-8 -*-
# 26 invoice / sfc / dayin / aistats 无图页补画（V2 换肤，字段与 wxml/js 一致，只做视觉与状态）。数据均为合成。
from common import *
import common
from p22 import *
common.CSS+='''
.vd{display:flex;align-items:center;gap:10px;height:46px;border-radius:23px;padding:0 18px;margin:12px 0;font-size:15px;font-weight:600;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.10),0 8px 20px rgba(30,36,40,.10);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6)}
.lite .vd{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.ckc{flex:none;width:20px;height:20px;border-radius:10px;background:linear-gradient(180deg,#6F8A7B,#46594E);color:#fff;font-size:12px;display:inline-flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.lite .ckc{background:#46594E;box-shadow:none}
.cr2{display:flex;align-items:center;min-height:52px;padding:0 16px;gap:10px;border-top:1px solid var(--line)}
.cr2.f{border-top:0}
.cr2 .l{flex:1;font-size:14px;line-height:1.35}.cr2 .s{font-size:14px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}.cr2 .s.bad{color:var(--out)}.cr2 .s.ok{color:var(--ink-g)}
.cd{padding:0 16px 12px}
.ctt{font-size:17px;font-weight:700;padding:14px 16px 8px}
.iv{display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:1px solid var(--line)}.iv:first-child{border-top:0}
.iv .n{flex:1;min-width:0}.iv .n b{display:block;font-size:15px;font-variant-numeric:tabular-nums}.iv .n small{font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}
.iv .amt{font-size:16px;font-weight:700;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.gt{display:grid;grid-template-columns:72px 1fr 1fr;gap:0 10px;align-items:start;padding:11px 16px;border-top:1px solid var(--line);font-size:14px}
.gt.h{font-size:11px;font-weight:600;color:var(--ink3);border-top:0;padding-bottom:6px}.gt.h div:not(:first-child){text-align:right}
.gt .c{display:flex;flex-direction:column;gap:2px;font-size:13px;font-variant-numeric:tabular-nums}.gt .c span{display:flex;justify-content:space-between;gap:6px}.gt .c i{font-style:normal;font-size:11px;color:var(--ink4);font-weight:600}.gt .c .d{color:var(--out);font-weight:700}
.gt .sp0{font-weight:600;line-height:1.35}
.kc{display:grid;grid-template-columns:1fr 1fr;gap:20px 16px;padding:18px 16px 16px}
.kc .k{font-size:12px;font-weight:600;color:rgba(255,255,255,.78)}.kc .v{font-size:28px;font-weight:700;line-height:1.2;margin:2px 0 4px;font-variant-numeric:tabular-nums;color:#fff}
.sw{flex:none;width:46px;height:28px;border-radius:14px;background:linear-gradient(180deg,#5E7C69,#436E4D);position:relative;margin-left:auto;box-shadow:inset 0 1px 2px rgba(0,0,0,.25)}
.sw::after{content:'';position:absolute;right:2px;top:2px;width:24px;height:24px;border-radius:12px;background:#fff;box-shadow:0 2px 4px rgba(0,0,0,.25)}
.sw.off{background:rgba(120,124,128,.35)}.sw.off::after{right:auto;left:2px}
.meter{height:5px;border-radius:3px;background:rgba(60,66,72,.12);margin-top:8px;overflow:hidden}.meter i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#6F8A7B,#46594E)}.meter.w i{background:#B59B62}.meter.f i{background:#B0584A}
.lr{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 16px;font-size:15px;border-top:1px solid var(--line)}.lr:first-child{border-top:0}.lr .lk{flex:1;font-weight:600}.lr .lo{color:var(--ink3);font-variant-numeric:tabular-nums}
.th{display:grid;grid-template-columns:1fr 48px 110px;gap:0 8px;padding:12px 16px 6px;font-size:11px;font-weight:600;color:var(--ink3)}.th div:not(:first-child){text-align:right}
.fr3{display:grid;grid-template-columns:1fr 48px 110px;gap:0 8px;align-items:center;padding:10px 16px;border-top:1px solid var(--line);font-size:15px}.fr3 .nn{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.fr3 .o{display:flex;justify-content:flex-end}
.fr3 .mini{margin:0;gap:12px;justify-content:flex-end}
.big2{display:flex;justify-content:center;align-items:center;height:46px;border-radius:23px;font-size:17px;font-weight:600}
.bt{display:flex;align-items:center;justify-content:center;height:52px;border-radius:26px;font-size:17px;font-weight:600}
.pfloat{position:absolute;left:16px;right:16px;bottom:24px;z-index:30}
.ohd{display:flex;align-items:center;gap:8px;padding:13px 16px 6px}.ohd .pl{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}.ohd .cd2{font-size:12px;color:var(--ink3)}.ohd .a{margin-left:auto;color:var(--ink4);font-size:18px}
.it4{display:grid;grid-template-columns:1fr 62px 62px 96px;gap:0 6px;align-items:center;padding:9px 16px;border-top:1px solid var(--line);font-size:14px;font-variant-numeric:tabular-nums}.it4 div:not(:first-child){text-align:right}.it4.h{font-size:11px;font-weight:600;color:var(--ink3);border-top:0;padding:4px 16px 6px}.it4.s{font-weight:700;background:rgba(255,255,255,.18)}
.it4 em{font-style:normal;font-size:10.5px;color:var(--ink3);margin-left:3px;font-weight:600}
.okt{position:absolute;left:96px;right:96px;top:520px;z-index:41;border-radius:28px;padding:22px 16px;text-align:center;font-size:16px;font-weight:600;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.72),rgba(246,246,244,.55));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,0 14px 34px rgba(30,36,40,.18)}
.okt .ckc{width:44px;height:44px;border-radius:22px;font-size:22px;margin-bottom:10px}
.lite .okt{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.nopm{position:absolute;left:40px;right:40px;top:330px;height:56px;border-radius:28px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:var(--ink2);background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 8px 20px rgba(30,36,40,.10)}
.lite .nopm{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none}
.foot2{position:absolute;left:16px;right:16px;bottom:24px;z-index:30;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--ink2);background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,66,72,.10),0 10px 26px rgba(30,36,40,.14);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6)}
.lite .foot2{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.ofade{opacity:.62}
'''
# ---------- 通用件 ----------
def NT(text,dot='d-e',right=''):
    return '<div class="card2 nb" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot %s"></span><b style="font-weight:600;line-height:1.4">%s</b>%s</div></div>'%(dot,text,right)
def MODAL(bg,title,body,h=270):
    return bg+'<div class="mask"></div><div class="sheet" style="height:%dpx;top:auto"><div class="sh-hd">%s</div><div style="padding:16px;font-size:15px;line-height:1.5">%s</div><div style="display:flex;justify-content:center"><div class="btn" style="width:200px">确定</div></div></div>'%(h,title,body)
def UNK(bg,form=False):
    return bg+'<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上%s</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'%('，填的内容都还在' if form else '')
def STALE(): return NT('数据截至 10-02 18:00','d-w','<span class="tag w" style="margin-left:auto">刷新</span>')
def PILL(t,cls='',extra=''): return '<div class="bt btn %s" style="%s">%s</div>'%(cls,extra,t)
def NQ3(*x,w='.8fr .8fr 1.6fr'):
    return nq(*x).replace('--c:%d'%len(x),'grid-template-columns:%s'%w)

# =================== invoice 发票对账 ===================
FN='发票压缩包-0930.zip'
def inv_up(re=True,fn=FN):
    return card(bn('⇪','重新选择发票压缩包' if re else '上传建龙进项发票',fn if fn else '','›'),'padding:0;margin-bottom:12px')
def inv_head():
    return '<div class="card2 dk hd2"><div class="k">某某钢铁有限公司</div><div style="font-size:15px;font-weight:500;margin-top:6px;font-variant-numeric:tabular-nums">结算日 2026-09-01 ~ 2026-09-30</div><div style="margin-top:14px">'+NQ3(('张发票','12'),('份 PDF','12'),('含税合计','¥1,286,400.00'))+'</div></div>'
def crow(l,ok,t,f=False):
    return '<div class="cr2%s"><span class="l">%s</span><span class="dot %s" style="margin:0 -4px 0 0"></span><span class="s %s">%s</span></div>'%(' f' if f else '',l,'d-i' if ok else 'd-e','ok' if ok else 'bad',t)
def inv_checks(bad=False):
    t='<div class="ctt">发票和单据对一遍</div>'
    if not bad:
        t+=crow('发票自身核对（明细、票面、移交单）',True,'一致',True)
        t+=crow('发票含税与结算含税',True,'对平')+'<div class="cd">'+nq(('发票','¥1,286,400.00'),('结算','¥1,286,400.00'),c=2)+'</div>'
        t+=crow('逐规格（数量 + 含税）',True,'全部对上')
    else:
        t+=crow('发票自身核对（明细、票面、移交单）',False,'不一致',True)+'<div class="cd">'+nq(('发票明细与票面合计差','120.00'),('票面与移交单差','0.00'),c=2)+'</div>'
        t+=crow('发票含税与结算含税',False,'差 −3,450.00')+'<div class="cd">'+nq(('发票','¥1,286,400.00'),('结算','¥1,289,850.00'),c=2)+'</div>'
        t+=crow('逐规格（数量 + 含税）',False,'2 项有差异')
    return card(t,'padding:0')
def inv_list(n=2):
    rows=[('JX-0930-0011','09-12','¥8,120.40','¥ 62,465.40'),('JX-0930-0012','09-18','¥9,310.15','¥ 71,617.65')][:n]
    return '<div class="sec">发票（12 张）</div>'+card(''.join('<div class="iv"><div class="n"><b>%s</b><small>%s</small></div>%s<div class="amt">%s</div></div>'%(a,b,mini(('税额',c)),d) for a,b,c,d in rows),'padding:0')
def gcell(i,s,d=None):
    return '<div class="c"><span><i>票</i>%s</span><span><i>结</i>%s</span>%s</div>'%(i,s,'<span class="d"><i>Δ</i>%s</span>'%d if d else '')
def inv_rows():
    h='<div class="gt h"><div>规格</div><div>数量（票 / 结）</div><div>含税（票 / 结）</div></div>'
    r=lambda sp,tag,q,m,bad=False:'<div class="gt"><div class="sp0">%s%s</div>%s%s</div>'%(sp,'<div style="margin-top:4px">%s</div>'%gc(tag,'e') if tag else '',q,m)
    b=r('Φ25','',gcell('80.000','80.000'),gcell('244,000.00','244,000.00'))
    b+=r('Φ22','仅发票',gcell('12.500','0.000','12.500'),gcell('38,125.00','0.00','38,125.00'))
    b+=r('Φ18','仅结算',gcell('0.000','12.500','−12.500'),gcell('0.00','38,125.00','−38,125.00'))
    return '<div class="card2 nb" style="padding:0"><div class="ctt" style="display:flex">逐规格明细（3 个规格） ▲</div>'+h+b+'</div>'
def inv_collapsed():
    return card('<div class="ctt">逐规格明细（3 个规格） ▼</div>','padding:0')
FADE='<div class="fadeb"></div>'
def I_main(cls=''):
    t=pg(h1('发票对账')+inv_up()+inv_head()+'<div class="vd"><span class="ckc">✓</span>发票与结算一致</div>'+inv_checks()+inv_list(2)+inv_collapsed(),back='‹ 返回')+FADE+'<div class="pfloat">'+PILL('核销 · 标记建龙票已核')+'</div>'
    if not cls: t+=mk(1,350,100)+mk(2,350,210)+mk(3,350,290)+mk(4,350,720)
    lg=None if cls else ['上传卡只给采购岗（js:37、wxml:8）；选过文件写「重新选择发票压缩包」','批次头＝深玻璃块，三格数（张发票／份 PDF／含税合计）','结论条＝玻璃胶囊；三行勾稽状态点＋原文结论，金额拆数格','「核销 · 标记建龙票已核」＝悬浮胶囊（wxml:107）；只读岗无此键']
    return frame(cls,'发票对账 · 默认（对平，采购岗）'+('' if not cls else ' · .lite 降级态'),t,lg)
def I_diff():
    t=pg(h1('发票对账')+inv_head()+'<div class="vd"><span class="dot d-e" style="margin:0"></span>存在差异，请核对</div>'+inv_checks(True),back='‹ 返回')+'<div class="foot2">存在差异，处理后方可核销</div>'+mk(1,350,200)+mk(2,350,330)
    return frame('','发票对账 · 存在差异（领导只读，无上传卡）',t,['结论条换状态点＋「存在差异，请核对」；差值照原句，两个数拆数格：「发票明细与票面合计差」「票面与移交单差」（wxml:49）','差额用「差 −3,450.00」、「2 项有差异」；底部「存在差异，处理后方可核销」＝悬浮玻璃条（wxml:108），不出现核销键'])
def I_rows():
    t=pg(inv_list(2)+inv_rows(),back='‹ 返回',top=8)+'<div class="foot2">存在差异，处理后方可核销</div>'+mk(1,350,70)+mk(2,350,250)
    return frame('','发票对账 · 逐规格明细展开（下滑后）',t,['发票列表：票号、日期，「税额」一格数，右侧含税金额（wxml:70-78）','逐规格明细：票／结分行，差额带 Δ；规格后「仅发票」「仅结算」小胶囊，数量与含税各一列（wxml:82-100）'])
def I_empty():
    t=pg(h1('发票对账')+inv_up(False,''),back='‹ 返回')+'<div style="margin-top:-10px">'+exb('暂无发票核对记录')+'</div>'
    return frame('','发票对账 · 空态',t+mk(1,350,200),['空态原文「暂无发票核对记录」（wxml:13）；上传卡仍在（采购岗）'])
def I_fail():
    t=pg(h1('发票对账')+inv_up()+NT('服务暂不可用，请稍后再试或联系管理员')+'<div class="sk" style="height:110px"></div><div class="sk"></div>',back='‹ 返回')
    return frame('','发票对账 · 读取失败',t+mk(1,350,230),['失败句取 invoice js:76；选错文件类型另一句 js:46、解析失败 js:89，样式同；结论、金额一概不出，不写 0、不写「暂无」'])
def I_unk():
    bg=pg(h1('发票对账')+inv_up()+inv_head()+'<div class="vd"><span class="ckc">✓</span>发票与结算一致</div>'+inv_checks(),back='‹ 返回')
    return frame('','发票对账 · 结果未明（点核销后）',UNK(bg)+mk(1,350,620),['核销走 settleFlow（js:196），回 unknown 时共用层原文（api.js:298），核销不是表单，不加「填的内容都还在」；页面不再弹别的（js:199）'])
def I_done():
    d=card('<div style="padding:16px"><div style="display:flex;align-items:center;gap:10px;font-size:20px;font-weight:700"><span class="ckc">✓</span>已对账并核销</div><div style="margin-top:14px">'+nq(('采购已对建龙票','12','张'),('含税','¥1,286,400.00'),c=2)+'</div><div style="margin-top:12px;display:flex;align-items:center;font-size:14px"><span class="dot d-w" style="margin:0 8px 0 0"></span>有 2 项规格跨多张发票，需人工确认</div><div style="margin-top:14px">'+PILL('撤销核销','line','height:46px;border-radius:23px')+'</div></div>','')
    t=pg(h1('发票对账')+inv_up()+d,back='‹ 返回')+'<div class="okt"><div class="ckc" style="margin:0 auto 10px">✓</div>已核销</div>'+mk(1,350,300)+mk(2,350,460)
    return frame('','发票对账 · 核销完成',t,['完成卡：「已对账并核销」，两格数（采购已对建龙票／含税）；「有 N 项规格跨多张发票，需人工确认」＝琥珀点一行（wxml:112-119）；「撤销核销」＝次要胶囊，仅采购岗','成功反馈＝共用对勾玻璃块，文字「已核销」；已核过显示「本批已核销」（js:212）。wxml:120 灰字说明句未画，见待审核定'])
def I_nomatch():
    d=card('<div style="padding:16px"><div style="font-size:20px;font-weight:700;color:var(--ink3)">未匹配到任何采购单</div><div style="margin-top:8px;font-size:15px">该区间无可匹配的采购单，未核销</div></div>','')
    bg=pg(h1('发票对账')+inv_up()+d,back='‹ 返回')
    t=MODAL(bg,'没有匹配到任何采购单','这批发票的发货日区间内，一张能对上的采购单都没有找到（规格或日期对不上）。没有盖上任何票号，请核对后重试。',330)
    return frame('','发票对账 · 没有匹配到（失败弹窗）',t+mk(1,350,200),['未匹配不是成功：灰字标题、无对勾、无撤销；弹窗原文 js:209-210，只有「确定」'])
def I_fail2():
    bg=pg(h1('发票对账')+inv_up()+inv_head()+'<div class="vd"><span class="ckc">✓</span>发票与结算一致</div>'+inv_checks(),back='‹ 返回')+'<div class="pfloat">'+PILL('核销 · 标记建龙票已核')+'</div>'
    return frame('','发票对账 · 没能核销（失败弹窗）',MODAL(bg,'没能核销','请稍后重试',240)+mk(1,350,620),['弹窗标题 js:200（服务端原因优先，缺省「请稍后重试」）；另「核销失败」js:218、「没能撤销」js:174，同款弹窗；失败后核销键恢复可点'])

# =================== sfc 收发存报表 ===================
def sfc_card(quick=0,s='2026-09-01',e='2026-09-30'):
    t='<div class="sec" style="padding-top:14px">统计期间</div><div style="padding:0 12px 8px">'+seg(['本月','上月'],quick)+'</div>'+rowk('开始',s+'',a=True,kw=84)+rowk('结束',e+'',a=True,kw=84)
    return card(t,'padding:0')
def link(): return '<div style="display:flex;justify-content:center;margin-top:16px"><div class="btn line" style="width:220px;height:46px;border-radius:23px;font-size:17px">去导装订清单 ›</div></div>'
def S_main(cls='',note=False,quick=0,busy=False,s='2026-09-01',e='2026-09-30'):
    n=NT('已认出这是收发存报表','d-i') if note else ''
    t=pg(h1('收发存报表')+n+sfc_card(quick,s,e)+link(),back='‹ 返回')+'<div class="pfloat">'+PILL('生成中…' if busy else '生成收发存报表','dis' if busy else '')+'</div>'
    if not cls and not note and not busy: t+=mk(1,350,150)+mk(2,350,220)+mk(3,350,720)+mk(4,350,380)
    lg=None if (cls or note or busy) else ['权限：库管、领导、运维可用（sfc js:39）；其余岗位见「无权」帧','「统计期间」：本月／上月玻璃分段，开始／结束两行日期（点开微信日期选择器）','「生成收发存报表」＝悬浮 17 号胶囊（wxml:25）；生成中变灰写「生成中…」','「去导装订清单 ›」＝次要胶囊（wxml:28）']
    return frame(cls,'收发存报表 · '+('默认' if not (note or busy) else ('已认出报表' if note else '生成中'))+('' if not cls else ' · .lite 降级态'),t,lg)
def S_toast(txt,s='2026-09-30',e='2026-09-01'):
    bg=pg(h1('收发存报表')+sfc_card(-1,s,e)+link(),back='‹ 返回')+'<div class="pfloat">'+PILL('生成收发存报表')+'</div>'
    return bg+'<div class="tst" style="top:330px">%s</div>'%txt
def S_busy():
    f=S_main(busy=True)
    return f.replace('</div></div></div><div class="gut2"','</div></div></div><div class="gut2"',1)
def S_loading():
    bg=pg(h1('收发存报表')+sfc_card(0)+link(),back='‹ 返回')+'<div class="pfloat">'+PILL('生成中…','dis')+'</div>'
    return frame('','收发存报表 · 生成中',bg+'<div class="okt" style="top:520px;padding:26px 16px">生成中</div>'+mk(1,350,720),['点生成后按钮变灰写「生成中…」（wxml:25），同时微信系统加载提示「生成中」，再「下载中」（utils/xls.js:6、17）；期间不可重复点'])
def S_note():
    return S_main('',True,0)
def S_err():
    bg=pg(h1('收发存报表')+sfc_card(0)+link(),back='‹ 返回')+'<div class="pfloat">'+PILL('生成收发存报表')+'</div>'
    return frame('','收发存报表 · 导出失败（弹窗）',MODAL(bg,'导出失败','导出服务暂不可用，请稍后再试或联系管理员',280)+mk(1,350,620),['导出失败弹窗＝共用 exportXls（utils/xls.js:46-50），原因文字服务端给；只有「确定」'])
def S_date():
    return frame('','收发存报表 · 日期不对（提示）',S_toast('开始日期不能晚于结束日期')+mk(1,350,330),['系统提示原文 sfc js:53，点生成时校验，按钮不进入「生成中…」'])
def S_noperm(cls=''):
    t=pg('',back='‹ 返回')+'<div class="nopm">这一页你看不到</div>'
    return frame(cls,'收发存报表 · 无权限'+('' if not cls else ' · .lite 降级态'),t+('' if cls else mk(1,350,340)),None if cls else ['无权只一行状态，整页不出（wxml:5）；不当出错、不给重试、不出日期卡'])

# =================== dayin 当日进货明细 ===================
def d_hero(ln='dark'):
    return '<div class="card2 dk hd2"><div class="k">2026-09-28</div><div style="font-size:34px;font-weight:700;margin-top:6px;font-variant-numeric:tabular-nums">¥412,860.00</div><div style="margin-top:12px">'+nq(('车','12'),('吨','116.400'),c=2)+'</div><div class="ft"><span>含估价</span><span>含待定价</span></div></div>'
def d_order(mode,plate,code,items,sub):
    h='<div class="ohd">%s<span class="pl">%s</span><span class="cd2">%s</span><span class="a">›</span></div>'%(gc(mode),plate,code)
    t=h+'<div class="it4 h"><div>规格</div><div>吨数</div><div>单价</div><div>总价</div></div>'
    for sp,w,u,est,amt in items:
        t+='<div class="it4"><div>%s</div><div>%s</div><div>%s%s</div><div>%s</div></div>'%(sp,w,u or '—','<em>估</em>' if est else '',amt)
    t+='<div class="it4 s"><div>小计</div><div>%s</div><div></div><div>%s</div></div>'%sub
    return card(t,'padding:0 0 4px')
def Y_main(cls=''):
    o1=d_order('入库','晋E12345','RK-0928-01',[('Φ25','29.000','3,050',False,'88,450.00'),('Φ18','18.500','3,020',False,'55,870.00')],('47.500','¥144,320.00'))
    o2=d_order('直发','晋E67890','ZF-0928-02',[('Φ22','21.000','3,060',True,'64,260.00'),('Φ20','8.400','',False,'待定价')],('29.400','部分待定价'))
    t=pg(h1('当日进货明细')+d_hero()+o1+o2,back='‹ 返回')
    if not cls: t+=mk(1,350,130)+mk(2,350,330)+mk(3,350,420)+mk(4,350,520)
    lg=None if cls else ['顶部深玻璃块：日期、合计金额、车／吨数格、含估价／含待定价胶囊（wxml:9-13）；无记录时整块不出','每单一块：入库／直发胶囊、车牌、单号、›（wxml:16-21）','明细四列：规格／吨数／单价／总价，估价挂「估」（wxml:26）','小计行；有未定价行写「部分待定价」（wxml:27-29）']
    return frame(cls,'当日进货明细 · 默认（有估价、有待定价）'+('' if not cls else ' · .lite 降级态'),t,lg)
def Y_empty():
    return frame('','当日进货明细 · 空态',pg(h1('当日进货明细')+exb('当天没有入库或直发记录'),back='‹ 返回')+mk(1,350,200),['空态原文 dayin wxml:32；此时顶部合计块不出'])
def Y_fail():
    t=pg(h1('当日进货明细')+NT('身份没取到','d-e','<span class="tag w" style="margin-left:auto">点此重试</span>')+'<div class="sk" style="height:130px"></div><div class="sk" style="height:150px"></div>',back='‹ 返回')
    return frame('','当日进货明细 · 读取失败',t+mk(1,350,200),['读不到：整行可点重试（wxml:5「点此重试」）；句式随原因变——「身份没取到」js:39、「缺少日期」js:32、服务端报错原文 js:83；合计、车数一概不出，不写 0'])
def Y_stale():
    o1=d_order('入库','晋E12345','RK-0928-01',[('Φ25','29.000','3,050',False,'88,450.00'),('Φ18','18.500','3,020',False,'55,870.00')],('47.500','¥144,320.00'))
    o2=d_order('直发','晋E67890','ZF-0928-02',[('Φ22','21.000','3,060',True,'64,260.00'),('Φ20','8.400','',False,'待定价')],('29.400','部分待定价'))
    t=pg(h1('当日进货明细')+NT('没加载出来，点此重试','d-e')+'<div style="opacity:.62">'+d_hero()+o1+o2+'</div>',back='‹ 返回')
    return frame('','当日进货明细 · 刷新失败留旧列表',t+mk(1,350,200),['刷新失败时 catch 只设 error、不清空 orders（旧列表照排、降透明度），顶部红条整行可点重试（wxml:5）；不写「数据截至」等新字；页面本身无本地缓存'])
def Y_noperm(cls=''):
    return frame(cls,'当日进货明细 · 无权限'+('' if not cls else ' · .lite 降级态'),pg('',back='‹ 返回')+'<div class="nopm">这一页你看不到</div>'+('' if cls else mk(1,350,340)),None if cls else ['无权只一行（wxml:6）；业务经理、客户、单位领导（分公司／科室）都落这一帧（dayin js:8、js:54）'])

# =================== aistats AI 使用统计 ===================
def kc(k,v,m): return '<div><div class="k">%s</div><div class="v">%s</div>%s</div>'%(k,v,m)
def a_hero(zero=False):
    if zero:
        c=[('调用次数','0',mini(('成功','0'))),('识别准确率','—',mini(('规则','—'),('字段','0 个'))),('风险提示次数','0',mini(('车牌不符','0'),('审批','0'))),('预判命中率','—',mini(('已到期','0'),('共','0')))]
    else:
        c=[('调用次数','1284',mini(('成功','1251'))),('识别准确率','94.2%',mini(('规则','81.0%'),('字段','126 个'))),('风险提示次数','7',mini(('车牌不符','3'),('审批','2'))),('预判命中率','66.7%',mini(('已到期','6'),('共','9')))]
    return '<div class="card2 dk"><div class="kc">'+''.join(kc(*x) for x in c)+'</div></div>'
def a_title(win=0): return h1('AI 使用统计')+'<div style="margin:2px 0 12px">'+seg(['近 14 天','全部'],win)+'</div>'
def a_list(empty=False):
    h='<div class="th"><div></div><div>调用次数</div><div>成功</div></div>'
    if empty:
        return '<div class="sec">按功能</div>'+card('<div style="text-align:center;color:var(--ink3);padding:22px;font-size:15px">这段时间还没有 AI 调用</div>','padding:0')
    r=lambda k,n,o:'<div class="fr3"><div style="font-weight:600">%s</div><div class="nn">%s</div><div class="o nn">%s</div></div>'%(k,n,o)
    t=h+r('AI 助手','612','98%')+r('车牌核对','340','100%')+r('智能导表','198','94%')
    t+='<div class="fr3"><div style="font-weight:600">车牌核对（车次）</div><div class="nn">30</div><div class="o">'+mini(('一致','28'),('待人工','2'))+'</div></div>'
    t+='<div class="fr3"><div style="font-weight:600">AI 校对（张）</div><div class="nn">64</div><div class="o">'+mini(('有分歧','5'))+'</div></div>'
    return '<div class="sec">按功能</div>'+card(t,'padding:0 0 4px')
def A_lead(cls=''):
    t=pg(a_title()+a_hero()+a_list(),back='‹ 我的')
    if not cls: t+=mk(1,350,110)+mk(2,350,230)+mk(3,350,400)
    lg=None if cls else ['权限：仅领导和运维（js:35）；领导只读，无「运维设置」，额度行无「›」；分公司／科室领导不放行（权限放宽走 Codex 权限矩阵，本次不加）','四项指标合一块深玻璃 2×2，副项全用数格，不再「·」串联','「按功能」：列头「调用次数」「成功」，数字右对齐；车牌核对、AI 校对副项带标签数格（js:61-62）']
    return frame(cls,'AI 使用统计 · 默认（领导，上半屏）'+('' if not cls else ' · .lite 降级态'),t,lg)
def a_quota(admin=True):
    def row(n,lim,used,pct,cls='',tag=''):
        c,t=lim.split('|'),used.split('|')
        return '<div class="lr" style="display:block;padding:10px 16px"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:15px">%s</b>%s%s</div><div style="display:flex;gap:28px;margin-top:6px">%s%s</div><div class="meter %s"><i style="width:%s"></i></div></div>'%(n,gc(tag,'e') if tag else '','<span class="lo">›</span>' if admin else '',mini(('已用',c[0]),('额度',c[1]+' 次')),mini(('已用',t[0]),('额度',t[1]+' 万 token')),cls,pct)
    t=row('业务经理','12|30','1.2|5','24%')+row('物采','27|30','4.3|5','90%','w')+row('客户','20|20','3.0|3','100%','f','已用完')
    return '<div class="sec">岗位额度</div>'+card('<div class="sec" style="display:none"></div>'+t,'padding:0')
def a_ops():
    t='<div class="lr"><span class="lk">AI 功能总开关</span><span class="sw"></span></div><div class="lr"><span class="lk">客户侧 AI（核实类目后再开）</span><span class="sw off"></span></div><div class="lr"><span class="lk">AI 自检</span><span class="lo">运行 ›</span></div><div class="lr"><span class="lk">立即生成今日批量</span><span class="lo">运行 ›</span></div>'
    return '<div class="sec">运维设置</div>'+card(t,'padding:0')
def a_audit(rows=True,err=''):
    f='<div style="display:flex;gap:8px;padding:12px 14px 0"><div class="sr" style="flex:1;margin:0">姓名</div><div class="sr" style="flex:1;margin:0">查的内容</div></div><div style="padding:10px 14px 12px">'+PILL('查询','','height:46px;border-radius:23px')+'</div>'
    if rows:
        f+='<div class="iv" style="display:block"><b style="font-size:14px">10-02 · 张某某 · 业务经理<span style="color:var(--ink3);font-weight:500"> 本人</span></b><div style="font-size:13px;color:var(--ink3);margin-top:3px">库存查询、额度查询（规格=Φ25）</div><div style="font-size:13px;color:var(--ink3)">问：今日库存</div></div>'
    return '<div class="sec" style="display:flex">查询审计<span style="margin-left:auto;font-weight:500">近 7 天</span></div>'+card(f,'padding:0')
def A_admin():
    t=pg(a_quota()+a_ops()+a_audit(False),back='',top=6)
    t+=mk(1,350,90)+mk(2,350,320)+mk(3,350,560)
    return frame('','AI 使用统计 · 默认（运维，下滑后）',t,['岗位额度：次数、token 各一组数格（已用、额度），下接细进度条；≥80% 琥珀、用尽红并出「已用完」；行尾「›」仅运维（js:44、96）','「运维设置」仅运维：总开关、客户侧 AI（核实类目后再开）；「AI 自检」「立即生成今日批量」运行（忙时「检查中…」「生成中…」）','「查询审计」近 7 天：姓名、查的内容、「查询」（wxml:77-82）'])
def A_quotasheet():
    bg=pg(a_title()+a_hero(),back='‹ 我的')
    sh='<div class="mask"></div><div class="sheet" style="height:380px"><div class="sh-hd">业务经理的每日额度<i>✕</i></div><div style="padding:8px 16px 0">'+card(rowk('每天次数','30 次',kw=110)+rowk('每天 token','5 万',kw=110),'padding:0;margin:8px 0 16px')+'<div style="display:flex;gap:12px"><div class="btn line" style="flex:1;height:50px;border-radius:25px;font-size:17px">取消</div><div class="btn" style="flex:1;height:50px;border-radius:25px;font-size:17px">保存</div></div></div></div>'
    return frame('','AI 使用统计 · 每日额度半屏（运维）',bg+sh+mk(1,350,470)+mk(2,350,560),['半屏「{岗位}的每日额度」：每天次数（次）、每天 token（万），必填（wxml:63-67）；「取消」「保存」，保存中「保存中…」','未存就关：系统弹窗「不保存就关掉？」「这里填的内容不会保存。」（js:108）；没填全「填个数」（js:122）'])
def A_audit():
    t=pg(a_audit(True),back='',top=6)+mk(1,350,120)+mk(2,350,230)
    return frame('','AI 使用统计 · 查询审计结果',t,['结果行：日期·姓名·岗位 + 范围；工具与参数；「问：…」（wxml:83-87，js:30-32）；无结果写「没有查到」（wxml:88）；失败显示服务端原文（auErr）','查询中按钮写「查询中…」且变灰'])
def A_noaud():
    t=pg(a_audit(False)+'<div style="font-size:15px;color:var(--ink3);text-align:center;padding:16px">没有查到</div>',back='',top=6)
    return frame('','AI 使用统计 · 查询审计无结果',t,['「没有查到」＝wxml:88，仅查询完成且无行时出现'])
def A_empty():
    t=pg(a_title()+a_hero(True)+a_list(True),back='‹ 我的')+mk(1,350,420)
    return frame('','AI 使用统计 · 空态',t,['空态原文「这段时间还没有 AI 调用」（wxml:32）；读成功才画 0，率值无样本写「—」（js:11 pct），读不到不走这一帧'])
def A_fail():
    t=pg(a_title()+NT('AI 统计暂时读不到，下拉刷新重试')+'<div class="sk" style="height:150px"></div><div class="sk"></div>',back='‹ 我的')
    return frame('','AI 使用统计 · 读取失败',t+mk(1,350,230),['失败句 js:73（读空时 js:50「AI 统计暂时读不到，稍后下拉重试」）；四项指标、按功能一概不出，不写 0、不写「暂无」；支持下拉重试（json）'])
def A_stale():
    t=pg(a_title()+STALE()+'<div class="ofade">'+a_hero()+'</div>',back='‹ 我的')
    return frame('','AI 使用统计 · 旧数据过期',t+mk(1,350,230),['旧数据：保留旧指标、降透明度并写来源时间；「数据截至」为共用新句式（待审核定）；额度「保存」与运维开关在旧数据下先刷新'])
def A_noperm():
    t=pg(h1('我的')+'<div class="sk" style="height:96px"></div><div class="sk"></div><div class="sk"></div>',back='')+'<div class="tst" style="top:340px">仅领导和运维可看</div>'
    return frame('','AI 使用统计 · 无权限（整页不出）',t+mk(1,350,350),['其他岗位进入：只弹系统提示「仅领导和运维可看」（js:36）并立即返回上一页，没有页面、没有重试；上一页（示意「我的」）原样留着'])
def A_savefail():
    bg=pg(a_title()+a_hero(),back='‹ 我的')
    return frame('','AI 使用统计 · 保存失败（弹窗）',MODAL(bg,'没保存成功','请稍后再试',240)+mk(1,350,620),['保存额度失败弹窗：标题「没保存成功」，原因服务端给、缺省「请稍后再试」（js:129、133）'])
def A_saveok():
    bg=pg(a_title()+a_hero()+a_list(),back='‹ 我的')+'<div class="okt"><div class="ckc" style="margin:0 auto 10px">✓</div>已保存</div>'
    return frame('','AI 使用统计 · 保存成功',bg+mk(1,350,300),['保存成功＝共用对勾玻璃块「已保存」（js:131）；额度行随即刷新'])
def A_switchfail():
    bg=pg(a_ops(),back='',top=6)+'<div class="tst" style="top:330px">没改成功</div>'
    return frame('','AI 使用统计 · 开关没改成功（提示）',bg+mk(1,350,340),['开关保存失败系统提示「没改成功」（js:143），随后重新读配置，开关回到真实状态'])
def A_ping():
    bg=pg(a_ops(),back='',top=6)
    return frame('','AI 使用统计 · 自检结果（弹窗）',MODAL(bg,'AI 自检','模型可用：示例模型',240)+mk(1,350,620),['点「AI 自检」：标题「AI 自检」，内容「模型可用：…」；失败「没成功：…」；每日批量同款，标题「每日批量」，内容「今日批量已生成」（js:152-154）'])

def main():
    write('26-invoice',[I_main(),I_diff(),I_rows(),I_empty(),I_fail(),I_unk(),I_done(),I_nomatch(),I_fail2(),I_main('lite')])
    write('26-sfc',[S_main(),S_note(),S_loading(),S_date(),S_err(),S_noperm(),S_main('lite')])
    write('26-dayin',[Y_main(),Y_empty(),Y_fail(),Y_stale(),Y_noperm(),Y_main('lite')])
    write('26-aistats-分图A',[A_lead(),A_admin(),A_quotasheet(),A_audit(),A_noaud(),A_empty()])
    write('26-aistats-分图B',[A_fail(),A_noperm(),A_savefail(),A_saveok(),A_switchfail(),A_ping()])
    write('26-aistats',[A_lead(),A_admin(),A_quotasheet(),A_audit(),A_noaud(),A_empty(),A_fail(),A_noperm(),A_savefail(),A_saveok(),A_switchfail(),A_ping(),A_lead('lite')])
if __name__=='__main__': main()
