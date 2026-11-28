# -*- coding: utf-8 -*-
import os,sys
from lib import *
import gen
HERE=os.path.dirname(os.path.abspath(__file__))
D1=os.path.abspath(os.path.join(HERE,'..'))
D2=os.path.abspath(os.path.join(HERE,'..','..','AI历史会话-20261015'))
CSS15='''
.dev .ph.lite{background:#FAFAF8}
.dev .ph.lite .glass,.dev .ph.lite .todo,.dev .ph.lite .sc,.dev .ph.lite .ib,.dev .ph.lite .sheet2{background:#fff!important;backdrop-filter:none!important;box-shadow:none!important;border:.5px solid rgba(60,66,72,.16)!important}
.dev .ph.lite .sc:before{display:none}
.dev .ph{position:relative;overflow:hidden}
.top{display:flex;align-items:center;padding:6px 14px 0;gap:6px}
.s3{display:flex;margin:0 auto;padding:3px;border-radius:999px;background:rgba(70,76,82,.10)}
.s3 div{padding:7px 16px;border-radius:999px;font-size:14px;color:#43464A}
.s3 div.on{background:rgba(255,255,255,.92);font-weight:600;color:#25272A;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.eye{width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.7);display:flex;align-items:center;justify-content:center;font-size:14px;color:#43464A;box-shadow:inset 0 1px 0 #fff}
.dev .glass.lst{margin:10px 12px 0;padding:2px 14px}
.ti{display:flex;align-items:center;min-height:62px;border-bottom:.5px solid rgba(60,66,72,.12);padding:6px 0}
.ti:last-child{border:0}.ti .m{flex:1}.ti .t1{font-size:15px;font-weight:600;color:#25272A}.ti .t2{font-size:12.5px;color:#5F6368;margin-top:3px}.ti .ch{color:#80848A;font-size:18px}
.emp{margin:18px 12px 0;text-align:center;color:#80848A;font-size:14px;padding:30px 0}
.stk{margin:14px 12px 0}
.sc{position:relative;height:104px;border-radius:20px;padding:12px 16px;margin-top:-50px;display:flex;justify-content:space-between;align-items:flex-start;font-size:15px;font-weight:600;color:#25272A;border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 -4px 12px rgba(60,66,72,.06)}
.sc:first-child{margin-top:0}.sc .a{font-size:15px;font-weight:600}
.sc.k1{background:linear-gradient(180deg,rgba(214,200,168,.78),rgba(226,216,192,.62))}
.sc.k2{background:linear-gradient(180deg,rgba(172,182,192,.74),rgba(196,203,210,.58))}
.sc.k3{background:linear-gradient(180deg,rgba(158,178,166,.74),rgba(186,200,192,.58))}
.sc.k4{background:linear-gradient(180deg,rgba(150,156,162,.74),rgba(180,185,190,.58))}
.stk .sc.fr:first-child{margin-top:0}
.stp .r.now{min-height:84px}
.sc.fr{height:auto;min-height:150px;margin-top:-50px;padding-bottom:12px;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(250,249,246,.66));display:block}
.sc.fr .h{display:flex;justify-content:space-between}
.say{display:flex;align-items:center;margin-top:12px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.62);font-size:13px;font-weight:500}
.say b{font-size:12px;color:#7A6540;margin-right:8px}.say .ch{margin-left:auto;color:#80848A}
.chat{padding:0 14px}
.hpill{display:inline-block;margin:10px auto 6px;padding:5px 14px;border-radius:999px;font-size:12px;color:#5F6368;background:rgba(70,76,82,.10)}
.hrow{display:flex;align-items:center;justify-content:space-between;padding:8px 14px 0}.hrow .nc{font-size:13px;color:#43464A}
.rec{display:flex;align-items:center;gap:10px;margin:8px 0 0;width:84%;padding:9px 14px 9px 9px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.46));box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,72,.07);font-size:13.5px}
.rec i{width:28px;height:28px;border-radius:50%;background:rgba(92,100,107,.16);flex-shrink:0;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:13px;color:#43464A}
.ib{position:absolute;left:12px;right:12px;bottom:92px;height:48px;border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.56));box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,66,72,.10);display:flex;align-items:center;padding:0 12px;gap:10px;font-size:14px;color:#80848A}
.ib .ph3{flex:1}.ib .sn{width:34px;height:34px;border-radius:50%;background:rgba(92,100,107,.14);display:flex;align-items:center;justify-content:center;font-size:11px;color:#25272A;font-weight:600;line-height:1.1;text-align:center;flex-shrink:0}
.ib .mic{width:30px;height:30px;border-radius:50%;border:1.5px solid #43464A}
.qa{position:absolute;left:0;right:0;bottom:26px;display:flex;justify-content:space-around;padding:0 8px}
.qa div{text-align:center;font-size:11.5px;color:#25272A;width:74px}
.qa div i{display:flex;align-items:center;justify-content:center;font-style:normal;font-size:20px;color:#43464A;width:44px;height:44px;border-radius:16px;margin:0 auto 5px;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.5));box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,72,.08)}
.ai-f{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:10.5px;color:#9A9EA3}
.bub{margin:12px 0 0 auto;max-width:70%;padding:10px 14px;border-radius:18px 18px 4px 18px;background:rgba(92,100,107,.88);color:#fff;font-size:14px;width:fit-content}
.ac{margin:10px 0 0;padding:12px 14px;border-radius:18px 18px 18px 4px;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.46));box-shadow:inset 0 1px 0 #fff,0 4px 12px rgba(60,66,72,.07);font-size:14px;line-height:1.5;position:relative}
.stp{position:relative;padding-left:30px}
.stp .r{position:relative;min-height:50px;padding-top:2px}
.stp .r:before{content:'';position:absolute;left:-21px;top:20px;bottom:-12px;width:2px;background:rgba(92,100,107,.22)}
.stp .r:last-child:before{display:none}
.stp .r .d{position:absolute;left:-30px;top:3px;width:20px;height:20px;border-radius:50%;box-sizing:border-box;font-size:11px;text-align:center;line-height:20px;color:#fff}
.stp .r.done .d{background:#6E8270}.stp .r.done:before{background:#6E8270}
.stp .r.now .d{background:#fff;border:2px solid #B0883A;box-shadow:0 0 0 4px rgba(176,136,58,.18)}
.stp .r.next .d{border:1.5px solid rgba(92,100,107,.4);background:transparent}
.stp .n{font-size:14px;color:#25272A}.stp .done .n{color:#5F6368}.stp .next .n{color:#80848A}.stp .now .n{font-weight:700}
.stp .tm{font-size:11px;color:#80848A;margin-top:2px}
.go{display:inline-block;margin-top:6px;padding:6px 16px;border-radius:999px;background:linear-gradient(180deg,#5A7064,#46594E);color:#fff;font-size:13px;font-weight:600}
.hs{display:flex;margin-top:10px}.hs div{flex:1;text-align:center;font-size:11px;color:#80848A;position:relative;padding-top:20px}
.hs div:before{content:'';position:absolute;top:6px;left:0;right:0;height:2px;background:rgba(92,100,107,.22)}
.hs div:after{content:'';position:absolute;top:1px;left:50%;margin-left:-6px;width:12px;height:12px;border-radius:50%;box-sizing:border-box;border:1.5px solid rgba(92,100,107,.4);background:#F2F0EC}
.hs div.done{color:#5F6368}.hs div.done:before{background:#6E8270}.hs div.done:after{background:#6E8270;border:0}
.hs div.now{color:#25272A;font-weight:700}.hs div.now:after{border:2px solid #B0883A;background:#fff;box-shadow:0 0 0 3px rgba(176,136,58,.18)}
.hs div:first-child:before{left:50%}.hs div:last-child:before{right:50%}
.sheet2{position:absolute;left:0;right:0;bottom:0;padding:10px 14px 24px;border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(246,246,244,.80));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.scrim{position:absolute;inset:0;background:rgba(37,39,42,.34)}
.opt{display:flex;align-items:center;gap:12px;height:56px;padding:0 12px;border-radius:14px;margin-bottom:6px;font-size:15px;background:rgba(255,255,255,.55)}
.opt i{width:32px;height:32px;border-radius:11px;background:rgba(92,100,107,.16)}.opt .u{margin-left:auto;font-size:12px;color:#80848A}
.scan{margin:12px;height:300px;border-radius:20px;background:linear-gradient(160deg,rgba(214,214,210,.9),rgba(190,192,190,.8));position:relative;overflow:hidden}
.scan:after{content:'';position:absolute;left:0;right:0;top:46%;height:3px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);box-shadow:0 0 18px 6px rgba(255,255,255,.55)}
.scan .doc{position:absolute;left:44px;right:44px;top:30px;bottom:30px;background:#fff;border-radius:8px;box-shadow:0 6px 18px rgba(60,66,72,.2)}
.scan .doc u{display:block;height:7px;border-radius:4px;background:rgba(92,100,107,.18);margin:14px 16px 0;text-decoration:none}
.rr{display:flex;align-items:center;min-height:44px;font-size:13px;border-bottom:.5px solid rgba(60,66,72,.12)}.rr:last-child{border:0}
.rr .a{flex:1}.rr .b{width:84px;text-align:right;font-weight:600}.rr .cv{width:84px;text-align:right;color:#5F6368}
.rr.bad{background:rgba(176,136,58,.12);margin:0 -8px;padding:0 8px;border-radius:10px;border:0}
.rr.bad .b{color:#7A6540}
.rh{display:flex;font-size:11px;color:#5F6368;padding:8px 0 2px}.rh .a{flex:1}.rh .b,.rh .cv{width:84px;text-align:right}
.prog{height:6px;border-radius:3px;background:rgba(92,100,107,.16);margin:14px 14px 0;overflow:hidden}.prog i{display:block;width:62%;height:100%;background:linear-gradient(90deg,#8FA08C,#6E8270)}
.hl{display:flex;align-items:center;min-height:64px;padding:6px 0;border-bottom:.5px solid rgba(60,66,72,.12)}.hl:last-child{border:0}
.hl .m{flex:1;min-width:0}.hl .q{font-size:15px;color:#25272A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hl .tm{font-size:12px;color:#80848A;margin-top:3px}
.gh{font-size:12px;color:#5F6368;padding:14px 18px 4px}
.swp{position:relative;overflow:hidden}.swp .del{position:absolute;right:0;top:0;bottom:0;width:76px;background:rgba(150,70,64,.86);color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px}
.dlg{position:absolute;left:36px;right:36px;top:200px;padding:18px 16px 12px;border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(246,246,244,.84));box-shadow:inset 0 1px 0 #fff,0 14px 40px rgba(37,39,42,.28);text-align:center}
.dlg b{font-size:16px}.dlg .bs{display:flex;gap:10px;margin-top:16px}.dlg .bs div{flex:1;height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center;font-size:15px;background:rgba(70,76,82,.10)}.dlg .bs .dg{background:rgba(150,70,64,.88);color:#fff;font-weight:600}
.old{opacity:.72}.vbar{border-left:2px solid rgba(92,100,107,.28)}
.stamp{font-size:11px;color:#80848A;margin-bottom:4px}
.sepd{text-align:center;margin:14px 0 0}.sepd span{display:inline-block;padding:3px 12px;border-radius:999px;font-size:11px;color:#5F6368;background:rgba(70,76,82,.10)}
.clk{position:absolute;right:10px;top:10px;width:14px;height:14px;border-radius:50%;border:1.5px solid #80848A}.clk:after{content:'';position:absolute;left:5px;top:2px;width:1.5px;height:5px;background:#80848A}
.ai-ok{display:flex;gap:10px;margin-top:8px}
'''
gen.CSS+=CSS15
def P(inner,lite=False,extra=''):
    return '<div class=dev><div class="ph%s"><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s%s</div></div>'%(' lite' if lite else '',inner,extra)
