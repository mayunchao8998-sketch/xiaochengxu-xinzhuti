# -*- coding: utf-8 -*-
# N19 库存页（可卖/库龄分档/库龄排序/缺货提示）、N20 周报坏单隔开、N21 周报期间标注。只新增本目录文件。
# 复用 _n10base.py（glib 玻璃底）与 gen_n16.py 的半屏 sheet。运行：python3 gen_n19_21.py
import os,re
D=os.path.dirname(os.path.abspath(__file__))
exec(open(D+'/_n10base.py',encoding='utf-8').read())
def _load(fn):
    s=open(D+'/'+fn,encoding='utf-8').read()
    s=re.sub(r"^exec\(open\(os\.path\.join.*\n","",s,flags=re.M)
    s=re.sub(r"^n16\(\)\s*$","",s,flags=re.M)
    exec(s,globals())
_load('gen_n16.py')
CSS=CSS+'''
.ttl2{font-size:28px;font-weight:700;letter-spacing:-.5px;padding:2px 20px 0}
.seg4{display:flex;margin:6px 14px 0;background:rgba(70,76,82,.10);border-radius:12px;padding:3px}
.seg4 div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#43464A}
.seg4 div.on{background:rgba(255,255,255,.92);font-weight:600;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.stps{display:flex;gap:6px;margin:8px 14px 0;flex-wrap:wrap}
.stp{font-size:10.5px;color:#5F6368;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.55);box-shadow:0 0 0 .5px rgba(120,108,92,.18)}
/* 玻璃小标签：染在玻璃里 */
.ch{display:inline-flex;align-items:center;height:20px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:500;white-space:nowrap;color:#43464A;
background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.35));border:1px solid rgba(255,255,255,.7);backdrop-filter:blur(12px);box-shadow:inset 0 1px 0 #fff}
.ch.rd{background:linear-gradient(180deg,rgba(176,84,76,.34),rgba(176,84,76,.12));color:#7A302A}
.ch.am{background:linear-gradient(180deg,rgba(176,136,58,.36),rgba(176,136,58,.12));color:#6A5320}
.ch.gy{background:linear-gradient(180deg,rgba(95,99,104,.22),rgba(95,99,104,.08));color:#43464A}
/* 数字大块 */
.bigv{font-size:30px;font-weight:700;letter-spacing:-.5px;font-variant-numeric:tabular-nums;margin:2px 0 4px}
.bigv small{font-size:13px;font-weight:500;color:#5F6368;margin-left:3px}
.ce .n small{font-size:11px;font-weight:400;color:#5F6368;margin-left:1px}
.cells.c4 .ce .n{font-size:15px}
/* 排序胶囊行 */
.srt{display:flex;align-items:center;gap:8px;margin:10px 14px 0;font-size:12px;color:#5F6368}
.srt span.o{padding:5px 13px;border-radius:999px;font-size:12.5px;color:#43464A;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.25));border:1px solid rgba(255,255,255,.65)}
.srt span.o.on{font-weight:600;background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.7));box-shadow:inset 0 1px 0 #fff,0 3px 9px rgba(60,66,72,.12)}
/* 库房头与规格行 */
.hh{display:flex;align-items:baseline;padding:2px 0 6px;border-bottom:.5px solid rgba(60,66,72,.12)}
.hh b{font-size:15px}.hh span{margin-left:auto;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}
.sr{padding:8px 0 6px;border-bottom:.5px solid rgba(60,66,72,.12)}.sr:last-child{border:0;padding-bottom:2px}
.sr .t{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:600}.sr .t .ch{margin-left:auto}
.sr .cells{margin:2px 0 0}.sr .ce{padding:4px 0}.sr .ce .n{font-size:15px;margin-top:1px}
.sr.rd,.sr.am{border:0;border-radius:14px;margin:3px -8px;padding:8px 8px 6px;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
.sr.rd{background:linear-gradient(180deg,rgba(176,84,76,.20),rgba(176,84,76,.07))}
.sr.am{background:linear-gradient(180deg,rgba(176,136,58,.22),rgba(176,136,58,.08))}
.sr.rd .ce,.sr.am .ce{border-color:rgba(60,66,72,.10)}
/* 缺货提示：整块染红琥珀玻璃 */
.gs{margin:8px 12px 0;padding:10px 14px 8px;border-radius:20px;position:relative;
background:linear-gradient(165deg,rgba(176,84,76,.22),rgba(255,255,255,.42) 62%);border:1px solid rgba(255,255,255,.75);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 #fff,0 10px 26px rgba(138,58,52,.12)}
.gs .gt{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600}
.gs .gt i{width:8px;height:8px;border-radius:50%;background:#A8483F;box-shadow:0 0 8px rgba(168,72,63,.55)}
.gs .gt .ch{margin-left:auto}
.gs .it{padding:6px 0 2px;border-top:.5px solid rgba(110,44,39,.16);margin-top:8px}
.gs .it .nm{font-size:13px;font-weight:600}
.gs .it .cells{margin:0}.gs .it .ce{padding:4px 0;border-color:rgba(110,44,39,.14)}.gs .it .ce .l{color:#7C4A45}.gs .it .ce .n{font-size:16px}
/* 周报页 */
.stl{margin:8px 14px 0;display:flex;align-items:center;gap:10px;height:40px;padding:0 14px;border-radius:20px;font-size:13px;font-weight:600;color:#5A4620;
background:linear-gradient(165deg,rgba(214,170,84,.34),rgba(255,255,255,.46) 62%);border:1px solid rgba(255,255,255,.78);backdrop-filter:blur(24px);
box-shadow:inset 0 1px 0 #fff,0 8px 20px rgba(122,101,64,.14)}
.stl i{width:8px;height:8px;border-radius:50%;background:#B0883A;box-shadow:0 0 8px rgba(176,136,58,.55);flex:none}
.stl em{margin-left:auto;font-style:normal;font-weight:400;color:#6A5320}
.kg{display:flex;flex-wrap:wrap;gap:8px;margin:8px 12px 0}
.kg .k{width:calc(50% - 4px);padding:8px 12px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.32));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(20px);box-shadow:inset 0 1px 0 #fff,0 6px 16px rgba(60,66,72,.09)}
.kg .k .l{font-size:11px;color:#5F6368}.kg .k .n{font-size:18px;font-weight:600;font-variant-numeric:tabular-nums;margin-top:2px}.kg .k .n small{font-size:11px;font-weight:400;color:#5F6368;margin-left:2px}
.con{margin:8px 12px 0;padding:10px 14px;border-radius:20px;font-size:14px;line-height:1.5;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.32));border:1px solid rgba(255,255,255,.72);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 22px rgba(60,66,72,.10)}
.con b{color:#8A3A34}
.bh2{display:flex;align-items:center;margin:14px 20px 0;font-size:12.5px;color:#5F6368}.bh2 .ch{margin-left:auto}
.g .lrow{display:flex;align-items:center;padding:6px 0;font-size:13.5px;border-bottom:.5px solid rgba(60,66,72,.12)}.g .lrow:last-child{border:0}
.g .lrow .dt{width:7px;height:7px;border-radius:50%;margin-right:8px;background:#B0883A}.g .lrow b{margin-left:auto;font-variant-numeric:tabular-nums}
.od{padding:8px 0 4px;border-bottom:.5px solid rgba(60,66,72,.12)}.od:last-child{border:0}
.od .t{display:flex;align-items:baseline;font-size:13px;font-weight:600}.od .t span{margin-left:8px;font-weight:400;color:#5F6368;font-size:12px}
.od .cells{margin:2px 0 0}.od .ce{padding:4px 0}.od .ce .n{font-size:15px;margin-top:1px}
.od.rd{border:0;border-radius:14px;margin:3px -8px;padding:8px 8px 4px;background:linear-gradient(180deg,rgba(176,84,76,.20),rgba(176,84,76,.07));box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
.k7{width:100px;margin-left:8px}.k4w{width:56px;text-align:right}
.sh .tr .k7{color:#43464A}
/* .lite：实底无模糊静态 */
.lite .ch,.lite .ch.rd,.lite .ch.am,.lite .ch.gy,.lite .gs,.lite .stl,.lite .kg .k,.lite .con,.lite .srt span.o,.lite .srt span.o.on,.lite .seg4 div.on{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important;color:#25272A}
.lite .sr.rd,.lite .sr.am,.lite .od.rd{background:#EFEFED!important;box-shadow:none}
.lite .gs .gt i,.lite .stl i,.lite .g .lrow .dt{background:#5F6368;box-shadow:none}
.lite .stl,.lite .stl em{color:#43464A}.lite .gs .it .ce .l{color:#5F6368}
.lite .seg4{background:#EEEEEC}.lite .stp{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
.lite .ce .n.neg,.lite .ce .n.pos,.lite .ce .n.am,.lite .con b{color:#25272A}
'''
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s%s'%(CSS,title,meta,body,SCRIPT)

