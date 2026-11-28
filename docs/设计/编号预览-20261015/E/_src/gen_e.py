# -*- coding: utf-8 -*-
from common import *
OUT=os.path.abspath('..')
EXPB=lambda t='导出':'<span class=exp>%s %s</span>'%(ic('dl',16,None,13).replace('class=ic','class=x').replace('<span class=x style="width:16px;height:16px">','<span style="display:inline-flex">'),t)
def exp(t='导出'): return '<span class=exp><svg width=14 height=14 viewBox="0 0 24 24" fill=none stroke="#43464A" stroke-width=2.1 stroke-linecap=round stroke-linejoin=round><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>%s</span>'%t
SC='<div class=scope><i></i>查了：%s　·　数据截至 09:41</div>'
def filecard(name,a,b,lab=('日期段','行数')):
    return '<div class="g fcard" style="flex-direction:column;align-items:stretch"><div style="display:flex;gap:12px;align-items:center">%s<div class=nm2>%s</div></div><div class=sub2><div><div class=k2>%s</div><div class=v2 style="font-size:13px">%s</div></div><div><div class=k2>%s</div><div class=v2>%s</div></div></div><div class=ba><div>打开</div><div class=m>下载</div></div></div>'%(ic('xls',40,None,22),name,lab[0],a,lab[1],b)
# ---------- E01
def e01(lite):
    f1=FR('① 一句话出表：文件卡',TOP()+UM('导出张一这月流水')+AI('好了，张一 10 月的流水在这：',SC%'流水'+filecard('FAKE_张一-流水-1001至1015.xlsx','10-01 ～ 10-15','42')),lite,IB())
    pk=lambda on,a,b,q:'<div class=pk><span class="cb%s">%s</span><div class=a><b>%s</b><span>%s</span></div><span class=q>%s</span></div>'%(' on' if on else '',  '✓' if on else '',a,b,q)
    lst='<div class=g style="padding:6px 14px">'+pk(1,'FAKE_CK-0912','三级螺纹 25 · 09-12','28.0 吨')+pk(1,'FAKE_CK-0913','三级螺纹 32 · 09-13','12.5 吨')+pk(0,'FAKE_CK-0914','盘螺 8 · 09-14','6.0 吨')+pk(1,'FAKE_CK-0915','三级螺纹 25 · 09-15','10.0 吨')+'</div><div class=ba style="margin-top:12px"><div>全选</div><div class=m>导出 3 张</div></div>'
    f2=FR('② 先找单号再导：列出来勾选',TOP()+UM('导出华澳的出库单')+AI('FAKE_华澳 近期有 4 张出库单，勾选要导出的：',SC%'出库单'+lst.replace('<div class=g ','<div class=g ',1)),lite,IB())
    cf='<div class="g" style="padding:14px"><div style="font-size:15px;font-weight:700">导出到货通知单</div><div class=cells2 style="margin-top:12px"><div><div class=k>通知单</div><div class=v style="font-size:13px;padding-top:6px;white-space:nowrap">FAKE_DH-0915</div></div><div><div class=k>车数</div><div class=v>3</div></div><div><div class=k>合计（吨）</div><div class=v>46.5</div></div></div><div class=ba><div>取消</div><div class=m>确认导出</div></div></div>'
    f3=FR('③ 到货表导出前确认一次',TOP()+UM('导出 FAKE_华澳 的到货通知单')+AI('导出前请确认：',cf),lite,IB())
    return [f1,f2,f3]
