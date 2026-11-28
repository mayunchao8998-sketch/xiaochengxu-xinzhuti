# -*- coding: utf-8 -*-
# 问093 用价对账 预览生成器：只出图，不碰小程序代码。数据全部为演示数。
import io, os, subprocess, json, re, sys
from PIL import Image, ImageChops
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
RATE=0.45   # 资金成本 元/吨/天

def fm(x,n=2):  # 千分位
    return ('{:,.%df}'%n).format(x)
def wan(x): return '%.3f'%(x/10000.0)

# ---------------- 数据 ----------------
def R(spec,tons,avg,age,est=False,**kw):
    d=dict(spec=spec,tons=tons,avg=avg,age=age,est=est,unp=0.0,over=False,allunp=False,bzpend=False)
    d.update(kw); return d
base=[R('Φ12×12米',2.344,3122.37,12),R('Φ14×12米',38.936,3118.52,21,True),R('Φ16×12米',52.512,3115.08,33),
      R('Φ18×12米',41.208,3131.66,27,True),R('Φ20×12米',36.744,3127.90,41),R('Φ22×12米',28.320,3140.15,18),
      R('Φ25×12米',0,3150.22,25),R('盘螺Φ8',29.650,3265.40,9)]
# 解 Φ25 吨数，使 8 行在库货值合计 = 89.964 万元（存货占用参照数）
rest=sum(r['tons']*r['avg'] for r in base if r['spec']!='Φ25×12米')
for t in range(1,2000000):
    tt=t/1000.0
    if abs((rest+tt*3150.22)/1e4-89.964)<0.00049: base[6]['tons']=tt; break
assert base[6]['tons']>0
def clone(rows): return [dict(r) for r in rows]
def fill(r):
    r['pw']=max(0.0,r['tons']-r['unp']) if not r['over'] else 0.0
    if r['allunp']: r['pw']=0.0
    r['val']=r['pw']*r['avg']
    r['cost']=r['pw']*RATE*r['age']
    r['bz']=r['avg']+RATE*r['age']
    r['diff']=RATE*r['age']
    return r
def totals(rows):
    rows=[fill(r) for r in rows]
    v=sum(r['val'] for r in rows); c=sum(r['cost'] for r in rows)
    u=sum((r['tons'] if r['allunp'] else r['unp']) for r in rows if not r['over'])
    return rows,v,c,u

F1=clone(base)
F3=clone(base[:5]); F3.append(R('盘螺Φ10',-0.180,0,0,over=True))
F4=clone(base[:6]); F4[1]['unp']=0.600
F5=clone(base[:5]); F5.append(R('Φ25×12米',1.250,0,0,allunp=True))
F6=clone(base[:6]); F6[2]['bzpend']=True; F6[4]['bzpend']=True
F7=clone(base[:6])
GAPS=[('2026-10-12','Φ16×12米'),('2026-10-12','盘螺Φ8'),('2026-10-19','Φ20×12米')]
PRICE_N=37; PRICE_LAST='2026-10-22'