def ch(t,k=''): return '<span class="ch %s">%s</span>'%(k,t)
def bigv(n,u='吨'): return '<div class=bigv>%s<small>%s</small></div>'%(n,u)
def u(n,un): return '%s<small>%s</small>'%(n,un)
def seg4(on,items=('本周','上周','本月','自选')): return '<div class=seg4>'+''.join('<div%s>%s</div>'%(' class=on' if i==on else '',t) for i,t in enumerate(items))+'</div>'
def stps(*a): return '<div class=stps>%s</div>'%''.join('<span class=stp>%s</span>'%x for x in a)
def srt(on=1): return '<div class=srt>排序<span class="o%s">默认</span><span class="o%s">库龄 ↓</span></div>'%('' if on else ' on',' on' if on else '')
def agek(d): return 'rd' if d>=90 else ('am' if d>=60 else '')
def sr(name,age,cs,tint=True,chip=None,ck=None):
    k=agek(age) if tint else ''
    return '<div class="sr %s"><div class=t>%s%s</div>%s</div>'%(k,name,ch(chip or '库龄 %d 天'%age,ck if ck is not None else k),cells(*cs,cls='c3'))
def hh(name,w): return '<div class=hh><b>%s</b><span>%s 吨</span></div>'%(name,w)

# ---------- N19 数据（造数；自洽：占用合计 31.500，可卖合计 94.900，库龄档合计 126.400）
# 规格：在库 / 占用 / 可卖 / 最老库龄 / 货值(万元)
SPEC=[('盘螺 8','15.400','0.000','15.400',96,'6.175'),
      ('螺纹 20','28.100','6.000','22.100',72,'10.847'),
      ('12×9','28.800','5.500','23.300',55,'11.232'),
      ('螺纹 25','54.100','20.000','34.100',28,'20.666')]
