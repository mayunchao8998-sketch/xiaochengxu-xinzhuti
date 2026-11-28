# -*- coding: utf-8 -*-
from glib import *
KOU='<div class=rw style="min-height:34px"><div class=a style="font-size:11px;color:#5F6368">口径 · 保本价＝剩余层按吨加权成本＋层库龄×0.45；压库利息＝取用层库龄×0.45</div></div>'
top3=lambda a='27,300': g(cells(C('合计','30.0','','吨'),C('金额',a,'','元'),C('付款','先款后货')),'审批要看的')
spec=lambda sale='910': g(rw('12×9 · 30 吨','销售 %s 元/吨'%sale)+rw('今日指导','960 元/吨','','差 %+d'%(int(sale)-960)),'')
def bar2(a='驳回',b='批准'): return '<div class=bar><div class=btn>%s</div><div class="btn m f">%s</div></div>'%(a,b)
def four(neg=True,branch=False):
    if branch:
        c=cells(C('本单毛利','-2,700','neg','先进先出'),C('库龄档','31–60 天','','天'),C('扣利息后','-3,402','neg','元'),C('保本价','998.9','','整规格'),cls='c4')
    else:
        c=cells(C('本单毛利','-2,700','neg','先进先出'),C('压库利息','702','','元'),C('扣利息后','-3,402','neg','元'),C('保本价','998.9','','整规格'),cls='c4')
    return c
def alert(): return '<div class=alert><div class=t><i></i>低于保本价</div>账面亏 <b>2,700</b> 元，整体亏 <b>2,244</b> 元，至少卖到 <b>1,010.9</b> 元/吨</div>'
def g01(lite):
    f1=ph('计划详情',top3()+g(four()+rw('运费','12 元/吨')+rw('最低能卖到','1,010.9 元/吨')+rw('12×9 · 销售','910 元/吨','neg')+KOU,'盈亏对照 · 12×9 · 先进先出',SRC)+alert()+bar2(),lite=lite)
    f2=ph('计划详情',top3('32,400')+g(cells(C('本单毛利','2,400','pos','先进先出'),C('压库利息','702','','元'),C('扣利息后','1,698','pos','元'),C('保本价','998.9','','整规格'),cls='c4')+rw('运费','12 元/吨')+rw('最低能卖到','1,010.9 元/吨')+rw('12×9 · 销售','1,080 元/吨','pos')+KOU,'盈亏对照 · 12×9 · 先进先出',SRC)+bar2(),lite=lite)
    f3=ph('计划详情',top3()+g(four(branch=True)+rw('运费','12 元/吨')+rw('最低能卖到','1,010.9 元/吨')+rw('12×9 · 销售','910 元/吨','neg')+KOU,'盈亏对照 · 12×9 · 先进先出',SRC)+alert()+bar2(),lite=lite)
    return [fr('公司领导/贸易分公司领导 · 低于保本价：强提醒，批准照常可点',f1),fr('公司领导 · 高于保本价：只有数格，无提醒',f2),fr('分公司/科室领导 · 库龄只给档位，无逐批进价',f3)]
def g02(lite):
    form=lambda price,cls,rest: ph('提计划',g('<div class=lbl>规格</div><div class=inp>12×9<span class=u>›</span></div><div class=fld><div class=inp>30<span class=u>吨</span></div><div class="inp %s">%s<span class=u>元/吨</span></div></div>'%(cls,price)+rest)+'<div class=bar style="flex-direction:column;gap:6px"><div style="display:flex;font-size:12px;color:#43464A;padding:0 4px"><span>合计 30 吨</span><span style="margin-left:auto">%s</span></div><div class="btn m">提交审批 · 1 车</div></div>'%(('30,600 元' if price=='1020' else '27,300 元') if price!='' else '还有 1 行未填单价'),lite=lite)
    mk=lambda lab,min_,cl,ex='':'<div style="margin-top:8px">'+cells(C('保本价','984.8','am' if cl else ''),C('最低价','998.9','am' if cl else ''),C('现单价',lab,'am' if cl else ''),cls='c3')+ex+'</div>'
    f1=form('','', '<div class=sec style="margin-top:10px">价格底线</div>'+cells(C('保本价','998.9'),C('最低价','1,010.9'),C('现单价','—'),cls='c3'))
    f2=form('910','warn','<div class=sec style="margin-top:10px">价格底线</div>'+cells(C('保本价','998.9','am'),C('最低价','1,010.9','am'),C('现单价','910','am'),cls='c3')+'<div style="margin-top:4px"><span class="pill am"><span class=dot style="background:#B0883A"></span>低于保本价 88.9 元/吨</span></div>')
    f3=form('1020','','<div class=sec style="margin-top:10px">价格底线</div>'+cells(C('保本价','998.9'),C('最低价','1,010.9'),C('现单价','1,020','pos'),cls='c3'))
    return [fr('未填单价：数格先出，现单价为空',f1),fr('填 910：单价框与数格变提醒色，提交钮照常可点',f2),fr('填 1020：高于最低价，保持常色',f3)]