# ---------------- 样式 ----------------
CSS='''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#D6D3CD;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:#2A251C;-webkit-font-smoothing:antialiased;padding:20px 24px}
.hdr{font-size:15px;font-weight:700;margin-bottom:4px}
.sub{font-size:12px;color:#6B665E;margin-bottom:14px}
.pair{display:flex;gap:28px;align-items:flex-start}
.col .cap{font-size:12px;font-weight:600;color:#4A463F;margin-bottom:6px}
.ph{width:375px;position:relative;overflow:hidden;border-radius:28px;padding:16px 16px 20px;background:
 radial-gradient(78% 46% at 14% 18%, rgba(150,170,202,.30) 0%, rgba(150,170,202,0) 58%),
 radial-gradient(72% 46% at 90% 40%, rgba(212,162,120,.26) 0%, rgba(212,162,120,0) 58%),
 radial-gradient(64% 42% at 46% 88%, rgba(90,130,170,.18) 0%, rgba(90,130,170,0) 55%),
 linear-gradient(120deg, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 44%),
 linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%);
 --numink:#2A251C;--gray:#766F65;--gray2:#8C867C;--line:#EBE6DD;--red:#B24A38;--warnfg:#96601F;--kink:#1F5A5C;
 --kgf:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);
 --kgd:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);}
.card{position:relative;padding:20px;border-radius:22px;
 background:linear-gradient(180deg,rgba(255,255,255,.72) 0%,rgba(255,255,255,.54) 55%,rgba(255,255,255,.46) 100%);
 backdrop-filter:blur(30px) saturate(1.5);-webkit-backdrop-filter:blur(30px) saturate(1.5);
 box-shadow:inset 0 1px 0 rgba(255,255,255,1),inset 0 0 0 1px rgba(255,255,255,.78),inset 0 -10px 20px -12px rgba(255,255,255,.6),0 0 0 .5px rgba(120,108,92,.16),0 1px 2px rgba(60,50,40,.04),0 10px 30px -6px rgba(60,50,40,.10)}
.fhead{font-size:15px;font-weight:600;color:var(--numink)}
.fring{display:flex;align-items:center;margin:12px 0 4px}
.ringw{position:relative;width:72px;height:72px;flex-shrink:0;margin-right:20px}
.ringc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.rpn{font-size:15px;font-weight:600;line-height:1}.rpk{font-size:11px;color:var(--gray);margin-top:2px;line-height:1}
.rds{flex:1}
.rd{display:flex;align-items:baseline;padding:6px 0;border-bottom:.5px solid var(--line);font-size:12px;color:var(--gray)}
.rd:last-child{border:0}.rd span{flex:1}.rd b{font-size:15px;font-weight:600;color:var(--numink);font-variant-numeric:tabular-nums}.rd i{font-style:normal;font-size:11px;color:var(--gray);margin-left:4px}
.fwarn{margin-top:10px;font-size:12px;color:var(--warnfg)}
.fwarn b{font-weight:600}.fwarn em{font-style:normal;float:right;color:var(--kink)}
/* ---- 改前（现状复刻）---- */
.covtoggle{margin-top:8px;font-size:11px;color:var(--gray);text-align:center;padding:8px 0;border-top:.5px dashed var(--line)}
.diag{margin-top:8px;padding-top:8px;border-top:.5px dashed var(--line)}
.diagt,.diagt2{font-size:11px;color:var(--gray);font-weight:600;margin:4px 0}
.diagt2{margin-top:8px}.diagt2.amber{color:var(--warnfg)}
.diagr{display:flex;align-items:baseline;font-size:11px;color:#3D3A35;line-height:1.6}
.diagd{width:100px;flex-shrink:0;color:var(--gray)}.diags{flex:1;min-width:0}
.diagp{font-size:11px;color:var(--gray);line-height:1.6;margin-bottom:4px}
.diagpd{color:var(--numink);font-weight:600;margin-right:8px}.diagps{word-break:break-all}
/* ---- 改后 ---- */
.tg{height:44px;margin-top:6px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:var(--kink);border-top:.5px solid rgba(120,108,92,.18)}
.gl{background:var(--kgf);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);
 box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 -1px 0 rgba(31,90,92,.12),inset 0 0 0 1px rgba(255,255,255,.6),0 6px 14px rgba(48,120,124,.14);position:relative}
.gl::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%)}
.ga{display:grid;grid-template-columns:repeat(4,1fr);border-radius:14px;margin-top:4px}
.ga>div{position:relative;padding:8px 4px 8px 10px;min-width:0}
.ga>div+div::after{content:"";position:absolute;left:0;top:8px;bottom:8px;width:1px;background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.95),rgba(255,255,255,0));box-shadow:-1px 0 0 rgba(31,90,92,.10)}
.lb{font-size:11px;line-height:14px;color:var(--gray);white-space:nowrap}.un{font-size:10px;line-height:13px;color:var(--gray2);white-space:nowrap}
.nm{font-size:15px;line-height:22px;font-weight:600;color:var(--numink);font-variant-numeric:tabular-nums;white-space:nowrap;margin-top:2px;position:relative}
.nm.red{color:var(--red)}.nm.mut{color:var(--gray2);font-weight:500}
.bd{position:absolute;right:0;top:-1px;font-size:9px;line-height:12px;padding:0 4px;border-radius:6px;color:var(--warnfg);font-weight:600;background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(150,96,31,.35);white-space:nowrap}
.gb{margin-top:10px}
.cols{display:grid;grid-template-columns:54px 66px 66px 56px 61px;align-items:end}
.cols>div{text-align:right;padding:0 3px}
.cols .dcol{border-radius:10px;padding-top:4px;padding-bottom:2px}
.sec{border-top:.5px solid rgba(120,108,92,.16);margin-top:4px;padding-top:6px}
.sech{display:flex;align-items:baseline;justify-content:space-between;height:20px}
.sech b{font-size:13px;font-weight:600}.sech span{font-size:11px;color:var(--gray)}
.sech .amb{color:var(--warnfg);font-weight:600}.sech .rt{display:flex;gap:10px}
.rowv{display:grid;grid-template-columns:54px 66px 66px 56px 61px;align-items:center;height:34px;padding-top:6px}
.rowv>div{text-align:right;padding:0 3px;position:relative;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.rowv .dcell{height:26px;line-height:26px;border-radius:9px}
.rowv .red{color:var(--red)}.rowv .mut{color:var(--gray2);font-weight:500}.rowv .chk{color:var(--warnfg);font-size:11px}
.rowv .bd{top:-9px;right:3px}
.ga .bd{top:-15px;right:6px}
.ga .r2{border-top:1px solid rgba(255,255,255,.75);margin-top:0}.ga .r2.f::after,.ga .r2.e::after{display:none}
.lite .ga .r2{border-top-color:rgba(24,88,92,.22)}
.gc{margin-top:10px;border-top:.5px solid rgba(120,108,92,.16);padding-top:6px}
.c2{display:grid;grid-template-columns:1fr 1fr}
.c2 .r{height:28px;line-height:28px;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums}
.c2 .h{height:auto;line-height:14px;font-size:11px;font-weight:400;color:var(--gray);margin-bottom:2px}
.pj{display:flex;align-items:center;min-height:56px;margin-top:6px;border-top:.5px solid rgba(120,108,92,.16);padding-top:4px}
.pj .t{flex:1;font-size:13px;font-weight:600;color:var(--kink)}
.pj .c{width:104px;padding-left:10px;position:relative}
.pj .c+.c::before{content:"";position:absolute;left:0;top:4px;bottom:4px;width:1px;background:rgba(31,90,92,.14)}
.pj .c .nm{font-size:13px}
.emp .nm{color:var(--gray2);font-weight:500}
/* ---- lite 降级：无模糊，半透明浅底 + 1px 线 ---- */
.lite .card{background:rgba(255,253,250,.90);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 0 0 1px rgba(120,108,92,.22)}
.lite .gl{background:rgba(234,242,242,.86);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:inset 0 0 0 1px rgba(24,88,92,.28)}
.lite .gl::before{display:none}.lite .ga>div+div::after{background:rgba(24,88,92,.22);box-shadow:none}
.lite .bd{background:rgba(250,236,204,.9);box-shadow:inset 0 0 0 1px rgba(150,96,31,.35)}
.ov{display:grid;grid-template-columns:repeat(3,auto);gap:22px 20px;align-items:start}
.ov .it .cap{font-size:12px;font-weight:600;margin-bottom:5px;color:#4A463F}
'''

