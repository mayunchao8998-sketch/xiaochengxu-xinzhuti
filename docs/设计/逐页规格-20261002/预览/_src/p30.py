# -*- coding: utf-8 -*-
# 30 全局底部渐进模糊 前后对比（规格 26）。「现在」＝照代码：行间 1px 分割线一直铺到页签条下；「改后」＝共用渐进模糊层。数据为合成。
import os,subprocess,hashlib
def load(n):
    s=open(n+'.py',encoding='utf-8').read().rsplit('\nwrite(',1)[0]
    g={}; exec(s,g); return g
d04=load('p04'); d11=load('p11'); d12=load('p12')
from common import *
import common
common.CSS+='''
.nsb .sb{display:none}
.fz{position:absolute;left:0;right:0;bottom:0;z-index:10;pointer-events:none}
.fz i{position:absolute;inset:0;display:block}
.pbar{position:absolute;left:16px;right:16px;bottom:92px;height:60px;border-radius:30px;z-index:15;display:flex;align-items:center;padding:0 8px 0 22px;gap:10px}
.pbar b{font-size:15px;flex:1}.pbar .btn{height:44px;padding:0 24px}
.rw{display:flex;align-items:center;padding:12px 16px;border-top:1px solid var(--line);font-size:15px;gap:10px}
.rw:first-child{border-top:0}.rw small{display:block;font-size:12px;color:var(--ink3)}.rw .v{margin-left:auto;font-weight:700}
.sx{position:relative;width:375px;height:330px;border-radius:22px;overflow:hidden;background:linear-gradient(165deg,#F2F0EC,#E3DFD8);box-shadow:0 0 0 1px rgba(0,0,0,.12)}
.sx .st{position:absolute;left:0;right:0;top:0;padding:0 20px}
.sx .st div{height:34px;line-height:34px;font-size:17px;font-weight:700;border-top:1px solid rgba(60,66,72,.14);display:flex}.sx .st div span{margin-left:auto}
.sx .cap2{position:absolute;left:16px;right:16px;bottom:22px;height:58px;border-radius:29px;z-index:20}
.tk{position:absolute;left:393px;font-size:12px;font-weight:600;color:#3A3D41;white-space:nowrap}
.tl{position:absolute;left:0;width:385px;height:0;border-top:1px dashed #2F6FEB;z-index:30}
'''
RAD=[3.2,5.5,7.2,8.5,9.6]
def fade(anchor,mode):
    z=anchor+120
    if mode=='lite':
        return '<div class="fz" style="height:%dpx;background:linear-gradient(180deg,rgba(236,233,228,0),rgba(236,233,228,.92) 120px,rgba(236,233,228,.92))"></div>'%z
    h=''
    for k,r in enumerate(RAD):
        a,b=k*24,(k+1)*24
        m='linear-gradient(180deg,transparent %dpx,#000 %dpx)'%(a,b)
        h+='<i style="backdrop-filter:blur(%.1fpx);-webkit-backdrop-filter:blur(%.1fpx);-webkit-mask-image:%s;mask-image:%s"></i>'%(r,r,m,m)
    return '<div class="fz" style="height:%dpx">%s</div>'%(z,h)
def S(t): return '<div class="sec">%s</div>'%t
def rw(a,b,v): return '<div class="rw"><div style="flex:1"><b style="font-weight:600">%s</b><small>%s</small></div><span class="v">%s</span></div>'%(a,b,v)
def card(rows): return '<div class="card2 nb" style="margin-bottom:10px">'+''.join(rows)+'</div>'
def page(body,tabs,on,mode,anchor=80,extra=''):
    t='<div class="pg">'+body+'</div>'+extra
    if mode!='now': t+=fade(anchor,mode)
    t+=tabbar(tabs,on)
    return t
T4=[('☰','审批'),('▦','看板'),('≡','流水'),('☺','我的')]
TB=[('▦','看板'),('▤','结算'),('≡','流水'),('☺','我的')]
TP=[('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')]
TC=[('▦','现货'),('✎','提计划'),('☰','我的计划')]
D04=d04
def body_flow():
    dy=D04['day']
    return '<div class="lt"><h1>出入库流水</h1></div>'+D04['mrow']()+D04['chips']()+dy()+dy().replace('10-01 · 周四','09-30 · 周三')+dy().replace('10-01 · 周四','09-29 · 周二')+'<div style="text-align:center;font-size:12px;color:var(--ink3);padding:16px 0">已加载全部</div>'
