# -*- coding: utf-8 -*-
from common import *
def card(inner): return '<div class="card2 nb" style="padding:12px 16px;margin-bottom:10px">'+inner+'</div>'
def lab(t): return '<div class="sec">%s</div>'%t
def fa():
    c1=card('<div class="mr"><b style="font-size:15px">结算单 JS-0928</b></div><div class="nq" style="--c:3;margin-top:8px"><div><small>项数</small><b>3</b></div><div><small>吨数</small><b>12.400<u>吨</u></b></div><div><small>金额</small><b>186,000<u>元</u></b></div></div>')
    c2=card('<div class="mr"><b style="font-size:15px">对账</b></div><div class="nq" style="--c:2;margin-top:8px"><div><small>已匹配</small><b>4<u>车</u></b></div><div><small>未匹配</small><b class="dn">1<u>车</u></b></div></div>')
    t='<div class="pg"><div class="lt"><h1>A 数量串</h1></div>'+lab('N 项 · X 吨 · Y 元')+c1+lab('已匹配 · N 车')+c2+'</div>'
    return frame('','全站数串 · A 数量串＝数格（标签在上、等宽数字在下）',t,['两个以上的数，不用「·」串；同列数字上下对齐，单位降为小字'])
def fb():
    r=lambda a,b,c: '<div style="padding:9px 0;border-top:1px solid var(--line)"><div class="mr"><span style="font-size:15px;font-weight:600;color:var(--ink)">%s</span><i>%s<u>吨</u></i></div><div class="mr" style="margin-top:2px"><span class="sm">%s</span></div></div>'%(a,b,c)
    c1=card('<div style="padding-bottom:0"></div>'+r('山西某某建设','5.400','10-01')[:0]+''.join(r(*x).replace('border-top:1px solid var(--line)','border-top:%s'%('0' if i==0 else '1px solid var(--line)')) for i,x in enumerate([('山西某某建设','5.400','10-01'),('晋城某某商贸','9.800','09-30'),('晋城分公司','6.200','09-29')])))
    t='<div class="pg"><div class="lt"><h1>B 对象日期吨</h1></div>'+lab('对象 · 日期 · 吨')+c1+'</div>'
    return frame('','全站数串 · B 对象·日期·吨＝主数靠右、日期降为小字',t,['对象名在左，吨数右侧大号等宽，日期在名下小字；吨数列右对齐'])
def fc():
    c1=card('<div class="nq" style="--c:3"><div><small>毛利</small><b class="up">9,984<u>元</u></b></div><div><small>毛利率</small><b>3.2<u>%</u></b></div><div><small>每吨毛利</small><b class="up">160<u>元</u></b></div></div>')
    c2=card('<div class="nq" style="--c:4"><div><small>匹配</small><b>4</b></div><div><small>差异</small><b class="dn">1</b></div><div><small>吨数</small><b>38.4</b></div><div><small>金额</small><b>5,960</b></div></div>')
    t='<div class="pg"><div class="lt"><h1>C 汇总串</h1></div>'+lab('毛利 · 毛利率 · 每吨')+c1+lab('对账结果一行串四段')+c2+'</div>'
    return frame('','全站数串 · C 汇总串＝三～四格数格，同列对齐',t,['超过四个数分两行数格，每行不超过四格'])
def fd():
    hd=lambda t,a,b: '<div style="display:flex;align-items:baseline;padding:4px 4px 8px"><span style="font-size:20px;font-weight:700;color:var(--ink)">%s</span><span class="mr2"><small>%s</small><b style="font-size:17px">%s</b></span></div>'%(t,a,b)
    t='<div class="pg"><div class="lt"><h1>D 区块标题</h1></div>'+hd('货物明细','2 件','12.400 吨')+card('<div class="sm">条目区</div><div style="height:40px"></div>')+hd('计划明细','3 车','28.600 吨')+card('<div class="sm">条目区</div><div style="height:40px"></div>')+'</div>'
    return frame('','全站数串 · D 区块标题带数＝标题左，右侧小件数＋主吨数',t,['件／车数降小字，吨数 17px 700 等宽，不用「·」'])
write('19-全站数串标准排法',[fa(),fb(),fc(),fd()])
