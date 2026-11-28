# -*- coding: utf-8 -*-
from lib import *
CSS7='''<style>.dev .ph{height:700px!important}
.bsh{position:absolute;left:0;right:0;bottom:0;border-radius:28px 28px 0 0;padding:10px 16px 18px;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(246,244,240,.74));backdrop-filter:blur(28px);border-top:1px solid rgba(255,255,255,.9);box-shadow:0 -10px 30px rgba(60,66,72,.14)}
.bsh .gr{width:36px;height:4px;border-radius:2px;background:rgba(70,76,82,.25);margin:0 auto 10px}
.bsh .t{font-size:16px;font-weight:600}
.dim7{position:absolute;inset:0;background:rgba(40,44,48,.22);border-radius:42px}
.ab{height:46px;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;margin-top:12px;color:#fff;background:linear-gradient(180deg,#5D656C,#43494F);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.ab.off{opacity:.4}.ab.dg{background:linear-gradient(180deg,#9A5A4D,#7C4338)}
.er{margin-top:8px;padding:9px 12px;border-radius:12px;background:rgba(143,79,67,.14);color:#8F4F43;font-size:13px}
.ok7{margin-top:8px;padding:9px 12px;border-radius:12px;background:rgba(111,140,123,.20);color:#3E5A4A;font-size:13px}
.ph7{color:#8A8D92}.mrow7{display:flex;align-items:center;min-height:50px;padding:0 4px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:14px}.mrow7:last-child{border:0}.mrow7 .a{flex:1}.mrow7 .ar{color:#80848A}
.lst{padding:0 12px}.it{padding:11px 14px;margin-top:8px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,66,72,.08)}
.it .t1{display:flex;align-items:center;font-size:14px;font-weight:600}.it .t1 .pill{margin-left:auto}.it .t2{font-size:12px;color:#5F6368;margin-top:5px}
.bt{height:30px;border-radius:15px;padding:0 14px;display:inline-flex;align-items:center;font-size:13px;font-weight:600;color:#25272A;background:rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 1px 4px rgba(60,66,72,.14)}
.bt.off{opacity:.4}.cells .n{font-size:20px}.sk{font-size:12px;color:#43464A;padding:6px 0;border-bottom:.5px solid rgba(60,66,72,.1)}.sk b{color:#8F4F43;font-weight:600}.sk:last-child{border:0}
</style>'''
def P(title,inner,back=True): return ph(title,CSS7+inner,'',back)
def sheet(t,inner,btn=None,off=False,dg=False):
    return '<div class=dim7></div><div class=bsh><div class=gr></div><div class=t>%s</div>%s%s</div>'%(t,inner,('<div class="ab%s%s">%s</div>'%(' off' if off else '',' dg' if dg else '',btn)) if btn else '')
