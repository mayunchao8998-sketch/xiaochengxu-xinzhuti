s=open('gen_g.py').read()
def rep(a,b):
    global s
    assert a in s,a
    s=s.replace(a,b)
KOU="'<div class=rw style=\"min-height:34px\"><div class=a style=\"font-size:11px;color:#5F6368\">口径 · 保本价＝剩余层按吨加权成本＋层库龄×0.45；压库利息＝取用层库龄×0.45</div></div>'"
s=s.replace("top3=lambda","KOU="+KOU+"\ntop3=lambda",1)
s=s.replace("C('保本价','984.8','','整规格')","C('保本价','998.9','','整规格')")
rep("至少卖到 <b>984.8</b>","至少卖到 <b>998.9</b>")
s=s.replace("rw('最低能卖到','998.9 元/吨')","rw('运费','12 元/吨')+rw('最低能卖到','1,010.9 元/吨')")
s=s.replace("rw('12×9 · 销售','910 元/吨','neg'),'盈亏对照","rw('12×9 · 销售','910 元/吨','neg')+KOU,'盈亏对照")
s=s.replace("rw('12×9 · 销售','1,080 元/吨','pos'),'盈亏对照","rw('12×9 · 销售','1,080 元/吨','pos')+KOU,'盈亏对照")
rep("rw('12×9 · 销售','1,010 元/吨','pos')","rw('12×9 · 销售','1,080 元/吨','pos')") if "rw('12×9 · 销售','1,010 元/吨','pos')" in s else None
s=s.replace("C('保本价','984.8'),C('最低价','998.9')","C('保本价','998.9'),C('最低价','1,010.9')")
s=s.replace("C('保本价','984.8','am'),C('最低价','998.9','am')","C('保本价','998.9','am'),C('最低价','1,010.9','am')")
rep("低于保本价 74.8 元/吨","低于保本价 88.9 元/吨")
rep("form('1010','',","form('1020','',")
rep("price=='1010'","price=='1020'");rep("'30,300 元'","'30,600 元'")
rep("C('现单价','1,010','pos')","C('现单价','1,020','pos')")
rep("填 1010：高于最低价","填 1020：高于最低价")
a=s.index("def g04");b=s.index("def g05")
g04='''def g04(lite):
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
'''
s=s[:a]+g04+s[b:]
a=s.index("def g05");b=s.index("def g06")
g05='''def g05(lite):
    hd='<div class=g style="padding:8px 14px"><div style="font-size:12px;color:#5F6368"><span class=dot></span>数据截至 周一 08:00（封存）</div></div>'
    col=lambda w,t,al='right',st='':'<div style="width:%dpx;text-align:%s;%s">%s</div>'%(w,al,st,t)
    H_='<div class=rw style="min-height:26px;font-size:11px;color:#5F6368"><div style="width:20px"></div><div class=a>规格</div>'+col(56,'在库 吨')+col(70,'库龄档','center')+col(64,'浮亏 元')+'</div>'
    R=lambda n,sp,t,age,v:'<div class=rw style="min-height:46px"><div style="width:20px;color:#80848A;font-size:12px">%d</div><div class=a><b>%s</b></div>%s%s%s</div>'%(n,sp,col(56,t,'right','font-variant-numeric:tabular-nums'),col(70,'<span class=pill>%s</span>'%age,'center'),col(64,v,'right','font-weight:600;color:#8A3A34;font-variant-numeric:tabular-nums'))
    r1=R(1,'12×9','125','31–60 天','-9,350');r2=R(2,'14×9','80','61–90 天','-4,180');r3=R(3,'16×9','45','0–30 天','-1,260')
    f1=ph('周报 · 亏损风险',hd+g(H_+r1+r2+r3,'亏损风险规格 · 按最该处理排',SRC),lite=lite)
    exp=g(H_+r1+'<div style="margin:6px 0 2px;font-size:11px;color:#5F6368">卖还是压 · 30 吨</div>'+cells(C('现在卖','-2,700','neg'),C('压 30 天','-3,105','neg'),C('压 60 天','-3,510','neg'),cls='c3')+rw('挂牌区间','880～940 元/吨','','挂牌价统计，不是成交预测')+'<div class=acts><span>去提计划</span><span>问 AI</span></div>','亏损风险规格 · 按最该处理排',SRC)+g(r2+r3)
    f2=ph('周报 · 亏损风险',hd+exp,lite=lite)
    return [fr('周报：亏损风险规格排行（均引用封存快照）',f1),fr('展开第 1 条：同一份卖还是压测算',f2)]
'''
s=s[:a]+g05+s[b:]
a=s.index("def g06");b=s.index("def g07")
g06='''def g06(lite):
    mk=lambda sale,w,amt,cc,tip:ph('计划详情',g(cells(C('合计',w,'','吨'),C('金额',amt,'','元'),C('付款','先款后货')),'审批要看的')+g(cc+cells(C('单价',sale,'','元/吨'),C('吨数',w,'','吨'),C('金额',amt,'','元'),cls='c3'),'盈亏对照 · 先进先出 与 整规格',SRC)+'<div class="alert am"><div class=t><i></i>两本账方向不同</div>%s</div>'%tip+bar2(),lite=lite)
    a=mk('990','30.0','29,700',cells(C('本单毛利 · 先进先出','-300','neg','取用层 1,000'),C('整规格毛利','156','pos'),C('加权成本','984.8'),cls='c3'),'账面这单亏 <b>300</b> 元，整规格算还赚 <b>156</b> 元。账面照出，卖价在整体保本线之上')
    b=mk('950','25.0','23,750',cells(C('本单毛利 · 先进先出','1,250','pos','取用层 900'),C('整规格毛利','-690','neg'),C('加权成本','977.6'),cls='c3'),'账面这单赚 <b>1,250</b> 元，整规格算亏 <b>690</b> 元。便宜层先出，剩下的货成本更高')
    return [fr('账面亏、整体赚',a),fr('账面赚、整体亏（1000 层已出完，剩 25 吨@900、60 吨@1010）',b)]
'''
s=s[:a]+g06+s[b:]
rep("%s<div class=acts><span>复制</span><span>导出</span></div></div>'%(g(cells(C('收入','1,284,600'),C('成本','1,201,300'),C('毛利','83,300','pos'),cls='c3'),'',SRC))","%s<div class=acts><span>复制</span><span>导出</span></div></div>'%(cells(C('收入','1,284,600'),C('成本','1,201,300'),C('毛利','83,300','pos'),cls='c3'))")
s=s.replace("C('保本价','984.8')","C('保本价','998.9')")
s=s.replace("知道亏，批准","知道亏，照出")
rep("整体亏 2,244 元，保本价 984.8 元/吨","整体亏 2,244 元，保本价 998.9 元/吨")
rep("本周累计 394 元","三个规格本周累计 788 元")
rep("'在库成本高于现价的规格 2 个'","'在库成本高于现价的规格 3 个'")
rep("A('跌价风险'","A('跌价风险 3 个'")
rep("shot(no+'-'+nm,title,'数据全部虚构；12×9 三个账面成本层 1000/900/1010 元/吨，剩余 40/25/60 吨，现价 910；先款后货'","meta={'G06':'数据全部虚构；第 1 帧：12×9 三层 1000/900/1010，剩 40/25/60 吨；第 2 帧：1000 层已出完，剩 25 吨@900、60 吨@1010，加权成本 977.6；先款后货'}.get(no,'数据全部虚构；12×9 三个账面成本层 1000/900/1010 元/吨，剩余 40/25/60 吨，现价 910，运费 12 元/吨；先款后货')\n    shot(no+'-'+nm,title,meta")
open('gen_g.py','w').write(s)