def top(on,eye=False):
    s='<div class=s3>%s</div>'%''.join('<div class="%s">%s</div>'%('on' if t==on else '',t) for t in ['今天先办','我的数','问 AI'])
    return '<div class=top>%s%s</div>'%(s,'<div class=eye>◉</div>' if eye else '')
def todo(items):
    if not items: return '<div class=emp>暂无待办</div>'
    return '<div class="glass lst">%s</div>'%''.join('<div class=ti><div class=m><div class=t1>%s</div><div class=t2>%s</div></div><span class=ch>›</span></div>'%(a,b) for a,b in items)
TODO={
'公司领导':[('FAKE_华澳 · 提货计划','差你批准'),('FAKE_批次 0830 · 压库','已压 62 天，差定价确认'),('FAKE_批次 0912','毛利口径待你确认')],
'业务经理':[('FAKE_华澳 · 提货计划','差车牌与司机'),('FAKE_恒基 · 出库单','差客户签收'),('FAKE_宏远 · 销项发票','差开票信息')],
'库管':[('FAKE_华澳 · 出库','差称重复核'),('FAKE_批次 0911 · 入库','差拍照单据')],
'物采':[('FAKE_钢厂甲 · 进项发票','差上传发票'),('FAKE_询价 0914','差回复报价')],
'运维':[('智能体任务','失败 3 条，差重试')],
}
def f_today(role,lite=False,items=None):
    it=TODO[role] if items is None else items
    return cell(role if it else '暂无待办',P(top('今天先办')+todo(it),lite))