def inp(v,ph_=False): return '<div class=inp><span class="%s">%s</span></div>'%('ph7' if ph_ else '',v)
rsn=inp('原因',True)
def pl(code,cust,st,sub,pillc=''): return '<div class=it><div class=t1>%s<span class="pill %s">%s</span></div><div class=t2>%s</div></div>'%(code,pillc,st,sub)
# ---- 1 入口
_R=os.path.abspath('../../../../miniprogram/images/tab');_T=os.path.abspath('../tab图标')
_ic={'看板':_R+'/board%s.png','出入库':_T+'/inout%s.png','流水':_R+'/list%s.png','我的':_R+'/mine%s.png'}
def tab_img(on): return '<style>.tb img{width:26px;height:26px;display:block}</style><div class=tb>'+''.join('<div class="%s"><img src="file://%s">%s</div>'%('on' if t==on else '',_ic[t]%('-on' if t==on else ''),t) for t in ['看板','流水','我的'])+'</div>'
def ucard(): return '<div class="glass tint" style="margin:4px 12px 0"><div style="display:flex;justify-content:space-between;font-size:12px;color:rgba(255,255,255,.78)"><span></span><span class=pill style="background:rgba(255,255,255,.22);color:#fff">运维</span></div><div style="display:flex;align-items:center;gap:12px;margin-top:6px"><div style="width:44px;height:44px;border-radius:22px;background:rgba(255,255,255,.26);display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:600">F</div><div><div style="font-size:12px;opacity:.9">山晋国贸</div><div style="font-size:21px;font-weight:600">FAKE_用户</div></div></div><div style="display:flex;justify-content:space-between;font-size:12px;margin-top:10px;color:rgba(255,255,255,.78)"><span>FAKE_手机号</span><span>账号资料 ›</span></div></div>'
def tg(items): return '<div class=glass style="display:flex;flex-wrap:wrap;padding:8px 2px">'+''.join('<div style="width:25%%;text-align:center;padding:6px 0"><div style="width:44px;height:44px;border-radius:13px;margin:0 auto;background:rgba(118,112,104,.10)"></div><div style="font-size:12px;margin-top:4px">%s</div></div>'%t for t in items)+'</div>'
rq='<div style="display:flex;gap:10px;margin:10px 12px 0"><div class=glass style="flex:1;margin:0;padding:10px 14px"><div style="font-size:26px;font-weight:600">3</div><div style="font-size:12px;color:#5F6368">人在等</div></div><div class=glass style="flex:1;margin:0;padding:10px 14px"><div style="font-size:26px;font-weight:600">5</div><div style="font-size:12px;color:#5F6368">张在等</div></div></div>'
def mine(extra): return ph('我的',ucard()+'<div class=sec style="padding:10px 16px 0">业务工具</div>'+rq+tg(['单号自检','AI 使用统计','封账关闭','我的申请'])+'<div class=glass><div class=row2><div class=a><div class=b>设置</div></div></div></div>'+extra,tab_img('我的'))
setting=mine('<div class=glass><div class=row2><div class=a><div class=b>我的最近操作</div></div><span class=arr style="color:#80848A">›</span></div></div>')
sets=P('设置','<div class=glass style="margin-top:4px">'+''.join('<div class=mrow7><div class=a>%s</div><span class=ar>›</span></div>'%x for x in ['单号自检','AI 使用统计','封账关闭'])+'</div><div class=glass><div class=sec>修数据</div>'+''.join('<div class=mrow7><div class=a>%s</div><span class=ar>›</span></div>'%x for x in ['修计划状态','客户名合并','转交归属','手机号重新验证'])+'</div>')
out('运维 · 入口','「我的」页：所有岗位多一行「我的最近操作」；运维设置半屏的运维区多一组「修数据」四行。',G(cell('我的页 · 运维视角（其他岗位同位置多这一行）',setting),cell('设置半屏 · 运维区',sets)),'运维乙档-1入口',2,860)
# ---- 2 修计划状态
lst=P('修计划状态','<div class=lst>'+pl('P20261004-018','','出单中','Φ16 × 12m　32.500 吨','')+pl('P20261003-011','','已锁','Φ20 × 9m　18.200 吨','n')+pl('P20261002-007','','待审批','Φ12 × 12m　9.800 吨','am')+pl('P20260930-004','','待核库存','Φ25 × 9m　41.000 吨','n')+'</div>')
def rep(code,cs,how,sub,btn,off=False,err=''):
    return P('修计划状态','<div class=lst>'+pl(code,'',cs,sub)+'</div>'+sheet(code,'<div class=sec style="margin-top:10px">修好后</div>'+how+rsn+err,btn,off))
s1=rep('P20261004-018','出单中','<div class=inp><b>清掉出单中标记</b><span class="pill n">状态不变</span></div>','Φ16 × 12m　32.500 吨','确定修复',True)
s2=rep('P20261003-011','已锁','<div class=inp><b>放回已锁</b><span class="pill">已锁</span></div>','Φ20 × 9m　18.200 吨','确定修复',True)
s3=rep('P20261002-007','待审批','<div class=inp><b>退回待审批</b><span class="pill">待审批</span></div>','Φ12 × 12m　9.800 吨','确定修复',True)
r1=P('修计划状态','<div class=lst>'+pl('P20261001-003','','出单中','Φ16 × 12m　22.000 吨')+'</div>'+sheet('P20261001-003','<div class=er>还有 2 张没作废的提货单，先作废再修</div>',None))
r2=P('修计划状态','<div class=lst>'+pl('P20260930-004','','待核库存','Φ25 × 9m　41.000 吨')+'</div>'+sheet('P20260930-004','<div class=er>批后核库存挂起中，走运维核实</div>',None))
r3=P('修计划状态','<div class=lst>'+pl('P20261003-012','','已锁','Φ20 × 9m　6.000 吨','n')+'</div>'+sheet('P20261003-012','<div class=er>这张计划状态正常，没有可修的</div>',None))
f1=rep('P20261004-018','出单中','<div class=inp><b>清掉出单中标记</b><span class="pill n">状态不变</span></div>','Φ16 × 12m　32.500 吨','确定修复',False,'<div class=er>写一句原因</div>')
ok=P('修计划状态','<div class=lst>'+pl('P20261004-018','','出单中','Φ16 × 12m　32.500 吨','')+'</div><div class=lst><div class=ok7>已修复，留痕已记</div></div>')
out('运维 · 修计划状态','列表看卡住的计划；点一张，半屏里只显示服务端算出的唯一去向，不能选。不能修时只给原因，没有按钮。原因必填。',G(cell('卡住列表',lst),cell('去向 · 清出单中标记',s1),cell('去向 · 放回已锁',s2))+G(cell('去向 · 退回待审批',s3),cell('不能修 · 有未作废提货单',r1),cell('不能修 · 核库存挂起',r2))+G(cell('不能修 · 状态正常',r3),cell('没写原因',f1),cell('修好之后',ok)),'运维乙档-2修计划状态',3,2420)
# ---- 3 客户名合并
def mg(extra,btn,off=True,err=''):
    return P('客户名合并','<div class=lst><div class=cap>原名</div>'+extra[0]+'<div class=cap>合并到</div>'+extra[1]+extra[2]+rsn+err+'<div class="ab%s">%s</div></div>'%(' off' if off else '',btn))
