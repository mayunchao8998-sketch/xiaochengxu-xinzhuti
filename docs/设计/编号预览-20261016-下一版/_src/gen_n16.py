# -*- coding: utf-8 -*-
# N16 看数点数字改弹液态玻璃半屏。只新增本目录文件。
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'_n10base.py'),encoding='utf-8').read())
CSS=CSS+'''
.mk2{position:absolute;inset:0;background:rgba(36,40,44,.14);backdrop-filter:blur(1.5px);animation:mi .32s ease-out both;animation-delay:calc(0s - var(--t,0s))}
@keyframes mi{from{opacity:0}to{opacity:1}}
.sh{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;border-radius:30px 30px 0 0;overflow:hidden;
background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.36) 40%,rgba(250,248,244,.46));
backdrop-filter:blur(34px) saturate(1.7);border:1px solid rgba(255,255,255,.7);border-bottom:0;
box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 14px 22px -16px rgba(255,255,255,.95),inset 0 0 0 .5px rgba(255,255,255,.4),0 -12px 40px rgba(40,30,20,.16);
animation:su .32s both;animation-timing-function:cubic-bezier(.25,1.0,.4,1.12);animation-delay:calc(0s - var(--t,0s))}
@keyframes su{from{transform:translateY(100%)}to{transform:none}}
html.shot .sh,html.shot .mk2{--t:5s}
.sh .gr{width:36px;height:5px;border-radius:3px;background:rgba(60,66,72,.28);margin:8px auto 0;flex:none}
.sh .hd{display:flex;align-items:center;padding:10px 18px 8px;flex:none}
.sh .hd b{font-size:16px;font-weight:600}
.sh .hd i{margin-left:auto;width:26px;height:26px;border-radius:50%;text-align:center;line-height:26px;font-style:normal;font-size:12px;color:#43464A;background:rgba(95,99,104,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)}
.sh .bd{flex:0 1 auto;min-height:0;overflow:hidden;padding:0 18px}
.th,.tr{display:flex;align-items:center;font-size:11.5px;font-variant-numeric:tabular-nums}
.th{color:#5F6368;padding:4px 0 6px;border-bottom:.5px solid rgba(60,66,72,.18)}
.tr{height:40px;border-bottom:.5px solid rgba(60,66,72,.12);color:#25272A}
.th span,.tr span{flex:none}.k1{width:70px}.k2{width:42px}.k3{width:72px}.k4{width:56px;text-align:right}.k5{width:56px;text-align:right}.k6{margin-left:auto;color:#80848A}
.tr .k1{font-weight:600}
.sh .nt{flex:none;text-align:center;font-size:11.5px;color:#5F6368;padding:8px 0 4px}
.sh .ft{flex:none;display:flex;justify-content:center;padding:8px 18px 22px}
.pl{display:inline-flex;align-items:center;height:40px;padding:0 26px;border-radius:20px;font-size:14px;font-weight:600;color:#fff;background:linear-gradient(#5A7064,#46594E);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 4px 12px rgba(60,80,70,.25)}
.sh .cells{margin:2px 0}.sh .ce .n{font-size:17px}
.sp{padding:8px 0;border-bottom:.5px solid rgba(60,66,72,.12)}.sp:last-child{border:0}.sp .nm{font-size:12.5px;font-weight:600}
.up{color:#3E5A4A}.dn{color:#8A3A34}

.seg2{display:flex;margin:8px 12px 0;background:rgba(70,76,82,.10);border-radius:12px;padding:3px}
.seg2 div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#43464A}
.seg2 div.on{background:rgba(255,255,255,.92);font-weight:600}
/* 底下的页面（被遮的原页） */
.bgp .chipr{display:flex;gap:8px;margin:10px 14px 0}
.bgp .cpx{font-size:12px;padding:5px 12px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(120,108,92,.2);color:#43464A}
.bgp .cpx.am{color:#7A6540;background:rgba(176,136,58,.2)}
.bgp .rw .b{color:#80848A}.bgp .rw.hl{background:rgba(62,111,216,.1);margin:0 -14px;padding:0 14px;border-radius:10px}
.bgp .big{font-size:26px;font-weight:600;margin:4px 0}
.lite .mk2{background:rgba(36,40,44,.30);backdrop-filter:none;animation:none}
.lite .sh{background:#FAFAF8!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.22)!important;animation:none}
.lite .sh .hd i{background:#EEEEEC;box-shadow:none}.lite .pl{background:#43464A;box-shadow:none}
.lite .bgp .cpx{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}
@media (prefers-reduced-motion:reduce){.sh,.mk2{animation:none!important}}
.tall .sh{top:36px}.tall .sh .bd{flex:1}.tall .mk2{background:rgba(36,40,44,.34)}
'''
def page(title,meta,body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s%s'%(CSS,title,meta,body,SCRIPT)
def shot(name,title,meta,body,n,rows):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(page(title,meta,body))
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(W(n),H(rows)),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p+'#shot'],check=True,capture_output=True)
def sheet(title,body,foot='',h=None,note=''):
    st=' style="height:%dpx"'%h if h else ''
    return '<div class=mk2></div><div class=sh%s><div class=gr></div><div class=hd><b>%s</b><i>✕</i></div><div class=bd>%s</div>%s%s</div>'%(st,title,body,('<div class=nt>%s</div>'%note) if note else '',('<div class=ft>%s</div>'%foot) if foot else '')
