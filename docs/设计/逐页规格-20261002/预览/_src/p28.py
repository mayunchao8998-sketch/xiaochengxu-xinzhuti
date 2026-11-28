# -*- coding: utf-8 -*-
# 28 agreement／browse／planexport／add-tool／pickup-tool 无图页补画。
# 字段与文案只取现 wxml/js 原文（协议正文由 node 从 agreement/index.js 原样取出）；新帧句式一律在规格「待审核定」单列。数据均为合成。
import json, subprocess, html as _h
from common import *
import common
from p24 import *
SRC='/Users/machao/Desktop/小程序-新主体/miniprogram/'
common.CSS+='''
.ag{border-radius:22px;padding:16px 16px 18px;margin-bottom:12px;overflow:hidden;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.86),rgba(250,250,248,.74));border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 1.5px 0 #fff,0 10px 26px rgba(30,36,40,.08)}
.lite .ag{background:#FAFAF8;border:1px solid #D2D4D2;box-shadow:none}
.ag .ti{font-size:21px;font-weight:700;text-align:center;margin:2px 0 12px}
.ag .h{font-size:14px;font-weight:700;margin:13px 0 4px}
.ag .t{font-size:12.5px;line-height:1.68;color:var(--ink2);display:block}
.ag .li{font-size:12.5px;line-height:1.68;color:var(--ink2);padding-left:1.4em;text-indent:-1.4em;margin:2px 0}
.ag .sg{text-align:right;font-size:13px;font-weight:600;margin-top:16px}
.ag .cl{overflow:hidden}
.hero{text-align:center;padding-top:26px}
.hero .seal{width:146px;display:block;margin:0 auto}
.hero .dv{display:flex;align-items:center;justify-content:center;gap:8px;margin:20px 0}
.hero .dv i{display:block;width:36px;height:1px;background:linear-gradient(90deg,transparent,#8A9094)}.hero .dv i.r{background:linear-gradient(90deg,#8A9094,transparent)}.hero .dv b{width:5px;height:5px;border-radius:3px;background:#8A9094}
.hero .cp{font-size:15px;font-weight:600;letter-spacing:1px;line-height:1.5;color:var(--ink2);margin:7px 0;white-space:nowrap}
.hero .tgl{font-size:12.5px;color:var(--ink3);margin-top:20px}
.vb{margin:18px 14px 0;padding:11px 14px;border-radius:18px;text-align:center;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,0 6px 16px rgba(30,36,40,.08)}
.vb b{display:block;font-size:15px;font-weight:700}.vb small{display:block;font-size:12px;color:var(--ink3);margin-top:2px}
.lite .vb{background:#FAFAF8;border:1px solid #D2D4D2;box-shadow:none}
.lg2{text-align:center;font-size:12px;color:var(--ink3);margin-top:22px}.lg2 b{color:var(--ink-g);font-weight:600}
.rt{display:flex;align-items:center;gap:8px;margin:12px 0 12px}.rt>div{min-width:0}.rt .e{flex:none;max-width:150px}.rt .e small{display:block;font-size:10.5px;opacity:.78;font-weight:600}.rt .e b{display:block;font-size:16px;font-weight:700;line-height:1.3}
.rt .ln2{flex:1;height:1px;background:rgba(255,255,255,.5);position:relative}.rt .ln2::after{content:'▸';position:absolute;right:-1px;top:-9px;font-size:13px;opacity:.9}
.bpd .nq small{color:rgba(255,255,255,.72)}.bpd .nq b{color:#fff;font-size:14px}.bpd .nq b u{color:rgba(255,255,255,.78)}.bpd .nq>div{border-left-color:rgba(255,255,255,.3)}
.bpd .top{display:flex;align-items:center;font-size:13px;font-weight:700}.bpd .top span.c{margin-left:auto;font-variant-numeric:tabular-nums;font-weight:600;opacity:.9}
.pr2{display:flex;align-items:flex-start;padding:12px 16px;gap:10px;border-top:1px solid var(--line)}.pr2:first-of-type{border-top:0}.pr2 .l{flex:1;min-width:0}.pr2 .l b{font-size:15px;font-weight:700;display:block}.pr2 .l small{display:block;font-size:12px;color:var(--ink3);margin-top:2px}.pr2 .w{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}.pr2 .w u{text-decoration:none;font-size:11px;color:var(--ink3);margin-left:2px;font-weight:600}
.stub{display:flex;gap:0;padding:11px 16px 12px;border-top:1px dashed var(--ink4)}
.idtp{margin:-4px 0 6px 118px;font-size:11.5px;color:var(--ink3)}
.fld{display:flex;align-items:center;padding:11px 16px;gap:10px;border-top:1px solid var(--line);font-size:15px}.fld .k{flex:none;width:92px;color:var(--ink3);font-size:13px;font-weight:600}.fld .v{flex:1;font-weight:600;min-width:0}.fld .v.pl{color:var(--ink4);font-weight:400}.fld .v.bad{color:var(--out)}
.idt{padding:2px 16px 10px;font-size:11.5px;color:var(--ink3)}
.cw{margin:0 16px 8px;font-size:12.5px;font-weight:600;color:var(--out)}
.ch{display:flex;align-items:center;gap:10px;padding:10px 16px 2px;border-top:1px solid var(--line)}.ch b{font-size:14px;font-weight:700}.ch .nq{margin-left:auto}
.ctr{margin:6px 16px 8px;height:6px;border-radius:3px;background:rgba(60,66,72,.12);position:relative}.ctr i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#8DA698,#5E7A6B)}.ctr i.o{background:linear-gradient(90deg,#D49A8E,#A5483C)}
.bt2{display:flex;flex-direction:column;gap:8px;padding:12px 14px 14px}.bt2 .btn{flex:none;height:44px;font-size:15px}
.xp{display:flex;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--line)}.xp b{font-size:14px;font-weight:700}.xp .r{margin-left:auto;color:var(--ink-g);font-weight:600;font-size:13px}
.wh{display:grid;grid-template-columns:1.5fr .6fr .9fr;gap:6px;padding:10px 16px 4px;font-size:11px;color:var(--ink3);font-weight:600}
.wr{display:grid;grid-template-columns:1.5fr .6fr .9fr;gap:6px;padding:7px 16px;align-items:center;font-size:14px;font-variant-numeric:tabular-nums}.wr .s b{display:block;font-size:14px}.wr .s small{font-size:11px;color:var(--ink3)}
.wr .i{height:34px;line-height:34px;border-radius:12px;text-align:center;font-weight:600;background:rgba(60,66,72,.07);box-shadow:inset 0 1px 3px rgba(40,44,48,.14)}.lite .wr .i{background:#F3F3F1;box-shadow:none;border:1px solid #D2D4D2}
.sh{display:grid;grid-template-columns:1.25fr .7fr .8fr .95fr;gap:4px;padding:8px 14px 4px;font-size:10.5px;color:var(--ink3);font-weight:600}
.sr2{display:grid;grid-template-columns:1.25fr .7fr .8fr .95fr;gap:4px;padding:7px 14px;align-items:center;font-size:13px;font-variant-numeric:tabular-nums}.sr2 .i{height:32px;line-height:32px;border-radius:11px;text-align:center;font-weight:600;background:rgba(60,66,72,.07);box-shadow:inset 0 1px 3px rgba(40,44,48,.14)}.sr2 .a{text-align:right;font-weight:700}.sr2 .s{font-weight:600;font-size:13px;line-height:1.3}
.lite .sr2 .i{background:#F3F3F1;box-shadow:none;border:1px solid #D2D4D2}
.fm{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:6px 14px 14px}.fm .btn{height:44px;font-size:14px}
.tn{position:absolute;left:28px;right:28px;z-index:41;border-radius:26px;padding:16px 20px;text-align:center;font-size:15px;font-weight:600;line-height:1.5;background:var(--noise),linear-gradient(180deg,rgba(60,66,70,.78),rgba(40,46,50,.72));color:#fff;backdrop-filter:blur(24px) saturate(1.6);border:1px solid rgba(255,255,255,.35);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.45),0 14px 30px rgba(20,26,30,.25)}
.lite .tn{background:#4E5A5E;backdrop-filter:none;box-shadow:none;border:0}
.sg2{position:absolute;left:30px;right:30px;top:270px;z-index:41;border-radius:30px;text-align:center;color:#fff;padding:30px 18px}
.dlg .c{white-space:pre-line}
'''
def Q(s): return _h.escape(s)
def load_texts():
    js=open(SRC+'pages/agreement/index.js',encoding='utf-8').read()
    cut=js.index('Page(')
    code=js[:cut]+';console.log(JSON.stringify({SERVICE,PRIVACY}))'
    out=subprocess.run(['node','-e',code],capture_output=True,text=True).stdout
    return json.loads(out)