SHEET('E01-对话导出','E01 对话里导出：文件卡／勾选再导／到货表确认卡','上排正常，下排 .lite 降级。落在：问 AI 对话页。',[e01(False),e01(True)],3,OUT)
# ---------- E03
def flow(lite,state):
    hd='<div class=hd3><span class=bk>‹</span><b>流水</b><span style="margin-left:auto">%s</span></div>'%exp()
    chips={'a':'<span>10-01 ～ 10-15 ▾</span><span>客户：全部 ▾</span><span>规格：全部 ▾</span>','b':'<span>10-01 ～ 10-15 ▾</span><span class=on>客户：FAKE_张一 ▾</span><span>规格：全部 ▾</span>','c':'<span>10-01 ～ 10-15 ▾</span><span class=on>客户：FAKE_张一 ▾</span><span class=on>规格：三级螺纹 25 ▾</span>'}[state]
    n={'a':('42','286.5'),'b':('18','98.0'),'c':('7','36.0')}[state]
    cells='<div class="g" style="margin:12px 14px 0;padding:12px"><div class=cells2 style="margin:0"><div><div class=k>行数</div><div class=v>%s</div></div><div><div class=k>合计（吨）</div><div class=v>%s</div></div></div></div>'%n
    rows='<div class=g style="margin:10px 14px 0;padding:2px 0">'+''.join('<div class=rowx><div class=a>FAKE_CK-09%d<span>%s</span></div><div class=b>%s 吨</div></div>'%(x,y,z) for x,y,z in [(12,'FAKE_张一 · 三级螺纹 25','28.0'),(15,'FAKE_张一 · 三级螺纹 25','10.0'),(13,'FAKE_张一 · 三级螺纹 32','12.5')])+'</div>'
    sheet=''
    if state=='b': pass
    return hd+'<div class=fch>%s</div>'%chips+cells+rows
def sel_sheet(lite):
    hd='<div class=hd3><span class=bk>‹</span><b>流水</b><span style="margin-left:auto">%s</span></div>'%exp()
    body=hd+'<div class=fch><span>10-01 ～ 10-15 ▾</span><span class=on>客户：全部 ▾</span><span>规格：全部 ▾</span></div><div class=scrim2></div>'
    opts=''.join('<div class=op style="height:48px%s">%s<span class=u>%s</span></div>'%(';background:rgba(255,255,255,.95);box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,90,.1)' if on else '',n,'已选' if on else '') for n,on in [('FAKE_张一',1),('FAKE_张二',0),('FAKE_华澳',0)])
    return body+'<div class=sheet3><div style="font-size:16px;font-weight:700;margin-bottom:10px">选客户</div>'+opts+'<div class=pb style="position:static;margin-top:10px"><div class=m>确定</div></div></div>'
def e03(lite):
    return [FR('① 流水页：导出右上，下方多两个筛选',flow(lite,'a'),lite),FR('② 点「客户」选单个',sel_sheet(lite),lite),FR('③ 两个筛选叠加：只会越筛越少，导出同口径',flow(lite,'c'),lite)]
SHEET('E03-流水导出筛选','E03 流水页导出加客户、规格两个筛选（只能收窄）','上排正常，下排 .lite。落在：流水页（二级页），日期筛选条右侧并排；导出入口沿用右上角胶囊。',[e03(False),e03(True)],3,OUT)
# ---------- E05
def tblcard(exp_state,lite):
    t='<div class=hrow style="margin-bottom:4px"><span class=tt>FAKE_华澳 本周能提</span>%s</div>'%(exp('导出 Excel') if exp_state=='a' else '<span class=exp style="color:#5E8F76"><svg width=14 height=14 viewBox="0 0 24 24" fill=none stroke="#5E8F76" stroke-width=2.4 stroke-linecap=round><path d="M5 12l5 5 9-10"/></svg>已生成</span>')
    r='<div class=tbl><div class=r><span>三级螺纹 25</span><b>28.0 吨</b></div><div class=r><span>三级螺纹 32</span><b>12.5 吨</b></div><div class=r><span>盘螺 8</span><b>6.0 吨</b></div><div class=r style="font-weight:700"><span>合计</span><b>46.5 吨</b></div></div>'
    return '<div class=g style="margin-top:10px;padding:12px 14px">%s%s</div>'%(t,r)
def e05(lite):
    f1=FR('① 回答里的表格卡：右上「导出 Excel」',TOP()+UM('FAKE_华澳 这周能提哪些货')+AI('本周能提的货：',tblcard('a',lite)),lite,IB())
    fc='<div class="g fcard" style="margin-top:10px">%s<div style="flex:1"><div class=nm2>FAKE_华澳-本周可提.xlsx</div><div style="font-size:11px;color:#5F6368;margin-top:3px">4 行 · 与上表一致</div></div><span class=exp>打开</span></div>'%ic('xls',40,None,22)
    f2=FR('② 点后：文件卡接在表下，行数与表一致',TOP()+UM('FAKE_华澳 这周能提哪些货')+AI('本周能提的货：',tblcard('b',lite)+fc),lite,IB())
    return [f1,f2]