# ---------------- 组件 ----------------
def ring(pct=88):
    c=2*3.14159265*30; d=c*pct/100.0
    return ('<div class=ringw><svg width=72 height=72 viewBox="0 0 72 72"><circle cx=36 cy=36 r=30 fill=none stroke="rgba(118,112,104,.16)" stroke-width=6 />'
            '<circle cx=36 cy=36 r=30 fill=none stroke="#B8704E" stroke-width=6 stroke-linecap=round stroke-dasharray="%.1f %.1f" transform="rotate(-90 36 36)"/></svg>'
            '<div class=ringc><div class=rpn>%d%%</div><div class=rpk>已用</div></div></div>')%(d,c,pct)
def fundtop(stock,warn=0):
    h=('<div class=fhead>资金</div><div class=fring>%s<div class=rds>'
       '<div class=rd><span>已预付</span><b>795.000</b><i>万元</i></div>'
       '<div class=rd><span>已用</span><b>697.244</b><i>万元</i></div>'
       '<div class=rd><span>存货占用</span><b>%s</b><i>万元</i></div></div></div>')%(ring(),stock)
    if warn: h+='<div class=fwarn><b>缺价 %d 行</b><em>去补价 ›</em></div>'%warn
    return h

def old_line(r):
    t=r['tons']
    if r['over']: return '超卖 %.3f 吨'%(-t)
    if r['allunp']: return '未计价 %.3f 吨，货值待核'%t
    pw=r['pw']; a=fm(round(r['avg']),0)
    if r['unp']>0.0005: return '%.3f 有价吨 × %s ＝ %s 万元；未计价 %.3f 吨，货值待核'%(pw,a,wan(r['val']),r['unp'])
    return '%.3f 吨 × %s ＝ %s 万元'%(t,a,wan(r['val']))
