# -*- coding: utf-8 -*-
# N22 周报 AI 说明三段式、N23 库存页 AI 说明三段式（Q13）。只新增本目录文件，不改旧文件。运行：python3 gen_n22_23.py
import os,re
D=os.path.dirname(os.path.abspath(__file__))
exec(open(D+'/_n10base.py',encoding='utf-8').read())
def _strip(fn,pats):
    s=open(D+'/'+fn,encoding='utf-8').read()
    s=re.sub(r"^exec\(open\(.*_n10base.*\n","",s,flags=re.M)
    s=re.sub(r"^exec\(open\(os\.path\.join.*\n","",s,flags=re.M)
    for p in pats: s=re.sub(p,"",s,flags=re.M)
    exec(s,globals())
_strip('gen_v3b.py',[r"^n17\(\)\s*$",r"^from glib import rw\s*$"])   # 带出 gen_n13_15、gen_n16 与 rcd 卡片材质
from glib import rw
_strip('gen_n19_21.py',[r"^n19\(\); n20\(\); n21\(\)\s*$",r"^_load\('gen_n16.py'\)\s*$"])  # 带出 ch/u/seg4/stps/sr/hh 等
# 本页新增：三段式卡的选项胶囊（液态玻璃，色染在玻璃里）
CSS=CSS+'''
.q3{padding-bottom:12px}
.q3 .cc{font-size:17px;margin-top:6px}
.q3 .cells{margin:8px 0 0}.q3 .ce{padding:4px 0}.q3 .ce .n{font-size:17px;margin-top:1px}.q3 .ce .l{font-size:10.5px}
.q3 .src{display:block;margin-top:6px;padding:0;height:auto;background:none!important;border:0;box-shadow:none!important;backdrop-filter:none;border-radius:0;font-size:10.5px;color:#5F6368}
.opts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.opt{display:inline-flex;align-items:center;height:32px;padding:0 14px;border-radius:16px;font-size:13px;font-weight:600;white-space:nowrap;color:rgb(var(--td));
background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(var(--tc),.24));border:1px solid rgba(255,255,255,.82);backdrop-filter:blur(14px) saturate(1.6);
box-shadow:inset 0 1px 0 #fff,inset 0 -7px 10px -7px rgba(var(--tc),.30),0 4px 12px rgba(var(--td),.16)}
.opt::after{content:'›';margin-left:6px;font-weight:500;opacity:.7}
.lite .opt{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.30)!important;color:#25272A}
.lite .q3 .ce .n.neg{color:#25272A}
.shsp{height:6px}
.lk .rw2{display:flex;align-items:center;font-size:12.5px;padding:7px 0;border-bottom:.5px solid rgba(60,66,72,.12)}
.lk .rw2 b{width:70px}.lk .rw2 span{flex:1;color:#43464A}.lk .rw2 em{font-style:normal;font-variant-numeric:tabular-nums;width:72px;text-align:right}
.lk .rw2 .no{color:#8A3A34}
'''
TN['待补']=('120,126,134','78,84,92'); TN['额度']=('168,128,66','122,92,42'); TN['超卖']=('176,108,84','138,70,52'); TN['核对']=('88,118,160','62,86,128')
def q3(tag,problem,cs,src,opts,lite=False):
    cl='<div class=cells c3>' 
    return ('<div class="rcd q3" style="--tc:%s;--td:%s"><div class=tg><i>!</i>%s%s</div><div class=cc>%s</div>%s<span class=src>出处 › %s</span><div class=opts>%s</div></div>'
        %(TN[tag][0],TN[tag][1],tag,AIT,problem,cells(*cs,cls='c%d'%len(cs)) if cs else '',src,''.join('<span class=opt>%s</span>'%o for o in opts)))
def rep(inner,lite=False,sel=0,tail='',ok=True):
    return ph('经营报告','<div class=ttl2>经营报告</div>'+seg4(sel)+stps('截至 10-16 09:40','封存 v3','取数完整' if ok else '取数不完整','比较 上周')+'<div class=ah>AI 建议%s</div>'%AIT+inner+tail,lite=lite)