assert abs(sum(float(s[1]) for s in SPEC)-126.4)<1e-9 and abs(sum(float(s[2]) for s in SPEC)-31.5)<1e-9 and abs(sum(float(s[3]) for s in SPEC)-94.9)<1e-9
assert abs(sum(float(s[5]) for s in SPEC)-48.920)<1e-9
BK=[('30 天内','58.200','22.545'),('31～60 天','41.700','16.150'),('61～90 天','18.300','7.050'),('90 天以上','8.200','3.175')]
assert abs(sum(float(b[1]) for b in BK)-126.4)<1e-9 and abs(sum(float(b[2]) for b in BK)-48.920)<1e-9

def inv_head(money=False):
    if money:
        return g(bigv('126.400')+cells(C('货值',u('48.920','万元')),C('规格','4 个'),C('占用',u('31.500','吨')),cls='c3'),'在库合计')
    return g(bigv('126.400')+cells(C('占用',u('31.500','吨')),C('可卖',u('94.900','吨'),'pos'),C('规格','4 个'),cls='c3'),'在库合计')
def age_sum(money=False):
    c1=cells(*[C(b[0],u(b[1],'吨')) for b in BK],cls='c4')
    if money: c1+=cells(*[C('货值',u(b[2],'万元')) for b in BK],cls='c4')
    return g(c1,'库龄分档')
def f_sales(lite=False):
    rows=''.join(sr(s[0],s[4],[C('在库',u(s[1],'吨')),C('占用',u(s[2],'吨')),C('可卖',u(s[3],'吨'),'pos')]) for s in SPEC)
    return ph('库存',inv_head()+age_sum()+srt()+g(hh('一号库','126.400')+rows),back=False,lite=lite)
def f_boss():
    rows=''.join(sr(s[0],s[4],[C('在库',u(s[1],'吨')),C('最老库龄',u(str(s[4]),'天'),'neg' if s[4]>=90 else ('am' if s[4]>=60 else '')),C('货值',u(s[5],'万元'))]) for s in SPEC)
    return ph('库存',inv_head(True)+age_sum(True)+srt()+g(hh('一号库','126.400')+rows),back=False)