PRICECOV=[('2026-10-22',7),('2026-10-21',7),('2026-10-20',7),('2026-10-19',7),('2026-10-18',7),('2026-10-17',7),('2026-10-16',7)]
def pcov():
    s=''
    for i,(d,n) in enumerate(PRICECOV):
        v=3019+i*3
        sp='，'.join(['Φ12=%d'%v,'Φ14=%d'%(v-4),'Φ16=%d'%(v-7),'Φ18=%d'%(v+9),'Φ20=%d'%(v+5),'Φ25=%d'%(v+18),'盘Φ8=%d'%(v+143)])
        s+='<div class=diagp><span class=diagpd>%s（%d 条）</span><span class=diagps>%s</span></div>'%(d,n,sp)
    return s
def old_panel(rows,open_,gaps=None,empty=False,estn=0,lite=False):
    rows,v,c,u=totals(rows) if rows else ([],0,0,0)
    top=fundtop(wan(v),len(gaps) if gaps else 0)
    lab=('收起用价对账 ▲' if open_ else (('用价对账 · %d 行按指导价预估 ▼'%estn) if estn else '用价对账 · 看每笔按多少钱算 ▼'))
    h='<div class=card>'+top+'<div class=covtoggle>%s</div>'%lab
    if open_:
        h+='<div class=diag>'
        for r in rows: h+='<div class=diagp><span class=diagpd>%s</span><span class=diagps>%s</span></div>'%(r['spec'],old_line(r))
        h+=pcov()
        h+='<div class=diagt2>直发 120.500 万元<span>；其中 30.000 万元尚未回款</span></div>'
        if estn: h+='<div class="diagt2 amber">含 %d 行为指导价暂估</div>'%estn
        h+='</div>'
    if gaps:
        h+='<div class=diag><div class=diagt>待定价明细（%d 项）</div>'%len(gaps)
        for d,s in gaps: h+='<div class=diagr><span class=diagd>%s</span><span class=diags>%s</span></div>'%(d,s)
        h+='</div>'
    h+='</div>'
    return h
def cell(lb,un,val,cls='',bd='',extra=''):
    return '<div%s><div class=lb>%s</div><div class=un>%s</div><div class="nm %s">%s%s</div></div>'%(extra,lb,un,cls,val,bd)