def g03(lite):
    ans=lambda inner,sec:'<div style="margin:6px 18px 0;font-size:15px;line-height:1.6">%s</div>'%inner
    q='<div style="margin:12px 18px 0;align-self:flex-end;text-align:right"><span style="display:inline-block;background:rgba(70,76,82,.14);padding:8px 14px;border-radius:16px;font-size:14px">12×9 这 30 吨，现在卖还是压</span></div>'
    meta='<div style="margin:12px 18px 0;font-size:11px;color:#5F6368"><span class=dot></span>查了：库存、先进先出成本、挂牌价 · 数据截至 09:41</div>'
    ok=g(cells(C('现在卖','-2,700','neg'),C('压 30 天','-3,105','neg'),C('压 60 天','-3,510','neg'))+'<div style="height:.5px;background:rgba(60,66,72,.12);margin:2px 0"></div>'+cells(C('新增利息','0'),C('新增利息','405'),C('新增利息','810')),'锁定盈亏 · 按现价 910 · 30 吨',SRC)+g(rw('挂牌区间','880～940 元/吨')+rw('口径','挂牌价统计，不是成交预测'),'')
    miss=g(cells(C('现在卖','缺报价','am'),C('压 30 天','缺报价','am'),C('压 60 天','缺报价','am'))+'<div style="margin-top:6px"><span class="pill am">缺报价，不给结论</span></div>','锁定盈亏 · 30 吨')+g(rw('挂牌区间','880～940 元/吨')+rw('口径','挂牌价统计，不是成交预测'),'')
    a=lambda b:ph('问 AI',q+meta+b+'<div class=acts style="margin:10px 18px"><span>复制</span><span>再问</span><span>去提计划</span></div>',back=False,lite=lite)
    return [fr('回答：三列数格，挂牌区间单列并标口径',a(ok)),fr('缺报价：不给结论',a(miss))]
def g04(lite):
    col=lambda w,t,al='right',st='':'<div style="width:%dpx;text-align:%s;%s">%s</div>'%(w,al,st,t)
    num='font-weight:600;font-variant-numeric:tabular-nums'
    hdr='<div class=rw style="min-height:26px;font-size:11px;color:#5F6368"><div class=a>规格</div>'+col(62,'建议 吨')+col(76,'库龄档','center')+col(62,'每日利息 元')+'</div>'
    L=lambda s_,t,age,d:'<div class=rw style="min-height:46px"><div class=a><b>%s</b></div>%s%s%s</div>'%(s_,col(62,t,'right',num),col(76,'<span class=pill>%s</span>'%age,'center'),col(62,d,'right',num))
    lst=hdr+L('12×9','30','31–60 天','56.3')+L('14×9','20','61–90 天','36.0')+L('16×9','10','0–30 天','20.3')
    lh='<div class=rw style="min-height:26px;font-size:11px;color:#5F6368"><div class=a>账面成本层</div>'+col(90,'进价 元/吨')+col(80,'剩余 吨')+'</div>'
    LR=lambda n,p,t:'<div class=rw><div class=a>层 %d</div>%s%s</div>'%(n,col(90,p,'right',num),col(80,t,'right',num))
    lay=g(lh+LR(1,'1,000','40')+LR(2,'900','25')+LR(3,'1,010','60')+'<div style="margin-top:6px"><span class="pill">账面成本层，不是实物批次</span></div>','12×9 展开')
    f1=ph('先处理哪个规格',g(lst,'按处理优先排序',SRC)+lay,lite=lite)
    f2=ph('先处理哪个规格',g(lst,'按处理优先排序',SRC)+g(rw('12×9','库龄档 31–60 天')+rw('14×9','库龄档 61–90 天'),'展开'),lite=lite)
    return [fr('公司领导：可展开账面成本层',f1),fr('分公司/科室领导：只有规格与库龄档',f2)]