m0=mg((inp('选两个名字',True),inp('目标名称',True),''),'先看影响',True)
pv=P('客户名合并','<div class=lst><div class=cap>原名</div>'+inp('太原宏远建材')+'<div class=cap>合并到</div>'+inp('太原市宏远建材有限公司')+'<div class=glass style="margin:10px 0 0">'+cells(('将改出库单','7',0),('将改计划','3',0),('跳过','2',1))+'</div><div class=glass style="margin:8px 0 0"><div class=sec>跳过</div><div class=sk>CK20260928-014　已销售结算</div><div class=sk>P20261001-003　客户自己提的</div></div>'+rsn+'<div class="ab off">确定合并</div></div>')
pv2=P('客户名合并','<div class=lst><div class=cap>原名</div>'+inp('太原宏远建材')+'<div class=cap>合并到</div>'+inp('太原市宏远建材有限公司')+'<div class=glass style="margin:10px 0 0">'+cells(('将改出库单','7',0),('将改计划','3',0),('跳过','2',1))+'</div>'+inp('名称写错，统一成全称')+'<div class="ab dg">确定合并 10 条</div></div>')
e1=mg((inp('太原宏远建材'),inp('太原宏远建材'),''),'先看影响',True,'<div class=er>两个名字一样，不用合并</div>')
e2=mg((inp('太原宏远建材'),inp('山晋国贸有限公司'),''),'先看影响',True,'<div class=er>「山晋国贸有限公司」是注册过的客户公司名，不能合并掉</div>')
done=P('客户名合并','<div class=lst><div class=glass style="margin:10px 0 0">'+cells(('已改出库单','6',0),('已改计划','3',0),('跳过','2',1))+'</div><div class=glass style="margin:8px 0 0"><div class=sec>合并过程中又变了</div><div class=sk>CK20261004-021　已作废，没改</div></div><div class=ok7>已合并，留痕已记</div></div>')
out('运维 · 客户名合并','先填两个名字、点「先看影响」，列出会改的出库单和计划、会跳过的和原因；再写原因、确定。名字长度超 60、名字是注册客户公司名都会拒。',G(cell('刚进来',m0),cell('先看影响 · 预览',pv),cell('确定前',pv2))+G(cell('拒 · 名字一样',e1),cell('拒 · 注册客户名',e2),cell('做完 · 含中途变动',done)),'运维乙档-3客户名合并',3,1650)
# ---- 4 转交归属
def tr(a,b,body='',btn='先看影响',off=True,err=''):
    return P('转交归属','<div class=lst><div class=cap>离职业务经理</div>'+a+'<div class=cap>接手人</div>'+b+body+err+'<div class="ab%s">%s</div></div>'%(' off' if off else '',btn))