def card(cls,name,val,unit,masked):
    v='＊＊＊＊' if masked else val
    return '<div class="sc %s"><span class=a>%s</span><span class=a>%s%s</span></div>'%(cls,name,v,'' if masked else ' '+unit)
CARDS={'待出库确认':('k1','5','单'),'采购':('k3','',''),'AI 运行状态':('k2','正常',''),'问 AI 用量':('k1','128','次'),'智能体失败任务':('k4','3','条'),'库存':('k1','1,284.6','吨'),'应收':('k2','3,562,000','元'),'待开票':('k3','12','单'),'额度':('k4','86.4','万')}
def f_mine(role,names,front,say,masked=False,lite=False,lab=None):
    cs=''.join(card(*([CARDS[n][0],n]+list(CARDS[n][1:])+[masked])) for n in names if n!=front)
    k,v,u=CARDS[front]
    CL={'应收':(('未回款单数','9'),('未回款金额','3,562,000')),'待出库确认':(('待出库确认','5'),('资料缺项','2'),('今日出库车数','7')),'采购':(('待对账结算单','4'),('待收进项票','3'),('有效询价','6')),'AI 运行状态':(('今日调用','128'),('失败','3'),('超时','1')),'问 AI 用量':(('今日次数','128'),('用户数','14'),('被拒','2')),'智能体失败任务':(('今日失败','3'),('待重试','2'),('累计','7')),'库存':(('今日出库','8.2'),('在途','36.5'),('批次','9')),'待开票':(('本周','5'),('超 7 天','2'),('单数','12')),'额度':(('已用','52.1'),('剩余','34.3'),('次数','3'))}[front]
    cells_=cells(*[(l,'＊＊' if masked else v,False) for l,v in CL])
    fr='<div class="sc fr %s"><div class=h><span class=a>%s</span><span class=a>%s</span></div>%s<div class=say><b>AI 说</b>%s<span class=ch>›</span></div></div>'%(k,front,'＊＊＊＊' if masked else v+' '+u,cells_,say)
    return cell(lab or role,P(top('我的数',True)+'<div class=stk>%s%s</div>'%(cs,fr),lite))