def body_mine():
    return '<div class="lt"><h1>我的</h1></div>'+d12['ucard']()+''.join(card([rw(a,b,'›') for a,b in x]) for x in [[('账号资料','单位 · 岗位'),('通知设置','消息提醒'),('印章管理','出库单盖章')],[('我的签章','已设置'),('修改手机号','138****5521'),('退出登录','')],[('关于','版本 1.0.0'),('隐私政策',''),('用户协议','')]])
def body_settle():
    return '<div class="lt"><h1>结算对账</h1></div>'+seg(['待结算','已结算','全部'],0)+S('本月 · 晋城分公司')+card([rw('晋城某某商贸','出库 3 单 · 未收 12.6 万','126,400'),rw('山西某某建设','入库 2 单 · 待付 8.9 万','89,300'),rw('长治某某钢构','出库 4 单 · 未收 21.0 万','210,500'),rw('临汾某某工程','出库 1 单 · 未收 3.2 万','32,000')])+S('上月')+card([rw('运城某某物资','已核对 6 单','418,200'),rw('太原某某商行','已核对 2 单','76,000'),rw('阳泉某某建材','已核对 5 单','305,800')])
def body_plan():
    return '<div class="lt"><h1>提计划</h1></div>'+S('车辆信息')+card([rw('晋A·12345','司机 王某某 · 138****0021','Φ18 × 12 米'),rw('晋B·55021','司机 李某某 · 139****7788','Φ20 × 12 米'),rw('晋C·90817','司机 张某某 · 137****3302','Φ16 × 9 米')])+S('提货明细')+card([rw('HRB400E Φ18','36.4 吨 · 128 件','36.4'),rw('HRB400E Φ20','28.0 吨 · 96 件','28.0'),rw('HPB300 Φ8','12.2 吨 · 缺货','—'),rw('盘螺 Φ10','9.6 吨','9.6')])
PB='<div class="pbar g1"><b>3 车 · 76.6 吨</b><div class="btn">提交计划</div></div>'
def body_board():
    return d11['board']()+d11['dp']()+d11['entry']('锁货锁价')+card([rw('本月出库','比上月 +4.2%','2,816 吨'),rw('本月入库','比上月 −1.1%','3,042 吨'),rw('库存周转','天','11.6')])+card([rw('晋城分公司','在库','412.6'),rw('长治分公司','在库','286.1'),rw('运城分公司','在库','214.9')])
def body_cust():
    rows=''.join('<div style="display:flex;align-items:center;padding:11px 4px;border-bottom:1px solid var(--line)"><span style="width:84px;font-weight:600">%s</span><div style="flex:1;height:6px;border-radius:3px;background:rgba(118,112,104,.12);margin:0 10px"><div style="width:%s;height:6px;border-radius:3px;background:linear-gradient(90deg,#6F8C7B,#3E5A4A)"></div></div><span style="font-weight:600">%s</span></div>'%x for x in 2*[('Φ12×9米','72%','412.6 吨'),('Φ16×12米','45%','286.1 吨'),('Φ20×12米','38%','214.9 吨'),('Φ25×12米','20%','98.4 吨'),('Φ14×9米','31%','156.0 吨'),('Φ18×12米','55%','330.7 吨'),('盘螺 Φ8','12%','41.2 吨')])
    return '<div style="height:44px;border-radius:22px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.7);display:flex;align-items:center;padding:0 16px;color:var(--ink4);margin-bottom:10px">查型号看余量</div><div class="sec">各规格现货</div>'+rows
def pair(name,fn,tabs,on,anchor=80,extra='',legnew=None,legnow=None,first=None):
    out=[]
    for mode in ('now','new'):
        inner=first(mode) if first else page(fn(),tabs,on,mode,anchor,extra)
        if mode=='new' and not first: pass
        cap=name+(' · 现在' if mode=='now' else ' · 改后')
        mks=''
        if mode=='new':
            mks=mk(1,342,812-anchor-120-10)+mk(2,342,812-anchor-10)
        lg=None
        if mode=='new' and legnew: lg=legnew
        if mode=='now' and legnow: lg=legnow
        out.append((cap,frame('nsb' if first else '',cap,inner+(mks if mode=='new' else ''),lg),mode))
    return out
LG=['渐进模糊起点：悬浮元素上沿往上 120pt，半径 0','悬浮元素上沿：半径 16，此线以下到屏底保持 16；悬浮元素本身清晰']
def custfirst(mode):
    t=d11['full'](0,5)
    if mode!='now': t+=fade(80,mode)
    return t+tabbar(TC,0)