def f_buyer():
    short=[('螺纹 22','6.000','14.500','8.500'),('盘螺 10','4.200','9.000','4.800')]
    blk='<div class=gs><div class=gt><i></i>缺货提示'+ch('2 个规格','rd')+'</div>'+''.join(
        '<div class=it><div class=nm>%s</div>%s</div>'%(s[0],cells(C('在库',u(s[1],'吨')),C('占用',u(s[2],'吨')),C('缺口',u(s[3],'吨'),'neg'),cls='c3')) for s in short)+'</div>'
    rows=(sr('螺纹 22',40,[C('在库',u('6.000','吨')),C('占用',u('14.500','吨')),C('可卖',u('−8.500','吨'),'neg')],chip='缺货',ck='rd').replace('class="sr "','class="sr rd"')+
          sr('盘螺 10',33,[C('在库',u('4.200','吨')),C('占用',u('9.000','吨')),C('可卖',u('−4.800','吨'),'neg')],chip='缺货',ck='rd').replace('class="sr "','class="sr rd"')+
          sr('螺纹 25',28,[C('在库',u('54.100','吨')),C('占用',u('20.000','吨')),C('可卖',u('34.100','吨'),'pos')]))
    return ph('库存',g(bigv('136.600')+cells(C('缺货规格','2 个','neg'),C('规格','6 个'),C('缺口',u('13.300','吨'),'neg'),cls='c3'),'在库合计')+blk+srt(0)+g(hh('一号库','136.600')+rows),back=False)
def n19():
    body=row(fr('1　业务经理：库存页加「可卖」数格、库龄分档汇总、「库龄 ↓」排序；不用回看板',f_sales()),
             fr('2　公司领导：库龄分档带货值；按库龄排序后最老的规格在最前，行内直接是库龄、货值，不用点进批次',f_boss()),
             fr('3　物采：缺货提示整块染在玻璃里，列在库、占用、缺口；下方列表缺货规格排前并带「缺货」标',f_buyer()),
             fr('4　.lite：实底细线，无模糊、无光点、静态',f_sales(True)))
    shot('N19-库存页可卖与库龄','N19　库存页：可卖、库龄分档、库龄排序、物采缺货提示','库存页（标题「库存」，在库合计→额度→库房→规格行的现有结构不动）；新增只在合计下方的库龄分档、排序胶囊，以及规格行的「可卖」数格；数为造数',body,4,1)

# ---------- N20
def rep_top(on,strip=None,sub=None):
    h=('<div class=ttl2>经营报告</div>'+seg4(on)+stps('截至 10-16 09:40','封存 v3','取数完整','比较 09-01～09-30'))
    if strip: h+=strip
    h+='<div class=con>本月毛利 <b>12.468 万元</b>，比比较期少 3.842 万元，主因出库吨数减少</div>'
    h+='<div class=kg>'+''.join('<div class=k><div class=l>%s</div><div class=n>%s</div></div>'%(a,b) for a,b in [('出库',u('96.300','吨')),('毛利',u('12.468','万元')),('在库',u('126.400','吨')),('待核',u('0.000','吨'))])+'</div>'
    return h
STRIP='<div class=stl><i></i>有 3 张单没算进来<em>›</em></div>'
BAD=[('RK-0912-3','09-12','−4.200','负数未指回原单'),('CK-0918-1','09-18','−2.600','负数未指回原单'),('RK-0921-2','09-21','−0.800','负数未指回原单')]
def bad_sheet():
    h='<div class=th><span class=k1>单号</span><span class=k2>日期</span><span class=k4w>吨</span><span class=k7>问题</span></div>'
    for r in BAD: h+='<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k4w>%s</span><span class=k7>%s</span><span class=k6>›</span></div>'%r
    return sheet('没算进来的 3 张单',h)
def n20():
    a=ph('经营报告',rep_top(2,STRIP),back=False)
    b=ph('经营报告','<div class=bgp>'+rep_top(2,STRIP)+'</div>'+bad_sheet(),back=False)
    c=ph('经营报告',rep_top(2),back=False)
    d=ph('经营报告',rep_top(2,STRIP),back=False,lite=True)
    body=row(fr('1　页头：印记行下多一条琥珀玻璃提示「有 3 张单没算进来 ›」，周报其余照常',a),
             fr('2　运维点开：半屏列没算进来的单号、日期、吨、问题，一单一行，点行进该单详情',b),
             fr('3　没有坏单：页头与现在完全一样，不出提示条',c),
             fr('4　.lite：提示条实底细线，无模糊、无光点',d))
    shot('N20-周报坏单隔开','N20　周报：坏单单独隔开，周报照常出','提示条紧跟印记行，点开为现有 sheet 半屏（上滑 0.32 秒）；非运维只见提示条与数量，不带「›」；.lite 直接出现；数为造数',body,4,1)