def inputbar(snap):
    return '<div class=ib>%s<span class=ph3>发消息或按住说话…</span><span class=mic></span></div>'%('<span class=sn>拍<br>单据</span>' if snap else '<span style="font-size:20px;color:#43464A">＋</span>')
IC={'提计划':'✎','查库存':'▦','拍单据':'◎','应收':'¥','出库确认':'✓','对账':'≡','看待批':'☑','额度':'◔','库存':'▦','询价':'？','采购单':'☰','进项发票':'▣','AI 运行状态':'◉','失败任务':'！','用量':'◔','查询':'⌕','帮提计划':'✎'}
def qa(items): return '<div class=qa>%s</div>'%''.join('<div><i>%s</i>%s</div>'%(IC.get(t,'·'),t) for t in items)
def f_ask(role,recs,acts,snap=False,lite=False,guest=False,lab=None):
    r=''.join('<div class=rec><i>✦</i>%s</div>'%t for t in recs)
    if guest: t=P('<div class=top><div class=s3><div class=on>问 AI</div></div></div>'+'<div class=chat><div style="text-align:center"><span class=hpill>历史记录</span></div>%s</div>'%r+inputbar(False)+qa(acts)+'<div class=ai-f>内容由AI生成</div>',lite)
    else: t=P(top('问 AI')+'<div class=chat><div style="text-align:center"><span class=hpill>历史记录</span></div>%s</div>'%r+inputbar(snap)+qa(acts)+'<div class=ai-f>内容由AI生成</div>',lite)
    return cell(lab or role,t)