def g05(lite):
    hd='<div class=g style="padding:8px 14px"><div style="font-size:12px;color:#5F6368"><span class=dot></span>数据截至 周一 08:00（封存）</div></div>'
    col=lambda w,t,al='right',st='':'<div style="width:%dpx;text-align:%s;%s">%s</div>'%(w,al,st,t)
    H_='<div class=rw style="min-height:26px;font-size:11px;color:#5F6368"><div style="width:20px"></div><div class=a>规格</div>'+col(56,'在库 吨')+col(70,'库龄档','center')+col(64,'浮亏 元')+'</div>'
    R=lambda n,sp,t,age,v:'<div class=rw style="min-height:46px"><div style="width:20px;color:#80848A;font-size:12px">%d</div><div class=a><b>%s</b></div>%s%s%s</div>'%(n,sp,col(56,t,'right','font-variant-numeric:tabular-nums'),col(70,'<span class=pill>%s</span>'%age,'center'),col(64,v,'right','font-weight:600;color:#8A3A34;font-variant-numeric:tabular-nums'))
    r1=R(1,'12×9','125','31–60 天','-9,350');r2=R(2,'14×9','80','61–90 天','-4,180');r3=R(3,'16×9','45','0–30 天','-1,260')
    f1=ph('周报 · 亏损风险',hd+g(H_+r1+r2+r3,'亏损风险规格 · 按最该处理排',SRC),lite=lite)
    exp=g(H_+r1+'<div style="margin:6px 0 2px;font-size:11px;color:#5F6368">卖还是压 · 30 吨</div>'+cells(C('现在卖','-2,700','neg'),C('压 30 天','-3,105','neg'),C('压 60 天','-3,510','neg'),cls='c3')+rw('挂牌区间','880～940 元/吨','','挂牌价统计，不是成交预测')+'<div class=acts><span>去提计划</span><span>问 AI</span></div>','亏损风险规格 · 按最该处理排',SRC)+g(r2+r3)
    f2=ph('周报 · 亏损风险',hd+exp,lite=lite)
    return [fr('周报：亏损风险规格排行（均引用封存快照）',f1),fr('展开第 1 条：同一份卖还是压测算',f2)]
def g06(lite):
    mk=lambda sale,w,amt,cc,tip:ph('计划详情',g(cells(C('合计',w,'','吨'),C('金额',amt,'','元'),C('付款','先款后货')),'审批要看的')+g(cc+cells(C('单价',sale,'','元/吨'),C('吨数',w,'','吨'),C('金额',amt,'','元'),cls='c3'),'盈亏对照 · 先进先出 与 整规格',SRC)+'<div class="alert am"><div class=t><i></i>两本账方向不同</div>%s</div>'%tip+bar2(),lite=lite)
    a=mk('990','30.0','29,700',cells(C('本单毛利 · 先进先出','-300','neg','取用层 1,000'),C('整规格毛利','156','pos'),C('加权成本','984.8'),cls='c3'),'账面这单亏 <b>300</b> 元，整规格算还赚 <b>156</b> 元。账面照出，卖价在整体加权成本之上')
    b=mk('950','25.0','23,750',cells(C('本单毛利 · 先进先出','1,250','pos','取用层 900'),C('整规格毛利','-690','neg'),C('加权成本','977.6'),cls='c3'),'账面这单赚 <b>1,250</b> 元，整规格算亏 <b>690</b> 元。便宜层先出，剩下的货成本更高')
    return [fr('账面亏、整体赚',a),fr('账面赚、整体亏（1000 层已出完，剩 25 吨@900、60 吨@1010）',b)]