def bgreport(hl):
    r=lambda a,b,k:'<div class="rw%s"><div class=a>%s</div><div class=b>%s ›</div></div>'%(' hl' if hl==k else '',a,b)
    return ('<div class=bgp><div class=seg2><div>本周</div><div class=on>本月</div></div>'+
      g(r('暂估没转实际价','71.224 吨','est')+r('结算没核','4 批','settle')+r('已出库未开票','3 单','inv'),'卡在哪')+
      g('<div class=big>62.4 万</div>'+r('在库货值','较上期 +3.1%','val'),'在库')+
      g(r('三级螺纹 25','86.400 吨','x')+r('12×9','38.500 吨','y'),'按规格')+'</div>')
def bgboard():
    return ('<div class=bgp><div class=gt style="font-size:20px;text-align:left;margin:6px 18px 0">晚上好</div><div class=chipr><span class="cpx am">未结算 7</span><span class="cpx am">待补磅单 3</span><span class=cpx>待审批 2</span></div>'+
      g('<div class=big>126.4 吨</div>','今日库存')+g(cells(C('入库','40.2'),C('出库','28.0'),C('在途','60.0'),cls='c3'),'本周')+'</div>')
def bgai():
    return ('<div class=bgp><div class=um style="margin-top:12px">智能体还有多少钱可用</div><div class=ans><div class=cb>可用现金 187.6 万</div><div class=oc><p>额度 500.0 万，已用 312.4 万。</p><div class=ftl><span>查了：额度、采购单　数据截至 10-16 09:40</span><b style="background:rgba(62,111,216,.14);padding:1px 6px;border-radius:6px">出处 ›</b></div></div></div></div>')
ROWS=[('RK-1008-2','10-08','螺纹 25','40.200','3,820'),('RK-1008-1','10-08','螺纹 20','22.500','3,860'),('RK-1005-3','10-05','盘螺 8','8.524','4,010'),('RK-1003-1','10-03','螺纹 25','0.000','—'),('RK-0930-2','09-30','12×9','0.000','—'),('RK-0928-1','09-28','螺纹 22','0.000','—'),('RK-0926-4','09-26','螺纹 25','0.000','—'),('RK-0925-2','09-25','盘螺 10','0.000','—')]
ROWS=[('RK-1008-2','10-08','螺纹 25','40.200','3,820'),('RK-1008-1','10-08','螺纹 20','22.500','3,860'),('RK-1005-3','10-05','盘螺 8','8.524','4,010'),('RK-1003-1','10-03','螺纹 25','0.000','3,830'),('RK-0930-2','09-30','12×9','0.000','3,900'),('RK-0928-1','09-28','螺纹 22','0.000','3,850'),('RK-0926-4','09-26','螺纹 25','0.000','3,820'),('RK-0925-2','09-25','盘螺 10','0.000','4,020')]
def est(n):
    h='<div class=th><span class=k1>单号</span><span class=k2>入库日</span><span class=k3>规格</span><span class=k4>吨</span><span class=k5>暂估价</span></div>'
    for r in ROWS[:n]: h+='<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k5>%s</span><span class=k6>›</span></div>'%r
    return h