def stepper_v(steps,now,label=''):
    rows=''
    for i,s in enumerate(steps):
        c='done' if i<now else ('now' if i==now else 'next')
        d='✓' if c=='done' else ''
        tm={'done':'10-%02d'%(8+i),'now':'待处理','next':''}[c]
        extra='<div><span class=go>去处理</span></div>' if c=='now' else ''
        rows+='<div class="r %s"><span class=d>%s</span><div class=n>%s</div><div class=tm>%s</div>%s</div>'%(c,d,s,tm,extra)
    return '<div class=stp>%s</div>'%rows
def stepper_h(steps,now):
    return '<div class=hs>%s</div>'%''.join('<div class="%s">%s</div>'%('done' if i<now else ('now' if i==now else ''),s) for i,s in enumerate(steps))
S7=['提计划','审批','下发','出库','结算','开票','回款']
S5=['提计划','审批','下发','出库','对账']
def hdr(t): return '<div class=head><span class=bk>‹</span><b>%s</b></div>'%t
def f_prog1(lite=False):
    return cell('今天先办 · 点开一件'+(' · .lite' if lite else ''),P(top('今天先办')+'<div class="glass lst" style="padding:12px 16px"><div class=t1 style="font-size:15px;font-weight:600">FAKE_华澳 · 提货计划</div><div class=t2 style="font-size:12.5px;color:#5F6368;margin:3px 0 12px">差你批准</div>'+stepper_v(S7,1)+'</div>',lite))
def f_prog2(lite=False):
    return cell('问 AI · 问到一单'+(' · .lite' if lite else ''),P(top('问 AI')+'<div class=chat><div class=bub>FAKE_华澳 这单到哪了</div><div class=ac>FAKE_华澳 提货计划，卡在审批。'+stepper_h(S7,1)+'<div style="text-align:right"><span class=go>去审批</span></div></div></div>'+inputbar(True)+qa(['提计划','查库存','拍单据','应收'])+'<div class=ai-f>内容由AI生成</div>',lite))