def g07(lite):
    S=lambda t,v,s='':rw(t,v,'',s)
    base=lambda:g(cells(C('收入','1,284,600'),C('先进先出成本','1,201,300'),C('毛利','83,300','pos'),cls='c3'),'出账稿 · 10/05–10/11 · 先进先出',SRC)
    docs=base()+g(rw('亏损单 2 张','-3,850','neg','JS-FAKE-0412 张一·华澳 -2,700：售价低于账面成本层')+rw('跌价风险','-9,350','neg','12×9 在库成本 984.8，现价 910')+rw('已出库未开票','3 单 · 86.4 吨'),'')
    f1=ph('出账稿',docs+'<div class=bar><div class=btn>复制</div><div class="btn m">导出</div></div>',lite=lite).replace('class=ph>','class=ph style="height:720px">')
    half='<div class=scrim></div><div class=sheet style="height:62%%"><div class=grab></div><div class=st>出账稿<span class=x>半屏 ⌃</span></div>%s<div class=acts><span>复制</span><span>导出</span></div></div>'%(cells(C('收入','1,284,600'),C('成本','1,201,300'),C('毛利','83,300','pos'),cls='c3'))
    f0=ph('总览',g(cells(C('本周毛利','83,300','pos'),C('亏损单','2','neg'),C('跌价风险','-9,350','neg'),cls='c3'),'盈亏')+half,lite=lite)
    diff=g(rw('毛利 较上期','-12,400','neg','上期 95,700 → 本期 83,300'+SRC)+rw('亏损单 较上期','+1 张','','上期 1 张 → 本期 2 张'+SRC)+rw('跌价风险 较上期','-3,100','neg','上期 -6,250 → 本期 -9,350'+SRC)+rw('已出库未开票 较上期','+1 单','','上期 2 单 → 本期 3 单'+SRC),'与上期差异')
    f2=ph('出账稿',base()+diff+'<div class=bar><div class=btn>复制</div><div class="btn m">导出</div></div>',lite=lite)
    return [fr('① 半屏面板：从总览拉起，可复制、导出',f0),fr('② 全屏稿：收入、成本、毛利、亏损单、跌价、未开票',f1),fr('③ 与上期差异：逐条带出处，无回款内容',f2)]
def g08(lite):
    f1=ph('销售结算',g(cells(C('结算毛利','-2,700','neg','先进先出'),C('吨数','30.0','','吨'),C('金额','27,300','','元'),cls='c3'),'JS-FAKE-0412 · 张一 · FAKE_华澳')+g('<div style="display:flex;align-items:center"><span class="pill am"><span class=dot class=am style="background:#B0883A"></span>已送领导确认</span><span style="margin-left:auto;font-size:12px;color:#5F6368">10/12 14:20</span></div>','结算状态'),lite=lite)
    f2=ph('待我确认',g(cells(C('结算毛利','-2,700','neg'),C('每吨','-90','neg','元'),C('保本价','998.9')))+alert().replace('低于保本价','亏损结算')+'','JS-FAKE-0412 · 业务经理 张一 · FAKE_华澳',lite=lite) if False else ph('待我确认',g(cells(C('结算毛利','-2,700','neg'),C('每吨','-90','neg','元'),C('保本价','998.9'),cls='c3'),'JS-FAKE-0412 · 张一 · FAKE_华澳',SRC)+alert().replace('低于保本价','亏损结算')+'<div class=bar><div class=btn>退回</div><div class="btn w f">知道亏，照出</div></div>',lite=lite)
    f3=ph('销售结算',g(cells(C('结算毛利','-2,700','neg','先进先出'),C('吨数','30.0','','吨'),C('金额','27,300','','元'),cls='c3'),'JS-FAKE-0412 · FAKE_华澳')+'<div class=bar><div class="btn m">结算出账</div></div><div class=scrim></div><div style="position:absolute;left:30px;right:30px;top:240px;padding:18px;border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(246,246,244,.78));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(28px);box-shadow:0 20px 50px rgba(37,39,42,.3)" class=dlg><div style="font-size:16px;font-weight:600">这单账面亏 2,700 元</div><div style="font-size:13px;margin-top:8px;color:#43464A">整体亏 2,244 元，至少卖到 1,010.9 元/吨</div><div style="display:flex;gap:10px;margin-top:16px"><div class=btn>取消</div><div class="btn w f">知道亏，照出</div></div></div>',lite=lite)
    f4=ph('待审批',g(cells(C('毛利','-2,700','neg'),C('保本价','998.9'),C('扣利息后','-3,402','neg'),cls='c3'),'PLAN-FAKE-0233 · FAKE_华澳 · 30 吨',SRC)+alert()+'<div class=bar><div class=btn>驳回</div><div class="btn w f">知道亏，照出</div></div>',lite=lite)
    return [fr('① 业务侧：结算亏损，状态「已送领导确认」，无放行钮',f1),fr('② 领导收到的确认卡：退回 / 知道亏，照出',f2),fr('③ 领导自己操作：点结算出账后弹一次确认',f3),fr('④ 计划审批卡：同款确认，批准钮换成「知道亏，照出」',f4)]