def n16():
    f1=ph('周报',bgreport('est')+sheet('暂估入库 23 张',est(6),note='仅列前 20 张'))
    f2=ph('周报',bgreport('settle')+sheet('结算没核 4 批',
        '<div class=th><span class=k1>批次</span><span class=k2>出库日</span><span class=k3>规格</span><span class=k4>吨</span><span class=k5>金额</span></div>'+
        ''.join('<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k5>%s</span><span class=k6>›</span></div>'%r for r in [('0905','10-12','螺纹 25','40.200','15.4 万'),('0922','10-13','螺纹 25','28.700','11.0 万'),('1008','10-14','盘螺 8','17.500','7.0 万'),('0930','10-15','12×9','9.000','3.5 万')]),
        foot='<span class=pl>去结算页处理</span>'))
    sp=lambda n,a,b,c,k:'<div class=sp><div class=nm>%s</div>%s</div>'%(n,cells(C('在库',a),C('货值',b),C('较比较期',c,k),cls='c3'))
    f3=ph('周报',bgreport('val')+sheet('在库货值',cells(C('在库','126.4 吨'),C('货值','62.4 万'),C('较比较期','+3.1%','pos'),cls='c3')+
        sp('三级螺纹 25','86.4 吨','33.0 万','+2.0%','pos')+sp('12×9','38.5 吨','14.9 万','−1.1%','neg')+sp('盘螺 8','1.5 吨','0.6 万','+0.4%','pos')))
    f4=ph('看板',bgboard()+sheet('未结算 7 单',
        '<div class=th><span class=k1>单号</span><span class=k2>日期</span><span class=k3>往来</span><span class=k4>吨</span></div>'+
        ''.join('<div class=tr><span class=k1>%s</span><span class=k2>%s</span><span class=k3>%s</span><span class=k4>%s</span><span class=k6>›</span></div>'%r for r in [('RK-1008-2','10-08','FAKE_华澳','40.200'),('RK-1008-1','10-08','FAKE_通达','22.500'),('RK-1005-3','10-05','FAKE_华澳','8.524'),('RK-1003-1','10-03','FAKE_北辰','12.000')])))
    f5=ph('AI 助手',bgai()+sheet('可用现金',cells(C('额度','500.0 万'),C('已用','312.4 万'),C('可用','187.6 万'),cls='c3')+
        '<div class=th style="margin-top:8px"><span class=k1 style="width:120px">批次</span><span class=k4 style="margin-left:auto">余额</span></div>'+
        ''.join('<div class=tr><span class=k1 style="width:120px">%s</span><span class=k4 style="margin-left:auto;width:auto">%s</span></div>'%r for r in [('0905 批','82.0 万'),('0922 批','61.5 万'),('1008 批','44.1 万')])))
    f6=ph('周报',bgreport('est')+sheet('暂估入库 23 张',est(8),note='仅列前 20 张'),).replace('<div class="dev ','<div class="dev tall ',1)
    f7=ph('周报',bgreport('est')+sheet('暂估入库 23 张',est(6),note='仅列前 20 张'),lite=True)
    body=row(fr('1　周报「暂估没转实际价」点开：半屏列单据，一单一行，点行进详情',f1),fr('2　周报「结算没核」：列批次，底部一颗「去结算页处理」',f2),fr('3　周报「在库货值」：按规格数格，较比较期',f3),fr('4　看板「未结算」胶囊点开后（首屏本身不动，只画点开后）',f4))
    body+=row(fr('5　AI 页「出处 ›」可用现金：额度、已用、可用三格＋各批余额',f5),fr('6　上拉到最高：顶部留约 36 像素看得见原页，遮罩略深',f6),fr('7　.lite：实色加细线，无模糊，直接出现',f7))
    shot('N16-数字点开半屏','N16　点数字不跳页，弹液态玻璃半屏','上滑进场 0.32 秒带弹性回弹，下拉或点遮罩关闭，遮罩轻度模糊；半透明磨砂、上沿高光内阴影、顶部抓手、透出背后页面；不套卡；减弱动态效果与 .lite 直接出现',body,4,2)
n16()