SHEET('E05-表格卡导出','E05 AI 回答里的表格卡右上一键导出 Excel','上排正常，下排 .lite。落在：问 AI 回答里的表格卡（卡标题行右端）。',[e05(False),e05(True)],2,OUT)
# ---------- E04 按各页真实 wxml 画：有首张汇总卡的放卡标题行右端，没有的放页头数格行/分组标题行右端
def GL(t,right=''): return '<div style="display:flex;align-items:center;justify-content:space-between;margin:14px 18px 6px;font-size:13px;font-weight:600;color:#43464A"><span>%s</span>%s</div>'%(t,right)
def HD(t,right=''): return '<div class=hd3><span class=bk>‹</span><b>%s</b><span style="margin-left:auto">%s</span></div>'%(t,right)
def CARD(rows): return '<div class=g style="margin:0 14px;padding:2px 0">'+''.join('<div class=rowx><div class=a>%s<span>%s</span></div><div class=b>%s</div></div>'%r for r in rows)+'</div>'
def entry(): return '<div class=g style="margin:10px 14px 0;padding:0"><div class=rowx><div class=a>导入开票文件</div><div class=b>›</div></div><div class=rowx><div class=a>拍照识别发票</div><div class=b>›</div></div></div>'
def NC(pairs): return '<div class=cells2 style="margin:0">'+''.join('<div><div class=k>%s</div><div class=v>%s</div></div>'%p for p in pairs)+'</div>'
def pg_settle1(e): return HD('结算')+GL('销售待结算',e)+CARD([('FAKE_CK-0915','FAKE_华澳 · 10-15 · 28.0 吨','报价待核'),('FAKE_CK-0912','FAKE_张一 · 10-12 · 12.5 吨','报价待核'),('FAKE_CK-0910','FAKE_张二 · 10-10 · 9.0 吨','报价待核')])
def pg_settle2(e): return HD('结算')+GL('已结算单据',e)+CARD([('FAKE_JS-0914','FAKE_华澳 · 10-14','已结算'),('FAKE_JS-0911','FAKE_张一 · 10-11','已结算'),('FAKE_JS-0909','FAKE_张二 · 10-09','已结算')])
def pg_inv1(e): return HD('销项发票')+entry()+GL('待开票提货申请单',e)+CARD([('FAKE_TH-0915','FAKE_华澳 · 10-15 · 28.0 吨','¥25,480'),('FAKE_TH-0912','FAKE_张一 · 10-12 · 12.5 吨','¥11,375')])
def pg_inv2(e): return HD('销项发票')+entry()+'<div style="display:flex;justify-content:flex-end;margin:10px 18px 6px">%s</div>'%e+CARD([('FAKE_FP-0914','FAKE_华澳 · 10-14','¥25,480　3 单'),('FAKE_FP-0911','FAKE_张一 · 10-11','¥11,375　1 单')])
def pg_stock(e): return HD('库存')+'<div class=g style="margin:12px 14px 0;padding:14px"><div class=hrow><span class=tt style="font-weight:600;font-size:13px">在库合计</span>%s</div><div style="font-size:30px;font-weight:700;margin-top:2px">312.0<span style="font-size:14px;font-weight:500"> 吨</span></div><div style="margin-top:10px">%s</div></div><div style="display:flex;gap:10px;margin:10px 14px 0"><span class=exp style="height:34px">对清单批量查</span><span class=exp style="height:34px">导出现货图</span></div>'%(e,NC([('库存占用','¥28.4 万'),('可用','246.5 吨')]))
def pg_unit(e): return '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px 0"><span style="font-size:20px;font-weight:700">单位寄存货</span>%s</div><div style="margin:8px 18px 0"><span class=exp style="height:30px">FAKE_单位甲 ▾</span></div><div class=fch style="margin-top:10px"><span class=on>余额</span><span>入</span><span>出</span><span>流水</span></div>'%e+CARD([('三级螺纹 25','件数 120　账面 36.0','可用 28.0'),('三级螺纹 32','件数 60　账面 18.5','可用 18.5')])
def pg_mill(e): return '<div class=g style="margin:12px 14px 0;padding:14px"><div class=hrow><span class=tt style="font-size:17px;font-weight:700">建龙厂库存</span><span class=exp style="min-width:44px;justify-content:center;height:40px;flex-direction:column;gap:0;padding:0 8px"><b style="font-size:10px">10 月</b><b style="font-size:15px">15</b></span></div><div class=hrow style="margin-top:6px"><span style="font-size:12px;color:#5F6368">山西建龙资源 · 单位 件</span>%s</div></div><div class=g style="margin:10px 14px 0;padding:2px 0"><div class=rowx><div class=a>螺纹钢<span>5 个规格</span></div><div class=b>820 件</div></div></div>'%e
def pg_profit(e): return HD('毛利')+GL('在库规格',e)+'<div class=g style="margin:0 14px;padding:2px 0">'+''.join('<div class=rowx><div class=a>%s</div></div><div style="display:flex;padding:0 16px 10px">%s</div>'%(n,'<div class=cells2 style="margin:0;width:100%%"><div><div class=k>在库吨数</div><div class=v>%s</div></div><div><div class=k>指导价</div><div class=v>%s</div></div></div>'%(a,b)) for n,a,b in [('三级螺纹 25','128.0','910'),('三级螺纹 32','64.5','905')])+'</div>'
def pg_climit(e): return HD('授信额度')+'<div class=g style="margin:12px 14px 0;padding:14px"><div class=hrow><span class=tt style="font-weight:600;font-size:13px">可用额度</span>%s</div><div style="font-size:30px;font-weight:700;margin-top:2px">180<span style="font-size:14px;font-weight:500"> 万元</span></div><div style="height:6px;border-radius:3px;background:rgba(92,100,107,.18);margin:10px 0"><div style="width:64%%;height:6px;border-radius:3px;background:#8C939B"></div></div>%s</div>'%(e,NC([('已预付','500'),('已用','320'),('使用率','64%')]))
def pg_prices(e): return HD('指导价')+GL('已存报价日期',e)+CARD([('10-15','12 个品种','建龙价 / 网价'),('10-14','12 个品种','建龙价 / 网价'),('10-13','12 个品种','建龙价 / 网价')])
def pg_veh(e): return '<div class=g style="margin:12px 14px 0;padding:14px"><div style="font-size:22px;font-weight:700">FAKE_晋A12345</div><div style="font-size:12px;color:#5F6368;margin:2px 0 10px">FAKE_司机甲</div><div style="display:flex;align-items:flex-end;gap:6px"><div style="flex:1">%s</div>%s</div></div><div class=fch style="margin-top:10px"><span class=on>全部</span><span>入库</span><span>出库</span></div>'%(NC([('近 30 天','64 趟'),('入','31 趟'),('出','33 趟')]),e)+CARD([('10-15 出库','FAKE_CK-0915','28.0 吨')])
PAGES=[('待结算','settle',pg_settle1,'销售待结算分组标题行右端'),('已结算','settle',pg_settle2,'已结算单据分组标题行右端'),('未开票','saleinvoice',pg_inv1,'待开票提货申请单分组标题行右端'),('已开票','saleinvoice',pg_inv2,'无标题行：列表上方右对齐单独一行（新增一行）'),('库存','inventory',pg_stock,'首张汇总卡（hero）标题行右端；btnrow 现有「导出现货图」不动'),('寄存余额和流水','unitstock',pg_unit,'页标题行右端'),('钢厂库存','millstock',pg_mill,'首张汇总卡副标题行右端（标题右侧已有日历块）'),('毛利','profit',pg_profit,'在库规格分组标题行右端（业务经理视图）'),('授信','climit',pg_climit,'首张汇总卡「可用额度」标题行右端'),('指导价','prices',pg_prices,'已存报价日期分组标题行右端'),('车辆','vehicle',pg_veh,'页头数格行右端（无汇总卡，不增行）')]
def e04(lite=False):
    cells=[]
    for nm,pg,fn,where in PAGES:
        if lite and pg!='inventory': continue
        cells.append(cell('%s（pages/%s）· %s'%(nm,pg,where),'<div class=dev style="height:330px;overflow:hidden"><div class="ph%s" style="height:322px!important;width:375px;border-radius:42px"><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s</div></div>'%(' lite' if lite else '',fn(exp()))))
    return cells
cs=e04()+e04(True)
SHEET('E04-列表导出入口','E04 11 个列表加导出入口：按各页真实版面放（有汇总卡放卡标题行，没有的放分组标题行／数格行右端）','只读各页 wxml 后逐页画；末格为 .lite（库存页代表）。不动看板首屏；对账表现有文字链「导出对账表 Excel」、库存页「导出现货图」均不动。',[cs[0:4],cs[4:8],cs[8:12]],4,OUT,h=3*410+130)
print('E done')