t0=tr(inp('选离职的业务经理',True),inp('选同单位在职业务经理',True))
tp=P('转交归属','<div class=lst><div class=cap>离职业务经理</div>'+inp('一分公司 · 张三')+'<div class=cap>接手人</div>'+inp('一分公司 · 李四')+'<div class=glass style="margin:10px 0 0">'+cells(('转出库单','12',0),('转计划','5',0))+'</div>'+rsn+'<div class="ab off">确定转交</div></div>')
tp2=P('转交归属','<div class=lst><div class=cap>离职业务经理</div>'+inp('一分公司 · 张三')+'<div class=cap>接手人</div>'+inp('一分公司 · 李四')+'<div class=glass style="margin:10px 0 0">'+cells(('转出库单','12',0),('转计划','5',0))+'</div>'+inp('张三离职，客户交李四')+'<div class="ab dg">确定转交 17 条</div></div>')
te1=tr(inp('一分公司 · 王五'),inp('一分公司 · 李四'),'','先看影响',True,'<div class=er>原业务经理还在职，走人员交接</div>')
te2=tr(inp('一分公司 · 张三'),inp('二分公司 · 赵六'),'','先看影响',True,'<div class=er>接手人要选同单位的业务经理</div>')
tok=P('转交归属','<div class=lst><div class=glass style="margin:10px 0 0">'+cells(('已转出库单','11',0),('已转计划','5',0))+'</div><div class=glass style="margin:8px 0 0"><div class=sec>转交过程中又变了</div><div class=sk>CK20261004-019　已封账，没转</div></div><div class=ok7>已转交，留痕已记</div></div>')
out('运维 · 转交归属','离职业务经理名下的出库单和计划，整批转给同单位在职业务经理。已封账、已作废、已退回的不动。原因必填。',G(cell('刚进来',t0),cell('先看影响 · 预览',tp),cell('确定前',tp2))+G(cell('拒 · 原人还在职',te1),cell('拒 · 跨单位',te2),cell('做完 · 含中途变动',tok)),'运维乙档-4转交归属',3,1650)
# ---- 5 最近操作
def op(l,c,t,st,btn=None,sub=''):
    return '<div class=it><div class=t1>%s<span class="pill %s">%s</span></div><div class=t2>%s　%s</div>%s</div>'%(l,'g' if btn else 'n',st,c,t,('<div style="margin-top:8px"><span class=bt>%s</span></div>'%btn) if btn else '')
rl=P('我的最近操作','<div class=lst>'+op('确认实发','CK20261004-021','今天 15:20','可撤销','撤销确认')+op('申请作废','CK20261004-017','今天 11:08','等领导批','撤回申请')+op('销售结算','CK20261003-009','10-03 17:42','可撤销','撤销销售结算')+op('采购结算','CG20261002-004','10-02 09:30','可撤销','申请撤销结算')+op('批准作废','CK20261001-012','10-01 14:15','已不能撤')+op('批量销售结算','','09-30 16:50','已不能撤')+'</div>')
rl2=P('我的最近操作','<div class=lst>'+op('申请作废','CK20261001-005','10-04 08:55','已批准','申请恢复作废')+op('批准作废','CK20261001-012','10-01 14:15','申请恢复作废','申请恢复作废')+'</div>')
re=P('我的最近操作','<div class=glass style="margin-top:8px"><div class=row2 style="justify-content:center;color:#5F6368">近 7 天没有操作</div></div>')
out('运维 · 我的最近操作','所有岗位自己看：近 7 天做过的、能撤的给按钮，点了跳到原来的撤销入口，不新增直接撤销。已不能撤的只显示状态。',G(cell('近 7 天列表',rl),cell('申请类 · 恢复作废',rl2),cell('没有操作',re)),'运维乙档-5我的最近操作',3,860)
# ---- 6 手机号重新验证
def acc(w,role,st,pc,btn=True):
    return '<div class=it><div class=t1>%s<span class="pill %s">%s</span></div><div class=t2>%s</div>%s</div>'%(w,pc,st,role,('<div style="margin-top:8px"><span class=bt>要求重新验证</span></div>') if btn else '')
pl6=P('手机号重新验证','<div class=lst>'+acc('一分公司 · 李四','业务经理','手动放行','n')+acc('二分公司 · 赵六','库管','未验证','')+acc('一分公司 · 孙七','采购','等重新验证','am',False)+acc('三分公司 · 周八','业务经理','已验证','g')+'</div>')
ps=P('手机号重新验证','<div class=lst>'+acc('一分公司 · 李四','业务经理','手动放行','n',False)+'</div>'+sheet('一分公司 · 李四',rsn,'确定要求',True))
pe=P('手机号重新验证','<div class=lst>'+acc('一分公司 · 李四','业务经理','手动放行','n',False)+'</div>'+sheet('一分公司 · 李四',rsn+'<div class=er>写一句原因</div>','确定要求',True))
out('运维 · 手机号重新验证','只列要处理的账号，不显示手机号。点「要求重新验证」要写原因；已在等的账号没有按钮。',G(cell('账号列表',pl6),cell('要求重新验证',ps),cell('没写原因',pe)),'运维乙档-6手机号重新验证',3,860)