all_frames=[]
def add(p): all_frames.extend(p)
add(pair('流水页',body_flow,T4,2,legnew=LG,legnow=['行间 1px 分割线一直铺到页签条下方，页底只有「已加载全部」']))
add(pair('我的页',body_mine,T4,3,legnew=LG))
add(pair('结算页',body_settle,TB,1,legnew=LG))
add(pair('提计划页（有底部操作钮）',body_plan,TP,1,anchor=152,extra=PB,legnew=['起点：操作钮上沿往上 120pt，半径 0','操作钮上沿：半径 16；操作钮、页签条都在模糊层之上，保持清晰']))
add(pair('客户 · 首屏（真代码截图）',None,TC,0,first=custfirst,legnew=['首屏内容不动，仅叠渐进模糊层；「现货在库」卡下沿落入模糊区，如何取舍待审核裁','悬浮元素上沿：半径 16']))
add(pair('客户 · 首屏以下',body_cust,TC,0,legnew=LG))
add(pair('看板 · 首屏以下',body_board,T4,1,legnew=LG))
# 放大细节：1:1，pt
def detail():
    rows=''.join('<div><b>Φ%d × 12 米</b><span>%s 吨</span></div>'%(14+i*2,'%d.%d'%(120+i*37,i*3)) for i in range(9))
    zone=fade(80,'new').replace('class="fz"','class="fz" style="z-index:10"')
    inner='<div class="sx"><div class="st">%s</div>%s<div class="cap2 g1"></div></div>'%(rows,zone.replace('<div class="fz" style="height:200px">','<div class="fz" style="height:200px">'))
    tops=330-200  # 模糊区顶 y=130
    lines=''
    ys=[(130,'0'),(130+24,'3.2'),(130+48,'5.5'),(130+72,'7.2'),(130+96,'8.5'),(130+120,'16')]
    for i,(y,r) in enumerate(ys):
        lines+='<div class="tl" style="top:%dpx"></div><div class="ann" style="left:393px;top:%dpx">%d</div>'%(y,y-12,i+1)
    lines+='<div class="tl" style="top:%dpx;border-color:#8F4F43"></div>'%(330-80)
    lg=['起点 · 悬浮上沿 + 120pt · 层 1 半径 0 渐入','+24pt · 层 1 满（3.2）','+48pt · 层 2 满（5.5）','+72pt · 层 3 满（7.2）','+96pt · 层 4 满（8.5）','悬浮上沿 · 层 5 满（9.6），叠加后 ≈16；此线以下到屏底保持']
    return '<div class="col"><div class="cap">渐进模糊层 · 放大（1:1，pt）</div><div style="position:relative;height:330px">%s%s</div><div class="lg">%s</div></div>'%(inner,lines,''.join('<div><i>%d</i>%s</div>'%(i+1,t) for i,t in enumerate(lg)))
def lite_card():
    inner=page(body_flow(),T4,2,'lite')
    return frame('lite','降级帧 · 无 backdrop-filter（.lite）· 同高度底色渐变',inner,['同高 200pt 底色渐变遮罩，起点同上，底部 92% 不透明'])
def render(frames,out,w,h):
    html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body><div class="board" style="flex-wrap:wrap;width:%dpx">%s</div></body></html>'%(common.CSS,w,''.join(frames))
    p=os.path.abspath(out+'.html'); open(p,'w',encoding='utf-8').write(html)
    png=os.path.abspath('../'+out.replace('_tmp_','tmp_')+'.png') if False else os.path.abspath(out+'.png')
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=%d,%d'%(w,h),'--screenshot='+png,'file://'+p],capture_output=True)
    return png
if __name__=='__main__':
    os.makedirs('tmp30',exist_ok=True)
    # md5：每页 现在 vs 改后 单独出图
    for i in range(0,len(all_frames),2):
        hs=[]
        for cap,fr,mode in all_frames[i:i+2]:
            p=render([fr],'tmp30/f%d%s'%(i,mode),500,1100)
            hs.append(hashlib.md5(open(p,'rb').read()).hexdigest())
        print(all_frames[i][0].split(' · ')[0],'DIFF' if hs[0]!=hs[1] else 'SAME!!',hs[0][:8],hs[1][:8])
    W=8*461+80+40
    cols=[f for _,f,_ in all_frames]
    row1=cols[:8]; row2=cols[8:]+[detail(),lite_card()]
    png=render(row1+row2,'26-全局底部渐进模糊与对齐-前后对比',W,2240)
    os.replace(png,os.path.abspath('../26-全局底部渐进模糊与对齐-前后对比.png')) if not png.endswith('../26-全局底部渐进模糊与对齐-前后对比.png') else None
    print(png)