def new_panel(rows,open_=True,gaps=None,empty=False,warn_bz=False,lite=False,estn=0):
    rows,v,c,u=totals(rows) if rows else ([],0,0,0)
    top=fundtop(wan(v) if rows else '0.000',len(gaps) if gaps else 0)
    h='<div class=card>'+top+'<div class=tg>用价对账 %s</div>'%('▲' if open_ else '▼')
    if not open_: return h+'</div>'
    anybz=any(r['bzpend'] for r in rows)
    if rows:
        A=[('在库货值','万元',wan(v),'',''),('资金成本','万元',wan(c),'',''),
           ('保本货值','万元',wan(v+c),'','<span class=bd>待核</span>' if anybz else ''),('未计价','吨','%.3f'%u,'' if u>0.0005 else 'mut','')]
    else:
        A=[('在库货值','万元','—','mut',''),('资金成本','万元','—','mut',''),('保本货值','万元','—','mut',''),('未计价','吨','—','mut','')]
    B=[('直发','万元','120.500','',''),('其中未回款','万元','30.000','','')]
    if estn: B.append(('暂估','行','%d'%estn,'',''))
    h+='<div class="ga gl">'+''.join(cell(a,b,val,cls,bd) for a,b,val,cls,bd in A)+''.join(cell(a,b,val,cls,bd,extra=(' class="r2 f"' if i==0 else ' class=r2')) for i,(a,b,val,cls,bd) in enumerate(B))+'<div class="r2 e"></div>'*(4-len(B))+'</div>'
    if rows:
        h+='<div class=gb><div class=cols>'
        for i,(a,b) in enumerate([('在库','吨'),('账本均价','元/吨'),('保本价','元/吨'),('差额','元/吨'),('货值','万元')]):
            h+='<div%s><div class=lb>%s</div><div class=un>%s</div></div>'%(' class="dcol gl"' if i==3 else '',a,b)
        h+='</div>'
        for r in rows:
            right='<span>库龄 %d 天</span>'%r['age'] if not r['over'] else '<span>库龄 —</span>'
            if r['unp']>0.0005: right='<div class=rt><span class=amb>未计价 %.3f 吨</span>%s</div>'%(r['unp'],right)
            h+='<div class=sec><div class=sech><b>%s</b>%s</div><div class=rowv>'%(r['spec'],right)
            if r['over']:
                h+='<div class=red>-%.3f</div>'%(-r['tons'])+''.join('<div class=mut>—</div>' for _ in range(2))+'<div><span class="dcell gl" style="display:block;color:#8C867C;font-weight:500">—</span></div><div class=mut>—</div>'
            elif r['allunp']:
                h+='<div>%.3f</div>'%r['tons']+''.join('<div class=chk>待核</div>' for _ in range(2))+'<div><span class="dcell gl chk" style="display:block;font-weight:600">待核</span></div><div class=chk>待核</div>'
            else:
                bd1='<span class=bd>暂估</span>' if r['est'] else ''
                bd2='<span class=bd>待核</span>' if r['bzpend'] else ''
                h+='<div>%.3f</div><div>%s%s</div><div>%s%s</div><div><span class="dcell gl" style="display:block">%s</span></div><div>%s</div>'%(
                    r['tons'],bd1,fm(r['avg']),bd2,fm(r['bz']),fm(r['diff']),wan(r['val']))
            h+='</div></div>'
        h+='</div>'
    if gaps:
        h+='<div class=gc><div class=c2><div class="r h">发货日</div><div class="r h">规格</div>'
        for d,s in gaps: h+='<div class=r>%s</div><div class=r>%s</div>'%(d,s)
        h+='</div></div>'
    h+='<div class=pj><div class=t>价目 ›</div>'+cell('期数','期','%d'%PRICE_N,'',extra=' class=c')+cell('最近一期','日期',PRICE_LAST,'',extra=' class=c')+'</div>'
    return h+'</div>'

CHK_JS='''<script>
window.addEventListener('load',function(){var o={ovf:0,misalign:0,glass:0,forbid:0};
var ph=document.querySelectorAll('.col.after .ph, .it .ph');
ph.forEach(function(p){
 p.querySelectorAll('.nm,.rowv>div,.cols>div,.c2 .r').forEach(function(e){if(e.scrollWidth>e.clientWidth+1)o.ovf++;});
 var hdr=p.querySelectorAll('.cols>div');
 if(hdr.length){var hr=[].map.call(hdr,function(e){return Math.round(e.getBoundingClientRect().right)});
  p.querySelectorAll('.rowv').forEach(function(r){[].forEach.call(r.children,function(e,i){if(Math.abs(Math.round(e.getBoundingClientRect().right)-hr[i])>1)o.misalign++;});});}
 var g=p.querySelector('.gl');if(g&&!p.classList.contains('lite')){var bf=getComputedStyle(g).backdropFilter||getComputedStyle(g).webkitBackdropFilter;if(bf&&bf!=='none')o.glass++;}
 if(/[×＝·]/.test(p.innerText.replace(/Φ\\d+×\\d+米/g,'')))o.forbid++;
});
document.body.setAttribute('data-chk',JSON.stringify(o));});</script>'''