PK1='<div class="pk" style="--tc:160,98,112;--td:128,66,82"><b>价差</b>三级螺纹 25 报价比成本低 60.00 元/吨</div>'
PK2='<div class="pk p2" style="--tc:100,128,108;--td:64,88,72"><b>滞销</b>Φ20 已 23 天没出过一吨</div>'
CON3='<div class=con2>本周毛利比上周低 <span class=dn>1.220 万元</span>，主要是 12×9 压价出货</div>'
Q_JUDGE=lambda: q3('研判','12×9 这周被压价，少赚 0.866 万元',[C('每吨比均价低',u('85.00','元/吨'),'neg'),C('出库',u('101.882','吨')),C('占降幅','71%')],'周报结论、出库单',['看 12×9 的出库','问 AI 为什么降'])
Q_LOSS=lambda: q3('亏损','FAKE_北辰 的 CK-1014-3 亏 672.00 元',[C('出库',u('5.600','吨')),C('每吨',u('−120.00','元'),'neg'),C('合计',u('−672.00','元'),'neg')],'出库单、先进先出成本',['去待确认','问 AI 为什么亏'])
Q_SLOW=lambda: q3('滞销','Φ20 已 23 天没出过一吨',[C('在库',u('18.600','吨')),C('占库存资金',u('7.440','万元')),C('每天占用',u('16.10','元'))],'出库单、在库成本',['看卖还是压','看这个规格的出库'])
Q_MISS=lambda: q3('待补','缺 3 张入库单的实际价，暂不判断',[C('缺价入库单','3 张'),C('涉及',u('35.784','吨'))],'入库单、价格库',['去补实际价'])
def n22():
    f1=rep(Q_JUDGE()+PK1+PK2+CON3)
    f2=rep(Q_LOSS()+PK1+PK2)
    f3=rep(Q_SLOW()+PK1+CON3)
    f4=rep(Q_MISS()+'<div class=con2>取数不完整，暂不比较</div>',ok=False)
    f5=rep(Q_LOSS()+PK1+PK2,lite=True)
    body=row(fr('1　研判卡：说最该办的一件（12×9 被压价少赚多少），不重复下面的本期结论；依据三格＋出处一行，下一步两颗胶囊',f1),
             fr('2　亏损单卡：只列「去待确认」「问 AI 为什么亏」，不标推荐，拍板留给领导',f2),
             fr('3　滞销卡：问题说了 23 天，数格去掉重复说同一事实的「超门槛」，只留在库、占用资金、每天占用',f3))
    body+=row(fr('4　数据不全：问题写「缺 X，暂不判断」，只有一颗「去补实际价」',f4),
              fr('5　.lite：实底细线，无模糊、无光扫、静态',f5))
    shot('N22-周报AI说明三段式','N22　周报 AI 建议：问题 → 依据 → 下一步（三段式）','经营报告页「AI 建议」卡栈与盈亏注意点；三段：问题一句、依据数格（≤3 格）＋出处一行、下一步 1～3 颗胶囊；胶囊只跳现有页面或带好问题去问 AI；数为造数，客户名为 FAKE_',body,3,2)
# ---------- N23
def inv23(card,lite=False,over=False,sheet_html=''):
    head=g(bigv('126.400')+cells(C('规格','4 个'),C('正库存',u('129.600' if over else '126.400','吨')),C('超卖',u('3.200','吨'),'neg') if over else C('占用',u('31.500','吨')),cls='c3'),'在库合计')
    rows=(sr('螺纹 20',72,[C('入库',u('15.400','吨')),C('出库',u('18.600','吨')),C('结存',u('−3.200','吨'),'neg')],chip='超卖',ck='rd').replace('class="sr "','class="sr rd"') if over else sr('螺纹 20',72,[C('在库',u('28.100','吨')),C('占用',u('6.000','吨')),C('可卖',u('22.100','吨'),'pos')]))
    rows+=sr('螺纹 25',28,[C('在库',u('54.100','吨')),C('占用',u('20.000','吨')),C('可卖',u('34.100','吨'),'pos')])
    inner=head+card+g(hh('一号库','126.400')+rows)
    if sheet_html: inner='<div class=bgp>'+inner+'</div>'+sheet_html
    return ph('库存',inner,back=False,lite=lite)
Q_QUOTA=lambda: q3('额度','预付额度只剩 12.600 万元，快到红线',[C('额度',u('100.000','万元')),C('已使用',u('87.400','万元'),'neg'),C('存货占用',u('64.200','万元'))],'预付台账、在库成本',['看压得最久的规格','看待审采购'])
Q_OVER=lambda: q3('超卖','螺纹 20 出库比入库多 3.200 吨',[C('入库',u('15.400','吨')),C('出库',u('18.600','吨')),C('超卖',u('3.200','吨'),'neg')],'入库单、出库单',['看这个规格的出入库'])
Q_LOOK=lambda: q3('核对','清单 12 行里有 3 行没认出规格',[C('认出','9 行'),C('对上结存','8 行'),C('没认出','3 行','neg')],'清单文件、库存结存',['按这个格式再查'])
def look_sheet(lite=False):
    h=('<div class=lk>'+Q_LOOK().replace('rcd q3','rcd q3" style="margin:0 0 8px;--x:0',1) if False else '')
    card=Q_LOOK()
    rows=''.join('<div class=rw2><b>%s</b><span>%s</span><em class="%s">%s</em></div>'%r for r in [('螺纹 20','清单 18.600 吨','','结存 18.600'),('螺纹 25','清单 40.000 吨','','结存 54.100'),('盘螺 8','清单 15.400 吨','','结存 15.400'),('（空）','第 4 行　无规格','no','没认出')])
    return sheet('对清单批量查','<div class=lk>'+card+'<div style="height:6px"></div>'+rows+'</div>',h=560)
def n23():
    f1=inv23(Q_QUOTA())
    f2=inv23(Q_OVER(),over=True)
    f3=inv23('',sheet_html=look_sheet())
    f4=inv23(Q_QUOTA(),lite=True)
    body=row(fr('1　额度接近红线：问题带数，额度、已使用、存货占用三格，两颗选项，不标推荐',f1),
             fr('2　超卖：问题「螺纹 20 出库比入库多 3.200 吨」，入库、出库、超卖三格，只有「看这个规格的出入库」',f2),
             fr('3　对清单批量查识别：半屏顶部先说哪几行没认出，选项「按这个格式再查」，下面是现有逐条比对',f3),
             fr('4　.lite：实底细线，无模糊、静态',f4))
    shot('N23-库存页AI说明三段式','N23　库存页 AI 说明：问题 → 依据 → 下一步（三段式）','库存页在库合计下的额度三态、超卖、对清单查识别；三段同 N22；胶囊只跳现有页面（库存规格行、待审采购）或带好问题去问 AI；数为造数',body,4,1)
n22(); n23()