def g09(lite):
    A=lambda c,t,hw:'<div class=rw style="min-height:64px;align-items:flex-start;padding:8px 0"><div class=a><b>%s</b>%s<div class=s>%s</div><div style="font-size:12px;margin-top:4px;color:#3E5A4A">%s</div></div></div>'%(c,SRC,t,hw)
    lst=A('本周亏损单 2 张','合计 -3,850 元','到待确认页，知道亏照出或退回')+A('亏损风险规格 3 个','12×9 最重，浮亏 9,350 元','看卖还是压测算，定先处理哪个规格')+A('跌价风险 3 个','在库成本高于现价的规格 3 个','复核挂牌价，决定是否停止补进')+A('压库利息','三个规格本周累计 788 元','30 吨以上库龄超 60 天的规格先卖')+A('两账打架 1 单','账面亏 300、整规格赚 156','按账面出账，向领导说明卖价在整体加权成本之上')
    hd='<div class=g style="padding:8px 14px"><div style="font-size:12px;color:#5F6368"><span class=dot></span>数据截至 周一 08:00（封存）</div></div>'
    f1=ph('周报 · 盈亏注意点',hd+g(lst,'本周 5 条'),lite=lite)
    f2=ph('周报 · 盈亏注意点',hd+g(A('亏损风险规格 3 个','12×9 最重，浮亏 9,350 元','看卖还是压测算，定先处理哪个规格')+cells(C('现在卖','-2,700','neg'),C('压 30 天','-3,105','neg'),C('压 60 天','-3,510','neg'),cls='c3')+'<div class=acts><span>看测算</span><span>去提计划</span><span>稍后</span></div>','展开一条'),lite=lite)
    return [fr('列表：五类各一条，带出处和处理办法',f1),fr('展开一条：直达 G03 测算与动作',f2)]
JOBS=[('G01','审批详情-保本价对照',g01,'G01 审批详情：四数并排＋最低能卖到＋低于保本价强提醒'),('G02','提计划-实时保本价',g02,'G02 提计划页：单价下实时保本价、最低价'),('G03','卖还是压',g03,'G03 卖还是压：三列锁定盈亏与利息'),('G04','先处理哪个规格',g04,'G04 先处理哪个规格'),('G05','周报-亏损风险排行',g05,'G05 周报：亏损风险规格排行'),('G06','两账打架提示',g06,'G06 两账打架提示'),('G07','出账稿',g07,'G07 出账稿面板'),('G08','亏损单领导确认',g08,'G08 亏损单须领导确认'),('G09','周报-盈亏注意点',g09,'G09 周报 AI 主动提醒盈亏注意点')]
import sys
for no,nm,fn,title in JOBS:
    if len(sys.argv)>1 and no not in sys.argv[1:]: continue
    fs=fn(False); lt=fn(True)
    # lite：取第一帧的降级版；G08 取 ②④
    pick={'G08':[1,3]}.get(no,[0])
    ls=[fr(f_.split('</div>')[0].split('>')[-1]+' · .lite 降级',lt[i].split('</div>',1)[1]) if False else lt[i].replace('<div class=cp>','<div class=cp>.lite 降级 · ',1) for i in pick]
    allf=fs+ls
    rows=(len(allf)+3)//4
    meta={'G06':'数据全部虚构；第 1 帧：12×9 三层 1000/900/1010，剩 40/25/60 吨；第 2 帧：1000 层已出完，剩 25 吨@900、60 吨@1010，加权成本 977.6；先款后货'}.get(no,'数据全部虚构；12×9 三个账面成本层 1000/900/1010 元/吨，剩余 40/25/60 吨，现价 910，运费 12 元/吨；先款后货')
    shot(no+'-'+nm,title,meta,row(*allf),W(min(4,len(allf))),H(rows))
print('ok')