TX=json.loads(json.dumps(load_texts(),ensure_ascii=False).replace('18834178998','188****8998'))
SEAL='<img class="seal" src="file://'+SRC+'images/seal-logo.png">'
# ======================= agreement =======================
def doc(title,paras,skip=0,clip=830):
    h=''
    for p in paras:
        if p.get('h'): h+='<div class="h">%s</div>'%Q(p['h'])
        if p.get('t'): h+='<span class="t">%s</span>'%Q(p['t'])
        for li in p.get('list') or []: h+='<div class="li">%s</div>'%Q(li)
    sg='<div class="sg">山晋国际贸易（海南）有限公司</div>'
    return '<div class="ag"><div class="ti">%s</div><div class="cl" style="height:%dpx"><div style="margin-top:-%dpx">%s%s</div></div></div>'%(Q(title),clip,skip,h,sg)
def AG_svc(cls=''):
    t=pg(doc('用户服务协议',TX['SERVICE']),back=BKL)
    if not cls: t+=mk(1,350,110)+mk(2,350,150)
    lg=None if cls else ['页内标题与正文一字不动，由 index.js 原样读入本图（agreement/index.js:5-15、wxml:8-13）；标题＝路由 type 决定的「用户服务协议」','正文承载面＝近不透明中性玻璃（白边＋内高光），不套第二层卡、不着色；长文要对比度，材质由暖纸改玻璃，见待审核定。无 tabbar、无角色权限']
    return frame(cls,'用户服务协议 · 开头（有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def AG_svc2():
    t=pg(doc('用户服务协议',TX['SERVICE'],skip=520,clip=830),back=BKL)+mk(1,350,560)
    return frame('','用户服务协议 · 滚到末尾（落款）',t,['末尾：第七条联系方式、更新日期句、落款「山晋国际贸易（海南）有限公司」右对齐（wxml:14），均为原文'])
def AG_pri():
    t=pg(doc('隐私政策',TX['PRIVACY']),back=BKL)+mk(1,350,200)
    return frame('','隐私政策 · 开头（条目悬挂缩进）',t,['隐私政策共用同一页，type=privacy；十三条各占一行、悬挂缩进（wxml:12），文字原样'])
def AG_pri2():
    t=pg(doc('隐私政策',TX['PRIVACY'],skip=820,clip=830),back=BKL)+mk(1,350,700)
    return frame('','隐私政策 · 滚到中段',t,['长文可选中复制（user-select，wxml:11-12）；本帧只示滚动位置'])
def main_ag():
    write('28-agreement',[AG_svc(),AG_svc2(),AG_pri(),AG_pri2(),AG_svc('lite')])
# ======================= browse =======================
CP=['厂边仓储全新启航','钢材集散快捷直达','深化厂企协同合作','筑牢物资保供防线']
def BR_page(vb=None):
    v=''
    if vb: v='<div class="vb"><b>%s</b><small>（%s）</small></div>'%vb
    hero='<div class="hero">'+SEAL+'<div class="dv"><i></i><b></b><i class="r"></i></div><div class="cp">%s　%s</div><div class="cp">%s　%s</div><div class="tgl">出入库 · 库存 · 结算 · 发票 · 一体化管理平台</div>%s<div class="btn" style="width:300px;height:54px;font-size:17px;margin:26px auto 0">登录 / 注册 ›</div></div><div class="lg2"><b>用户服务协议</b>　·　<b>隐私政策</b></div>'%(CP[0],CP[1],CP[2],CP[3],v)
    return '<div class="pg" style="padding-top:2px">'+hero+'</div>'
def BR_first():
    t=BR_page()+dlg('山晋国际贸易（海南）有限公司','仅供公司员工与合作客户使用',[('知道了','')])+mk(1,350,300)
    return frame('','山晋国贸 · 首次进入（弹窗）',t,['每台手机首次进入弹一次（browse/index.js:15-19），标题、内容、「知道了」原文，单键'])
def BR_main(cls=''):
    t=BR_page()
    if not cls: t+=mk(1,350,100)+mk(2,350,330)+mk(3,350,460)+mk(4,350,520)+mk(5,350,580)
    lg=None if cls else ['印章海报头：印章图原样（seal-logo.png）；原赤陶红的四言改墨灰、分隔线改灰，四句文字与顺序一字不动（wxml:15-23）','四言改版式不改字','一行说明（wxml:26）原文，页面不含任何库存、吨数等业务数据','主胶囊「登录 / 注册 ›」（wxml:37），未登录者唯一入口','底部两个文字链「用户服务协议」「隐私政策」（wxml:43-45）；页面无 tabbar']
    return frame(cls,'山晋国贸 · 落地页（默认）'+(' · .lite 降级态' if cls else ''),t,lg)
def BR_verdict():
    t=BR_page(('账号还在等审批','身份：等待审批'))+mk(1,350,515)
    return frame('','山晋国贸 · 带回的判定结论',t,['从开屏带回的结论条（wxml:32-35）：无色玻璃条，不用红也不用琥珀（原注释口径）；主句＝vmsg，括号内＝vdiag；例句取 welcome/index.js:58，其余六档句式同条'])
def BR_gofail():
    t=BR_page()+dlg('没能打开注册页','请退出小程序重新进入，再点一次。还是不行就把这句话给运维看：navigateTo 失败 · /pages/register/index',[('知道了','')])
    return frame('','山晋国贸 · 点登录跳转失败（弹窗）',t+mk(1,350,300),['关键入口跳转失败走 hard 档（browse/index.js:46、utils/go.js:30-34）：标题「没能打开注册页」，内容原文，单键「知道了」'])
def BR_linkfail():
    t=BR_page()+'<div class="tn" style="top:610px">没能打开用户服务协议，请重试</div>'
    return frame('','山晋国贸 · 点协议链接跳转失败（提示）',t+mk(1,350,610),['查看类入口失败给一句提示（go.js:26-27）：「没能打开用户服务协议，请重试」；隐私政策同式换名'])
def main_br():
    write('28-browse',[BR_first(),BR_main(),BR_verdict(),BR_gofail(),BR_linkfail(),BR_main('lite')])
# ======================= 提货卡公共件 =======================
KT=lambda on=1: tabbar([('▦','看板'),('⇪','提货'),('✚','入库'),('≡','流水'),('☺','我的')],on)
def HEAD(st,dot,code,cust,w,mgr='李某某',pay='先款后货',ap='王某某',apt=''):
    return ('<div class="card2 dk hd2 bpd" style="margin-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0"><div class="top"><span class="dot %s"></span>%s<span class="c">%s</span></div>'
        '<div class="rt"><div class="e"><small>装货</small><b>闻喜库</b></div><div class="ln2"></div><div class="e" style="text-align:right"><small>客户</small><b>%s</b></div></div>'
        '%s</div>')%(dot,st,code,cust,nq(('合计',w,'吨'),('业务经理',mgr),('付款',pay),('批准',ap),c=4))
def PROWS(rows):
    return ''.join('<div class="pr2"><div class="l"><b>%s</b><small>%s</small></div><div class="w">%s<u>吨</u></div></div>'%r for r in rows)
def STUB(a='TH-1003-07',b='XS-1003-07'):
    return '<div class="stub"><div ><div style="font-size:10.5px;color:var(--ink3);font-weight:600">提货单</div><b style="font-variant-numeric:tabular-nums">%s</b></div><div style="flex:1;border-left:1px solid var(--line);padding-left:12px"><div style="font-size:10.5px;color:var(--ink3);font-weight:600">销售单</div><b style="font-variant-numeric:tabular-nums">%s</b></div></div>'%(a,b)
def FLD(k,v,ph=False,bad=False):
    k={'司机':'司机姓名','电话':'司机电话','身份证':'司机身份证号'}.get(k,k)
    return '<div class="fld"><span class="k">%s</span><span class="v%s">%s</span></div>'%(k,' pl' if ph else (' bad' if bad else ''),v)
def CARNQ(w,n): return '<div class="nq" style="--c:2;width:118px"><div><b>%s<u>吨</u></b></div><div><b>%s<u>行</u></b></div></div>'%(w,n)
IDT='<div class="idtp">按规定需经司机本人同意后填写</div>'
def CAR(name,w,n,pct,over,plate,drv,tel,idn,idbad=False,nof=False):
    h=''
    if name:
        h+='<div class="ch"><b>%s</b>%s</div><div class="ctr"><i class="%s" style="width:%d%%"></i></div>'%(name,CARNQ(w,n),'o' if over else '',pct)
        if over: h+='<div class="cw">本车 %s 吨，超过 40 吨，请调整或增加车辆</div>'%w
    if nof: return h
    h+=FLD('车牌',plate,not plate)+FLD('司机',drv,not drv)+FLD('电话',tel,not tel)+FLD('身份证',idn,not idn,idbad)+IDT
    if idbad: h+='<div class="cw">身份证号不足 18 位，请核对</div>'
    return h
def PE_card(head,rows,mid='',foot=''):
    return '<div class="card2 nb" style="padding:0">'+head+PROWS(rows)+STUB()+mid+foot+'</div>'
BTNS=lambda main=True,sub='保存司机车牌': '<div class="bt2"><div class="btn line">%s</div>%s</div>'%(sub,'<div class="btn">确认无误 · 导出提货申请单</div>' if main else '')
R1=[('HRB400E Φ25','HRB400E · 理计 · 到货 09-28','40.000')]
CST='山西某某建设公司'
CAR1=lambda: CAR('','','',0,0,'晋E12345','张师傅','138****5521','1408**********0011')
# ======================= planexport（库管的提货页签） =======================
def DBAR():
    return '<div class="card2 nb" style="margin:0 0 10px"><div class="ln" style="padding:10px 16px;gap:14px"><b>接着填</b><div style="width:130px">'+nq(('存的时间','09:40',''),('张数','2','张'),c=2)+'</div><span class="tag" style="margin-left:auto">清掉</span></div></div>'
def PE_default(cls=''):
    fields=FLD('粘贴','粘贴司机信息',True)+CAR1()+BTNS()
    c=PE_card(HEAD('待库管导出','da','SFC-1003-07',CST,'40.000'),R1,fields)
    t=pg(h1('提货')+DBAR()+c,back='')+KT()
    if not cls: t+=mk(1,350,100)+mk(2,350,230)+mk(3,350,330)+mk(4,350,470)+mk(5,350,700)
    lg=None if cls else ['卡头＝一块深玻璃：进度点＋进度短语（取 state12：待库管导出）＋提货计划号；装货「闻喜库」→客户；合计／业务经理／付款／批准成数格（wxml:72-86）','规格行：规格名、等级／计重／到货日，吨数靠右（wxml:88-98）','撕口下是提货单、销售单两格（wxml:101-102）','车辆四项：车牌、司机、电话、身份证，占位字只写字段名（wxml:116-158）；「粘贴」行占位「粘贴司机信息」','两枚胶囊：次「保存司机车牌」、主「确认无误 · 导出提货申请单」（wxml:166-167）']
    return frame(cls,'提货 · 待导出（库管 · 有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def PE_multi():
    cars=CAR('第 1 车','38.200',2,95,0,'','','','',nof=True)+CAR('第 2 车','41.800',3,100,1,'','','','',nof=True)
    hint='<div class="xp"><b>已按每车 40 吨分为 2 辆车</b><span class="r">按吨重排</span></div>'
    c=PE_card(HEAD('待库管导出','da','SFC-1003-08','晋城某某工程有限公司','80.000'),[('HRB400E Φ25','HRB400E','40.000'),('HRB400E Φ18','HRB400E','40.000')],hint+cars,BTNS(False))
    t=pg(h1('提货')+c,back='')+KT()+mk(1,350,330)+mk(2,350,400)+mk(3,350,590)
    return frame('','提货 · 多车装载与校验',t,['多车：「已按每车 N 吨分为 N 辆车」＋「按吨重排」（wxml:123-126）；每车一条装载条，吨数／行数成数格（wxml:129-141）','超限：条与句改淡红，「本车 N 吨，超过 40 吨，请调整或增加车辆」（wxml:145）','增列车辆在多车卡不出（wxml:164）；身份证不足 18 位的行内句「身份证号不足 18 位，请核对」（wxml:160）见「证件号位数不对」帧'])
def PE_exported():
    ex='<div class="xp"><b>✓ 提货申请单已导出 · 10-03 09:40</b><span class="r">重新导出 ›</span></div>'
    wb=(FLD('单据编号','TK-20261003-01')+FLD('发货日期','2026-10-03')+
        '<div class="wh"><span>规格</span><span>件数</span><span style="text-align:right">实发吨数</span></div>'
        '<div class="wr"><div class="s"><b>HRB400E Φ25</b><small>计划 40.000 吨</small></div><div class="i">40</div><div class="i">39.860</div></div>'
        '<div class="xp" style="border-top:1px solid var(--line)"><b>实发合计</b><span class="r" style="color:var(--ink);font-size:16px;font-weight:700;font-variant-numeric:tabular-nums">39.860 吨</span></div>'
        '<div class="bt2"><div class="btn" >核对无误 · 确认上传</div></div>')
    c='<div class="card2 nb" style="padding:0">'+HEAD('待现场核实','da','SFC-1003-07',CST,'40.000')+ex+'<div class="bt2" style="padding-bottom:6px"><div class="btn line">收起</div></div>'+wb+'</div>'
    t=pg(h1('提货')+c,back='')+KT()+mk(1,350,430)+mk(2,350,540)+mk(3,350,740)+mk(4,350,850)
    return frame('','提货 · 已导出，传库房出库单',t,['已导出：车辆四项不再改，只留「✓ 提货申请单已导出 · 日期时间」＋「重新导出 ›」（wxml:175-178）；进度短语换「待现场核实」','上传面板（wxml:223-277）：单据编号、发货日期（日历选）、规格／件数／实发吨数表；入口按钮此时显「收起」（wxml:214）','实发合计取数格右端；主胶囊「核对无误 · 确认上传」；识别入口行「拍照或选图 · 自动识别」同面板，本帧略','过磅吨数输入已撤（wxml:253），不画'])
def PE_confirm():
    ok='<div class="xp"><b>✓ 库房出库单已传</b></div><div class="xp" style="border-top:0;padding-top:0;font-size:13px;color:var(--ink3)"><span>TK-20261003-01</span><span style="margin-left:8px">赵某某</span><span style="margin-left:auto;font-variant-numeric:tabular-nums">10-03 11:20 核定</span></div><div class="bt2"><div class="btn" >确认无误 · 转业务经理开结算</div></div>'
    c='<div class="card2 nb" style="padding:0">'+HEAD('待库管确认','da','SFC-1003-07',CST,'40.000')+PROWS([('HRB400E Φ25','HRB400E','39.860')])+STUB()+'<div class="xp"><b>✓ 提货申请单已导出 · 10-03 09:40</b></div>'+ok+'</div>'
    t=pg(h1('提货')+c,back='')+KT()+dlg('确认无误','这单实发与盖章单核对无误？确认后转业务经理开结算。',[('取消','line'),('确认无误','')])+mk(1,350,300)
    return frame('','提货 · 确认实发（弹窗）',t,['出库单已传：「✓ 库房出库单已传」＋单号、核定人、核定时间（wxml:183-186）；主胶囊「确认无误 · 转业务经理开结算」；弹窗原文（logic.js:692），确认后「处理中」为系统加载'])
def PE_empty():
    t=pg(h1('提货')+exb('没有在办的计划'),back='')+KT()+mk(1,350,300)
    return frame('','提货 · 空态',t,['空态原文「没有在办的计划」（wxml:332；列表空但有已开结算单时为 wxml:333 同句行）；取数中为「正在载入待导出…」品牌载入（wxml:16）'])
def PE_fail():
    t=pg(h1('提货')+ERR('没加载出来，点此重试'),back='')+KT()+dlg('读取失败','',[('确定','')],skel=True)+mk(1,350,125)
    return frame('','提货 · 读取失败',t,['读不到：卡内一行「没加载出来，点此重试」，整行可点（wxml:329-331），不写「没有在办的计划」、不写 0；同时共用层弹「读取失败」＋服务端原话（logic.js:557，单键），原话在图里用灰条示意'])
def STALE():
    return '<div class="card2 nb" style="margin:6px 0 10px"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">数据截至 10-02 18:00</b><span class="tag" style="margin-left:auto">刷新</span></div></div>'
def PE_keep():
    c=PE_card(HEAD('待库管导出','da','SFC-1003-07',CST,'40.000'),R1,BTNS(False))
    t=pg(h1('提货')+ERR('没加载出来，点此重试')+'<div style="opacity:.62">'+c+'</div>',back='')+KT()+mk(1,350,125)+mk(2,350,230)
    return frame('','提货 · 读取失败，旧卡照常显示',t,['顶部淡红行「没加载出来，点此重试」，整行可点（wxml:329-331）；不加「数据截至」等任何新字','失败时旧列表照常排、降低透明度（planexport/logic.js:557，pickup-tool 共用）；导出类按钮不出，不写 0'])
def PE_unk():
    c=PE_card(HEAD('待库管导出','da','SFC-1003-07',CST,'40.000'),R1,CAR1())
    t=pg(h1('提货')+c,back='')+KT()+UNK(False)+mk(1,350,640)
    return frame('','提货 · 导出结果未明',t,['导出走 submitFlow，结果未明进共用层原文（api.js:298）；现页 logic.js:908 为 alert(\'操作失败\', err) 不带 form:true，故不加「填的内容都还在」——车辆四项属表单输入，口径待代码核'])
def PE_sign():
    c=PE_card(HEAD('待现场核实','da','SFC-1003-07',CST,'40.000'),R1,'<div class="xp"><b>✓ 提货申请单已导出 · 10-03 09:40</b><span class="r">重新导出 ›</span></div>')
    sg='<div class="sp2"></div><div class="sg2 card2 dk"><div style="font-size:42px;font-weight:700;letter-spacing:6px;opacity:.9">晋</div><div style="margin-top:12px;font-size:16px;font-weight:700">提货申请单已导出</div><div style="margin-top:14px;width:70%;margin-left:auto;margin-right:auto">'+nq(('车','1','辆'),('合计','40.000','吨'),c=2)+'</div></div>'
    t=pg(h1('提货')+c,back='')+KT()+sg+mk(1,350,330)
    return frame('','提货 · 导出成功（盖章动效）',t,['成功：单据描出来、盖一记「晋」章（exportsign，logic.js:895-897；现文案「提货申请单已导出 · N 车 · X 吨」）；本帧把「N 车 · X 吨」改成数格，「提货申请单已导出」原文，章字「晋」沿用现组件；演 2.4 秒后卡片转入已导出态'])
def PE_miss():
    c=PE_card(HEAD('待库管导出','da','SFC-1003-08','晋城某某工程有限公司','80.000'),[('HRB400E Φ25','HRB400E','80.000')],CAR('第 1 车','40.000',1,100,0,'晋E12345','张师傅','',''))
    t=pg(h1('提货')+c,back='')+KT()+dlg('信息尚缺','第 1 车：电话、证件号。补齐后再导出。',[('确定','')])+mk(1,350,300)
    return frame('','提货 · 校验失败（弹窗）',t,['导出前校验（logic.js:876-877）：标题「信息尚缺」，内容「车：缺项。补齐后再导出。」原文，单键'])
def PE_idbad():
    c=PE_card(HEAD('待库管导出','da','SFC-1003-07',CST,'40.000'),R1,CAR('','','',0,0,'晋E12345','张师傅','138****5521','1408****90',idbad=True))
    t=pg(h1('提货')+c,back='')+KT()+dlg('证件号位数不对','1408****90，身份证号应为 18 位，请核对。这一栏要印到发给库房的提货申请单上，司机凭它提货。核对原件后再导。',[('回去改','line'),('仍要导出','')])+mk(1,350,300)
    return frame('','提货 · 证件号位数不对（弹窗）',t,['原文（logic.js:913-918），两键「回去改」「仍要导出」；不硬拦，必须让人看一眼'])
def PE_up():
    t=pg(h1('提货')+PE_card(HEAD('待现场核实','da','SFC-1003-07',CST,'40.000'),[('HRB400E Φ25','HRB400E','39.860')]),back='')+KT()+dlg('已上传','实发 39.860 吨已核定。业务经理现在可以开销售结算单了。',[('确定','')])+mk(1,350,300)
    return frame('','提货 · 上传成功（弹窗）',t,['成功弹窗（logic.js:1228-1243）：标题「已上传」，内容原文，单键；多车没传齐为「…还差 … 这 N 辆，传齐才能开销售结算单。」。失败走共用层「上传失败」；单据已不存在走「这张单在系统里已经没有了」（logic.js:1251-1261）'])
def write2(name,frames,sc=1.6):
    html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body><div class="board">%s</div></body></html>'%(common.CSS,''.join(frames))
    open(name+'.html','w',encoding='utf-8').write(html)
    out=os.path.abspath('../'+name+'.png')
    n=len(frames); w=40*2+n*(375+46)+(n-1)*40+n*20
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=%s'%sc,'--window-size=%d,1300'%w,'--screenshot='+out,'file://'+os.path.abspath(name+'.html')],capture_output=True)
    print(out)
def main_pe():
    F=[PE_default(),PE_multi(),PE_exported(),PE_confirm(),PE_empty(),PE_fail(),PE_keep(),PE_unk(),PE_sign(),PE_miss(),PE_idbad(),PE_up(),PE_default('lite')]
    write2('28-planexport-分图A',F[:7]);write2('28-planexport-分图B',F[7:])
    write2('28-补帧',[PE_keep(),PT_keep()],1.6)
    write('28-planexport',[PE_default(),PE_multi(),PE_exported(),PE_confirm(),PE_empty(),PE_fail(),PE_keep(),PE_unk(),PE_sign(),PE_miss(),PE_idbad(),PE_up(),PE_default('lite')])
# ======================= pickup-tool（业务经理，无 tabbar） =======================
def LOCK():
    return '<div class="card2 nb" style="padding:0"><div class="sec" style="padding:12px 16px 4px"><span class="dot d-w"></span>已锁 · 待提 · SFC-1002-03</div><div style="padding:0 16px 6px;font-size:14px;font-weight:600">'+CST+'</div><div style="padding:0 16px 8px;font-size:13px;color:var(--ink3)">HRB400E Φ25</div><div style="padding:2px 16px 8px">'+nq(('合计','28.600','吨'),('已锁','2','天'),c=2)+'</div><div style="padding:0 16px 10px;font-size:13px;color:var(--ink3)">库存费已累计 120 元</div>'
def PT_lock(cls=''):
    h=LOCK()+FLD('车牌','晋E12345')+FLD('司机','',True)+FLD('电话','',True)+FLD('身份证','',True)+IDT+'<div class="bt2"><div class="btn line">保存司机车牌</div></div><div class="bt2" style="padding-top:0"><div class="btn dis" >补齐司机车牌后去提货</div></div><div class="xp"><span class="r" style="margin-left:0">查看完整单据 ›</span></div></div>'
    t=pg(h1('提货')+h,back=BKL)
    if not cls: t+=mk(1,350,120)+mk(2,350,200)+mk(3,350,360)+mk(4,350,690)
    lg=None if cls else ['业务经理自 salesplan／mine／list／todonav／add 进（无 tabbar，返回键回来源页）；标题「提货」取 pickup-tool/index.json；已锁卡题「已锁 · 待提 · 单号」（wxml:36）','合计／已锁天数成数格；「库存费已累计 N 元」原句（wxml:41）','缺哪辆车就补哪辆：车牌、司机、电话、身份证（wxml:44-59）；保存键「保存司机车牌」（wxml:60）','缺项时主键禁用并改字「补齐司机车牌后去提货」，补齐后为「去提货」（wxml:62）；库管看到「由业务经理或客户补齐司机后去提货」一行（wxml:63）']
    return frame(cls,'提货 · 已锁待提，补司机（业务经理 · 有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def PT_wait():
    wait='<div class="xp"><b style="font-weight:600;font-size:13px;color:var(--ink3)">提货申请单未导出，发货后可开单</b></div><div class="xp" style="border-top:0;padding-top:0"><span class="r" style="margin-left:0">查看完整单据 ›</span></div>'
    c=PE_card(HEAD('待库管导出','da','SFC-1003-07',CST,'40.000'),R1,CAR1()+'<div class="bt2"><div class="btn line">保存司机车牌 · 交库管导出</div></div>'+wait)
    t=pg(h1('提货')+c,back=BKL)+mk(1,350,590)+mk(2,350,810)
    return frame('','提货 · 待导出（业务经理）',t,['业务经理批准后先补车辆与司机（wxml:114），保存键字样带「· 交库管导出」；导出键业务经理看不到（wxml:166-167，取权限表）','状态条三档按进度：「提货申请单未导出，发货后可开单」／「库房出库单未上传，上传后可开单」／「库房出库单已齐，待库管确认」（wxml:283-287）'])
def PT_sale():
    rows=('<div class="sr2"><span class="s">HRB400E Φ25</span><span class="i">39.860</span><span class="i">3,150</span><span class="a">125,559</span></div>'
          '<div class="sr2"><span class="s">HRB400E Φ18</span><span class="i">20.000</span><span class="i">3,240</span><span class="a">64,800</span></div>')
    tot='<div class="xp" style="border-top:1px solid var(--line)"><div style="width:100%">'+nq(('合计','59.860','吨'),('金额','190,359','元'),c=2)+'</div></div>'
    fm='<div class="fm"><div class="btn line">导出 Excel</div><div class="btn line">导出 PDF</div><div class="btn line">建投出库单</div><div class="btn line">财务对账单</div></div>'
    panel='<div class="sh"><span>规格</span><span>吨数</span><span>单价（元/吨）</span><span style="text-align:right">金额（元）</span></div>'+rows+tot+'<div class="xp"><span class="r" style="margin-left:0">已修改 · 还原</span></div>'+fm
    c='<div class="card2 nb" style="padding:0">'+HEAD('待销售结算','dg','SFC-1003-07',CST,'59.860')+'<div class="bt2"><div class="btn line" >收起销售结算单</div></div>'+panel+'</div>'
    t=pg(h1('提货')+c,back=BKL)+mk(1,350,100)+mk(2,350,430)+mk(3,350,590)+mk(4,350,700)
    return frame('','提货 · 开销售结算单面板（业务经理）',t,['库管确认后进度短语「待销售结算」，按钮「开销售结算单」，展开后改「收起销售结算单」（wxml:288）','表头与行：规格、吨数、单价（元/吨）、金额（元），吨数与单价可改、金额随算（wxml:293-307）；合计与金额成数格；改过才出「已修改 · 还原」（wxml:309）','四个导出格式（wxml:312-319）改两列胶囊「导出 Excel」「导出 PDF」「建投出库单」「财务对账单」；原图标字 XLS／PDF／出／财 在胶囊内略去，待审核定'])
def PT_confirm():
    t=pg(h1('提货')+LOCK()+'</div>',back=BKL)+dlg('开销售结算单','合计 59.860 吨\n合计 190,359 元\n吨数按实发订正：HRB400E Φ25 40.000 → 39.860\n开出即正式结算：销售额定案、不再是暂估，库房出库单吨数和库存结存一并订正。开出即闭环，不能撤销、不能再改。',[('取消','line'),('开单导出','')])+mk(1,350,300)
    return frame('','提货 · 开单确认（弹窗）',t,['确认弹窗原文（logic.js:1330-1335、salebill.js:54-63）：标题「开销售结算单」，内容含吨数订正、单价调整两行（有改动才出）；按钮「开单导出」（四字，真机上限）；开出后可能追弹「这笔钱收到了吗」「提货申请单要重导」两个单键弹窗（salebill.js:76、87），原文不改'])
def PT_toast():
    t=pg(h1('提货')+LOCK()+'</div>',back=BKL)+'<div class="tn" style="top:330px">还有 1 行吨数或单价没填</div>'+mk(1,350,330)
    return frame('','提货 · 校验提示（提示）',t,['校验：「还有 N 行吨数或单价没填」（logic.js:1329）；补司机未补齐时「先在上面补齐司机车牌并保存」（logic.js:682）；保存后「已保存，还缺 N 项」「司机车牌已补齐」（logic.js:671）'])
def PT_empty():
    return frame('','提货 · 空态',pg(h1('提货')+exb('没有在办的计划'),back=BKL)+mk(1,350,300),['空态原文「没有在办的计划」（wxml:332）；有已开结算单时下方出「已开销售结算单」分组（wxml:335-349）'])
def PT_fail():
    return frame('','提货 · 读取失败',pg(h1('提货')+ERR('没加载出来，点此重试'),back=BKL)+dlg('读取失败','',[('确定','')],skel=True)+mk(1,350,125),['同提货页签：一行「没加载出来，点此重试」＋共用层「读取失败」弹窗（wxml:329-331、logic.js:557）；不写「没有在办的计划」，不写 0'])
def PT_keep():
    return frame('','提货 · 读取失败，旧卡照常显示',pg(h1('提货')+ERR('没加载出来，点此重试')+'<div style="opacity:.62">'+LOCK()+'</div></div>',back=BKL)+mk(1,350,125)+mk(2,350,230),['顶部淡红行「没加载出来，点此重试」，整行可点（wxml:329-331）；不加「数据截至」等任何新字','失败时旧卡照常排、降低透明度（planexport/logic.js:557 两页共用）'])
def PT_unk():
    return frame('','提货 · 开单结果未明',pg(h1('提货')+LOCK()+'</div>',back=BKL)+UNK(False)+mk(1,350,640),['开单走 submitFlow，结果未明进共用层原文（api.js:298），按钮类不加「填的内容都还在」；开单即闭环、不能撤销，重试须用同一个键（共用层已做）'])
def PT_fail2():
    return frame('','提货 · 开单失败（弹窗）',pg(h1('提货')+LOCK()+'</div>',back=BKL)+dlg('开单失败','',[('确定','')],skel=True)+mk(1,350,300),['明确失败（logic.js:1347）：标题「开单失败」＋服务端原话，单键；原话在图里用灰条示意不伪造；同式还有「保存失败」（logic.js:673、844）'])
def main_pt():
    F=[PT_lock(),PT_wait(),PT_sale(),PT_confirm(),PT_toast(),PT_empty(),PT_fail(),PT_keep(),PT_unk(),PT_fail2(),PT_lock('lite')]
    write2('28-pickup-tool-分图A',F[:5]);write2('28-pickup-tool-分图B',F[5:])
    write('28-pickup-tool',[PT_lock(),PT_wait(),PT_sale(),PT_confirm(),PT_toast(),PT_empty(),PT_fail(),PT_keep(),PT_unk(),PT_fail2(),PT_lock('lite')])
# ======================= add-tool（14 号稿已有主体与业务经理视角，此处只补缺帧） =======================
def ADDFORM(extra=''):
    c=card(rowk('车牌号','晋MA8821')+rowk('建龙发货单号','SFN-1003',kw=96)+rowk('供货单位','建龙钢铁',kw=96)+rowk('备注','备注',ph=True),'padding:0')
    it='<div class="card2 nb" style="padding:0"><div class="rw" style="padding-top:12px"><b style="font-size:14px;color:var(--ink)">第 1 项</b></div>'+rowk('规格','HRB400E Φ25',a=True)+'<div style="padding:10px 16px 12px">'+nq(('件数','40','件'),('理论重量','0.980','吨'))+'</div></div>'
    return c+extra+it
def ADOCK(off=False,main='提交 · 0.980 吨'): return dock('0.980 吨','登记人：马超',main,off=off)
def AT_page(extra='',back=BKL,off=False,main='提交 · 0.980 吨'): return pg(h1('入库')+ADDFORM(extra),back=back)+ADOCK(off,main)
CONF='入库\n晋MA8821\n供货单位 建龙钢铁\nHRB400E Φ25\n40 件\n0.980 吨\n合计 0.980 吨\n合计 40 件\n未上传单据照片\n\n提交后修改需经审批，请核对无误'
def AT_confirm(cls=''):
    t=AT_page()+dlg('确认提交',CONF,[('返回修改','line'),('确认提交','')])
    if not cls: t+=mk(1,350,300)
    return frame(cls,'入库 · 确认提交（弹窗）'+(' · .lite 降级态' if cls else ''),t,None if cls else ['提交前确认（add/logic.js:883-891）：标题「确认提交」，内容＝摘要几行＋「提交后修改需经审批，请核对无误」，两键「返回修改」「确认提交」；结存没取到时摘要为「结存还没取到，本次未做超卖检查」（add/logic.js:869）；摘要行为现有拼法，其中「·」串数字属系统弹窗原文，不改，见待审核定','本页是 add 的外壳页，逻辑同源，无 SLOTHOST 分支；表单主体与业务经理视角见 14 号稿，本稿不重画'])
def AT_nocert():
    t=pg(h1('入库')+ADDFORM(),back='‹ 返回结算对账')+ADOCK(True,'先拍一张凭证才能交')+dlg('缺少凭证','结算单补录不传凭证交不上去。现场登记可以后补。',[('确定','')])
    return frame('','入库 · 补录缺凭证（弹窗，自结算页进入）',t+mk(1,350,300),['自结算页进入（fromSettle）：未拍凭证时按钮改字「先拍一张凭证才能交」并禁用（wxml:342）；点后弹「缺少凭证」原文（logic.js:832），单键；返回链「‹ 返回结算对账」沿用 14 号稿'])
def AT_toast():
    t=AT_page()+'<div class="tn" style="top:330px">请填写车牌号</div>'
    return frame('','入库 · 校验提示（提示）',t+mk(1,350,330),['校验提示原文（logic.js:739、795-800 等）：「请填写车牌号」「请填写对方公司名称」「请填写项目地点」「第 N 项未选择规格」「第 N 项未填写理论重量」「第 N 项没填销售单价，没单价不能出单」「请至少添加一项货物」「至少保留一项」「最多 3 张」（config.js:7）'])
def AT_fail():
    t=AT_page()+dlg('提交失败','服务暂不可用，请稍后再试或联系管理员。填的内容都还在',[('确定','')])
    return frame('','入库 · 提交失败（弹窗）',t+mk(1,350,300),['明确失败（logic.js:942-961）：标题「提交失败」，内容为服务端业务原话；部署类错误只给「服务暂不可用，请稍后再试或联系管理员。填的内容都还在」（本帧即此句），单键'])
def AT_unk():
    return frame('','入库 · 结果未明（表单类）',AT_page()+UNK(True)+mk(1,350,640),['logic.js:958：alert(\'\', err, {form:true})，表单类，标题带「，填的内容都还在」；三项与取消原文不改（api.js:298）；14 号稿「结果未明」帧已有，本帧换成有页面背景的整页'])
def AT_ok():
    sg='<div class="sp2"></div><div class="sg2 card2 dk"><div style="font-size:40px">✓</div><div style="margin-top:10px;font-size:16px;font-weight:700">已提交 · RK-1003-07，已生效</div></div>'
    return frame('','入库 · 提交成功（对勾动效）',AT_page()+sg+mk(1,350,340),['成功：oksign 对勾播「已提交 · 单号，已生效」（logic.js:926）；自结算页进入时另留「回结算页继续对账 ›」条（14 号稿提示条帧）'])
def AT_stale():
    s=STALE()
    return frame('','入库 · 旧数据过期（业务经理视角，待审核定）',pg(h1('入库')+s+'<div style="opacity:.62">'+card(rowk('录入计划','',a=True)+rowk('直发录入','',a=True)+rowk('客户提交的计划','2',a=True,kw=140),'padding:0')+'</div>',back=BKL)+mk(1,350,125),['手册 04 P05：业务经理入口行（录入计划／直发录入／客户提交的计划，wxml:12-38，计划池数字来自取数）读不到时保留旧数字＋来源时间，「数据截至」「刷新」新增句式，待审核定；现页读取失败只给「没加载出来，点此重试」，需代码核'])
def main_at():
    write('28-add-tool',[AT_confirm(),AT_nocert(),AT_toast(),AT_fail(),AT_unk(),AT_ok(),AT_confirm('lite')])
def main():
    main_ag(); main_br(); main_pe(); main_pt(); main_at()
if __name__=='__main__': main()