def f_prog3(lite=False):
    return cell('寄存货的单'+(' · .lite' if lite else ''),P(top('今天先办')+'<div class="glass lst" style="padding:12px 16px"><div class=t1 style="font-size:15px;font-weight:600">FAKE_寄存单位甲 · 出库计划</div><div class=t2 style="font-size:12.5px;color:#5F6368;margin:3px 0 12px">差库管确认出库</div>'+stepper_v(S5,3)+'</div>',lite))
def out2(d,name,title,meta,rows,n=3,h=None):
    gen.OUT=d
    body=''.join(G(*r) for r in rows)
    hh=h or (len(rows)*640+110)
    shot(page(title,meta,body),name,n*391+(n-1)*28+80,hh)
# ---- 张一
def build():
    leader=f_today('公司领导');mgr=f_today('业务经理');kp=f_today('库管');by=f_today('物采');op=f_today('运维');em=f_today('业务经理',items=[])
    out2(D1,'张一-今天先办','张一 · 今天先办（按岗位）','学支付宝「服务」页顶部提醒条与主动提醒（件数最多三，点了直达）；岗位各一帧，末帧为无待办态',[[leader,mgr,kp],[by,op,em]])
    m1=f_mine('公司领导',['库存','应收','待开票','额度'],'应收','哪几单还没回款')
    m2=f_mine('公司领导·眼睛遮住',['库存','应收','待开票','额度'],'应收','哪几单还没回款',masked=True)
    m3=f_mine('业务经理（贸易分公司以外）',['应收','待开票'],'应收','哪几单还没回款')
    m4=f_mine('业务经理（贸易分公司）',['库存','应收','待开票'],'库存','三级螺纹 25 还剩几吨')
    m5=f_mine('库管',['待出库确认'],'待出库确认','FAKE_华澳 今天几车要出')
    m6=f_mine('运维',['AI 运行状态','问 AI 用量','智能体失败任务'],'智能体失败任务','失败的是哪几个任务')
    m7=f_mine('物采',['采购'],'采购','哪几张结算单待对账')
    out2(D1,'张一-我的数','张一 · 我的数（按岗位叠卡）','学支付宝「资产」页叠放卡片＋「阿宝说」＋右上小眼睛；颜色是玻璃里的低饱和染色，不用实心彩块',[[m1,m2,m3],[m4,m5,m6],[m7]])
    rec_m=['三级螺纹 25 还剩几吨','FAKE_华澳 这周能提哪些货','FAKE_恒基 欠款多少']
    a1=f_ask('业务经理',rec_m,['提计划','查库存','拍单据','应收'],True)
    a2=f_ask('库管',['FAKE_华澳 今天几车要出','FAKE_批次 0911 入库差几吨'],['出库确认','对账','查库存','拍单据'],False)
    a3=f_ask('公司领导',['本月毛利多少','FAKE_恒基 还有几单没回款','额度用了多少'],['看待批','应收','库存','额度'],True)
    a4=f_ask('物采',['FAKE_钢厂甲 最新报价','本周待收发票几张'],['询价','采购单','进项发票','拍单据'],True)
    a5=f_ask('运维',['AI 运行状态','智能体任务失败几条'],['AI 运行状态','失败任务','用量','查询'],False)
    a6=f_ask('客户（guest）',['帮我提个计划'],['帮提计划'],guest=True)
    out2(D1,'张一-问AI','张一 · 问 AI（按岗位）','学支付宝「阿宝」页：历史记录小胶囊、带图标的推荐问题、输入框旁入口、底部一排快捷动作、「内容由AI生成」；客户只有问 AI 段',[[a1,a2,a3],[a4,a5,a6]])
    out2(D1,'张一-lite','张一 · .lite 降级帧','实底 #FAFAF8、无模糊无渐变阴影，只留 0.5px 细线；三段各一帧',[[f_today('业务经理',True),f_mine('业务经理',['应收','待开票'],'应收','哪几单还没回款',lite=True),f_ask('业务经理',rec_m,['提计划','查库存','拍单据','应收'],True,True)]])
    out2(D1,'张二-进度卡','张二 · 一单货的进度卡','学支付宝「按五步走完」清单卡：已过／当前卡住／未到三态；当前步点了直达',[[f_prog1(),f_prog2(),f_prog3()],[f_prog1(True),f_prog2(True),f_prog3(True)]])
    # 张三
    s1=cell('① 点输入框旁「拍单据」',P(top('问 AI')+'<div class=chat><div style="text-align:center"><span class=hpill>历史记录</span></div></div>'+inputbar(True)+qa(['提计划','查库存','拍单据','应收'])+'<div class=ai-f>内容由AI生成</div>'))
    s2=cell('② 选拍哪种',P(top('问 AI')+'<div class=scrim></div><div class=sheet2><div class=grab style="width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px"></div>'+''.join('<div class=opt><i></i>%s<span class=u>%s</span></div>'%a for a in [('发货表','导入页'),('结算单','结算页'),('进项发票','发票页'),('销项发票','销项发票页')])+'</div>'))
    s3=cell('③ 识别中',P(hdr('拍销项发票')+'<div class=scan><div class=doc>'+'<u></u>'*9+'</div></div><div class=prog><i></i></div><div style="text-align:center;font-size:13px;color:#5F6368;margin-top:10px">识别中</div>'))
    def res(lite):
        return P(hdr('识别结果')+'<div class="glass lst" style="padding:6px 14px 10px"><div class=rh><span class=a>项目</span><span class=b>AI 读法</span><span class=cv>规则值</span></div>'
          +'<div class=rr><span class=a>发票号</span><span class=b>FAKE_0042</span><span class=cv>FAKE_0042</span></div>'
          +'<div class=rr><span class=a>购方</span><span class=b>FAKE_华澳</span><span class=cv>FAKE_华澳</span></div>'
          +'<div class="rr bad"><span class=a>金额</span><span class=b>128,400</span><span class=cv>124,800</span></div>'
          +'<div class="rr bad"><span class=a>税率</span><span class=b>13%</span><span class=cv>9%</span></div>'
          +'<div class=rr><span class=a>开票日</span><span class=b>10-12</span><span class=cv>10-12</span></div></div>'
          +'<div class=ft style="position:absolute;left:0;right:0;bottom:0;display:flex;padding:10px 16px 26px;gap:10px"><div class="bt sm" style="flex:0 0 96px;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.85);font-size:14px">重拍</div><div class="go" style="flex:1;height:46px;margin:0;border-radius:23px;line-height:46px;text-align:center;padding:0;font-size:15px">带进导入页</div></div>',lite)
    s4=cell('④ 识别结果（不一致格标黄）',res(False))
    s5=cell('⑤ 直达销项发票导入页',P(hdr('销项发票导入')+'<div class="glass lst" style="padding:6px 14px 10px"><div class=rr><span class=a>发票号</span><span class=b>FAKE_0042</span></div><div class=rr><span class=a>购方</span><span class=b>FAKE_华澳</span></div><div class="rr bad"><span class=a>金额</span><span class=b></span></div><div class="rr bad"><span class=a>税率</span><span class=b></span></div><div class=rr><span class=a>开票日</span><span class=b>10-12</span></div></div><div style="margin:12px"><span class="pill n">已带入 3 项</span></div>'))
    s6=cell('⑥ .lite 识别结果',res(True))
    out2(D1,'张三-拍单据流程','张三 · 拍单据流程','学支付宝「拍资产」：入口放输入框旁；标黄格＝规则值与 AI 读法不一致，必须人看；带进导入页后仍走原导入确认',[[s1,s2,s3],[s4,s5,s6]])
    # 历史会话
    def hist_item(q,t): return '<div class=hl><div class=m><div class=q>%s</div><div class=tm>%s</div></div></div>'%(q,t)
    def lst(lite=False,swipe=False,dlg=False):
        g1=''.join([hist_item('三级螺纹 25 还剩几吨','09:41'),hist_item('FAKE_华澳 这周能提哪些货','08:20')])
        if swipe: g1='<div class=swp>'+hist_item('三级螺纹 25 还剩几吨','09:41').replace('<div class=hl>','<div class=hl style="margin-right:76px">',1)+'<span class=del>删除</span></div>'+hist_item('FAKE_华澳 这周能提哪些货','08:20')
        g2=hist_item('FAKE_恒基 欠款多少','昨天 16:20')
        g3=hist_item('本月毛利多少','10-08')+hist_item('FAKE_批次 0905 入库差几吨','09-30')
        body=hdr('历史记录')+'<div class=gh>今天</div><div class="glass lst">%s</div><div class=gh>昨天</div><div class="glass lst">%s</div><div class=gh>更早</div><div class="glass lst">%s</div>'%(g1,g2,g3)
        if dlg: body+='<div class=scrim></div><div class=dlg><b>删除这条对话</b><div class=bs><div>取消</div><div class=dg>删除</div></div></div>'
        return P(body,lite)
    h1=cell('① 入口：同一行「历史记录」＋「新对话」',P(top('问 AI')+'<div class=hrow><span class=hpill style="margin:0">历史记录</span><span class=nc>新对话</span></div><div class=chat><div class=bub>三级螺纹 25 还剩几吨</div><div class=ac>三级螺纹 25 现存 86.4 吨。</div></div>'+inputbar(True)+qa(['提计划','查库存','拍单据','应收'])+'<div class=ai-f>内容由AI生成</div>'))
    h2=cell('② 历史列表',lst())
    h3=cell('③ 左滑露出删除',lst(swipe=True))
    h4=cell('④ 删除二次确认',lst(dlg=True))
    h5=cell('⑤ 空状态',P(hdr('历史记录')+'<div class=emp>暂无历史对话</div>'))
    old_ans='<div class="ac old vbar"><div class=stamp>昨天 16:20</div>FAKE_恒基 欠款 3,562,000 元。</div>'
    h6=cell('⑥ 旧会话 A：时间戳＋日期分隔',P(hdr('历史记录')+'<div class=chat><div class=bub>FAKE_恒基 欠款多少</div>'+old_ans+'<div class=sepd><span>今天 09:41</span></div><div class=bub>现在呢</div><div class=ac>FAKE_恒基 欠款 3,128,000 元。</div></div>'+inputbar(True)+'<div class=ai-f>内容由AI生成</div>'))
    old_b='<div class="ac old"><span class=clk></span>FAKE_恒基 欠款 3,562,000 元。</div>'
    h7=cell('⑦ 旧会话 B：时钟标记＋整体减淡',P(hdr('历史记录')+'<div class=chat><div class=bub>FAKE_恒基 欠款多少</div>'+old_b+'<div class=bub>现在呢</div><div class=ac>FAKE_恒基 欠款 3,128,000 元。</div></div>'+inputbar(True)+'<div class=ai-f>内容由AI生成</div>'))
    h8=cell('⑧ .lite 列表',lst(True))
    h9=cell('⑨ .lite 旧会话 A',P(hdr('历史记录')+'<div class=chat><div class=bub>FAKE_恒基 欠款多少</div>'+old_ans+'<div class=sepd><span>今天 09:41</span></div></div>'+inputbar(True)+'<div class=ai-f>内容由AI生成</div>',True))
    out2(D2,'历史会话','「问 AI」历史会话','学支付宝「阿宝」页顶部「历史记录」小胶囊；入口与张一统一；A/B 为旧回答的轻量状态标记两版',[[h1,h2,h3],[h4,h5,h6],[h7,h8,h9]])
build()