# ---------- N21
def bh2(t,tag='上周'): return '<div class=bh2>%s%s</div>'%(t,ch(tag,'gy') if tag else '')
def blk_ld(): return bh2('出账稿')+g(cells(C('毛利',u('12.468','万元')),C('资金成本',u('1.236','万元')),C('收益',u('11.232','万元'),'pos'),cls='c3'),'')
def blk_rk(): return bh2('亏损风险规格')+g(
    '<div class=od><div class=t>盘螺 8</div>'+cells(C('在库',u('15.400','吨')),C('库龄档','90 天以上'),C('浮亏',u('−1,820.00','元'),'neg'),cls='c3')+'</div>'+
    '<div class=od><div class=t>螺纹 20</div>'+cells(C('在库',u('28.100','吨')),C('库龄档','61～90 天'),C('浮亏',u('−960.50','元'),'neg'),cls='c3')+'</div>','')
def blk_lossq(): return bh2('待我确认的亏损单')+g('<div class=lrow>待我确认<b>2 张 ›</b></div>','')
def blk_sl(): return bh2('滞销规格')+g(cells(C('规格','Φ14×9000'),C('连续没出货',u('41','天')),C('在库',u('36.400','吨')),cls='c3'),'')
def blk_stuck(): return bh2('卡在哪','3 项' if False else None)+g(
    '<div class=lrow><span class=dt></span>暂估没转实际价<b>35.784 吨 ›</b></div><div class=lrow><span class=dt></span>结算没核<b>4 批 ›</b></div><div class=lrow><span class=dt></span>已出库未开票<b>3 单 ›</b></div>','')
LOSS=[('CK-1014-3','FAKE_北辰','5.600','−120.00','−672.00',True),('CK-1012-1','FAKE_通达','20.100','−28.50','−572.85',False),('CK-1009-2','FAKE_华澳','12.300','−46.00','−565.80',False)]
assert abs(sum(float(x[4].replace('−','-')) for x in LOSS)+1810.65)<1e-9 and abs(sum(float(x[2]) for x in LOSS)-38.0)<1e-9
def blk_loss():
    r=''.join('<div class="od%s"><div class=t>%s<span>%s</span></div>%s</div>'%(' rd' if x[5] else '',x[0],x[1],cells(C('出库',u(x[2],'吨')),C('每吨',u(x[3],'元'),'neg'),C('合计',u(x[4],'元'),'neg'),cls='c3')) for x in LOSS)
    return bh2('所选期间逐单亏损清单','本月 10-01～10-16')+g(cells(C('亏损单','3 张'),C('合计',u('−1,810.65','元'),'neg'),C('涉及',u('38.000','吨')),cls='c3')+r,'')
def pg(on,inner,lite=False): return ph('经营报告','<div class=ttl2>经营报告</div>'+seg4(on)+inner,back=False,lite=lite)
def concon(): return '<div class=con>本周毛利 <b>3.106 万元</b>，比上周少 1.220 万元</div>'
def n21():
    a=pg(0,stps('截至 10-16 09:40','封存 v3','取数完整')+concon()+blk_ld()+blk_rk())
    b=pg(2,stps('截至 10-16 09:40','封存 v3','取数完整','比较 09-01～09-30')+blk_lossq()+blk_rk()+blk_sl())
    c=pg(2,blk_stuck()+blk_loss())
    d=pg(2,blk_stuck()+blk_ld()+blk_sl())
    e=pg(2,blk_stuck()+blk_loss(),lite=True)
    body=row(fr('1　选「本周」（领导）：仍是上周封存数的块——出账稿、亏损风险规格——块头右侧加「上周」标；上方本周结论照常（中间块略）',a),
             fr('2　选「本月」：待我确认的亏损单、亏损风险规格、滞销规格同样带「上周」（中间块略）',b),
             fr('3　新增「所选期间逐单亏损清单」（仅公司领导）：本月 10-01～10-16 的亏损单，按亏损合计大小排，数格列出库、每吨、合计',c))
    body+=row(fr('4　非领导（运维等）选「本月」：卡在哪之后没有逐单亏损块，其余同现在',d),
              fr('5　.lite：实底细线，无模糊',e))
    shot('N21-周报期间标注','N21　周报：期间标注「上周」，新增所选期间逐单亏损清单','期间条不动（本周、上周、本月、自选）；封存块块头加玻璃小标「上周」；逐单亏损块只给公司领导；.lite 直接出现；数为造数',body,3,2)

n19(); n20(); n21()