def phone(inner,lite=False): return '<div class="ph%s">%s</div>'%(' lite' if lite else '',inner)
def page(title,meta,body,w):
    return '<!doctype html><meta charset=utf-8><style>%s</style><body><div class=hdr>%s</div><div class=sub>%s</div>%s%s</body>'%(CSS,title,meta,body,CHK_JS)
def shot(html,name,w):
    p=os.path.join(OUT,name+'.html')
    io.open(p,'w',encoding='utf-8').write(html)
    png=os.path.join(OUT,name+'.png')
    import tempfile
    for k in range(4):
        ud=tempfile.mkdtemp(prefix='w093_')
        r0=subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--user-data-dir='+ud,'--force-device-scale-factor=2','--window-size=%d,%d'%(w,3600),'--screenshot='+png,'file://'+p],capture_output=True,timeout=100)
        if r0.returncode==0: break
    im=Image.open(png).convert('RGB')
    bg=Image.new('RGB',im.size,(0xD6,0xD3,0xCD))
    box=ImageChops.difference(im,bg).getbbox()
    bottom=min(im.size[1],box[3]+48)
    im.crop((0,0,im.size[0],bottom)).save(png)
    r=subprocess.run([CH,'--headless=new','--disable-gpu','--no-first-run','--user-data-dir='+tempfile.mkdtemp(prefix='w093_'),'--dump-dom','--window-size=%d,3600'%w,'file://'+p],capture_output=True,timeout=120)
    m=re.search(rb'data-chk="([^"]*)"',r.stdout)
    return m.group(1).decode('utf-8').replace('&quot;','"') if m else 'n/a'

FR=[
 ('F1-正常','正常：8 规格，含暂估徽记',dict(rows=F1,estn=2)),
 ('F2-lite降级','lite 降级：无模糊，半透明浅底 1px 线',dict(rows=F1,estn=2,lite=True)),
 ('F3-超卖行','超卖行：盘螺Φ10 在库 -0.180 吨',dict(rows=F3,estn=2)),
 ('F4-部分未计价','部分未计价：Φ14×12米 未计价 0.600 吨',dict(rows=F4,estn=2)),
 ('F5-全未计价','全未计价：Φ25×12米 四格待核',dict(rows=F5,estn=2)),
 ('F6-保本待核','保本待核：Φ16、Φ20 保本价角标待核',dict(rows=F6,estn=2)),
 ('F7-有缺价','有缺价：3 项缺价 + 价目入口',dict(rows=F7,estn=2,gaps=GAPS)),
 ('F8-空态','空态：无在库规格',dict(rows=[],estn=0)),
 ('F9-折叠收起','折叠收起态',dict(rows=F1,estn=2,collapsed=True)),
]
if __name__=='__main__':
    res={}; afters=[]
    for key,desc,kw in FR:
        lite=kw.get('lite',False); coll=kw.get('collapsed',False)
        rows=kw['rows']; gaps=kw.get('gaps'); estn=kw.get('estn',0)
        old=old_panel(clone(rows),not coll,gaps,estn=estn,lite=lite)
        new=new_panel(clone(rows),not coll,gaps,lite=lite,estn=estn)
        body='<div class=pair><div class="col before"><div class=cap>改前</div>%s</div><div class="col after"><div class=cap>改后</div>%s</div></div>'%(phone(old,lite),phone(new,lite))
        name='问093-'+key
        res[name]=shot(page('问093-%s　%s　改前｜改后'%(key.split('-')[0],desc),'看板资金卡展开的用价对账区 · 演示数',body,830),name,830)
        afters.append((key,desc,new,lite))
    ov='<div class=ov>'+''.join('<div class=it style="zoom:.78"><div class=cap>问093-%s</div>%s</div>'%(k.split('-')[0]+' '+d,phone(n,l)) for k,d,n,l in afters)+'</div>'
    res['问093-00-总览']=shot(page('问093-00 总览　九帧改后','看板资金卡 · 用价对账区 · 演示数',ov,1000),'问093-00-总览',1000)
    io.open(os.path.join(OUT,'_src','selfcheck.json'),'w',encoding='utf-8').write(json.dumps(res,ensure_ascii=False,indent=1))
    print(json.dumps(res,ensure_ascii=False,indent=1))
