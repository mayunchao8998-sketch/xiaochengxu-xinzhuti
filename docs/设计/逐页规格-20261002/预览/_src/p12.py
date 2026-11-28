# -*- coding: utf-8 -*-
from common import *
TABS=[('▦','看板'),('▤','计划'),('≡','流水'),('☺','我的')]
TOPS=[('▦','看板'),('✚','入库'),('≡','流水'),('☺','我的')]
BTABS=[('▦','看板'),('▤','结算'),('≡','流水'),('☺','我的')]
def ucard(unit='晋城分公司',name='张某某',role='业务经理',ph='138****5521'): return uc(unit,name,role,ph)+'<div style="height:10px"></div>'
def wcard(cls,dot,title,cnt,body): return '<div class="wc %s"><div class="h"><span class="dot %s" style="margin:0"></span>%s<span class="c">%s</span></div><div class="b">%s</div></div>'%(cls,dot,title,cnt,body)
def todo():
    c1=wcard('n','d-g','其他环节待办','1 笔','<b>JH-0925</b>等领导审批<br>已等 1 天')
    c2=wcard('w','d-w','待你补车牌','1 笔','<b>JH-0928</b>已等 2 天<br>补完即可进入出库')
    c3=wcard('e','d-e','待你确认价格','2 笔','<b>JH-0930</b>已等 5 天<br>价格有变，确认后锁价')
    return '<div class="sec" style="display:flex">我的待办<span style="margin-left:auto;font-weight:500">3 笔 · 最长 5 天</span></div><div class="wal" style="height:262px"><div style="position:absolute;left:0;right:0;top:0">'+c1+'</div><div style="position:absolute;left:0;right:0;top:52px">'+c2+'</div><div style="position:absolute;left:0;right:0;top:104px">'+c3+'</div></div>'
P={'我的申请':'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
'提货计划':'<path d="M2 7h12v9H2zM14 10h4l3 3v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
'价格':'<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
'报表':'<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
'开发票':'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
'结算':'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
'核销':'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
'导出':'<path d="M12 3v12M8 7l4-4 4 4"/><path d="M4 14v6h16v-6"/>',
'单号自检':'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M8.5 11l2 2 3-4"/>',
'AI 使用统计':'<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
'封账关闭':'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'}
def icon(t): return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7C756A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="margin-top:11px">%s</svg>'%P[t]
def grid(items):
    h='<div class="card2" style="background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28));padding:10px 4px;display:flex;flex-wrap:wrap">'
    for i,(t,s,d) in enumerate(items):
        h+='<div style="width:25%;text-align:center;padding:6px 0;position:relative"><div class="ib" style="width:44px;height:44px;border-radius:13px;margin:0 auto">'+icon(t)+'</div><div style="font-size:13px;margin-top:4px">%s</div><div style="font-size:11px;color:var(--ink3);height:14px">%s</div>%s</div>'%(t,s,'<span class="dot d-e" style="position:absolute;top:4px;right:16px;margin:0"></span>' if d else '')
    return h+'</div>'
def setrow(): return '<div class="card2" style="background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,.28))"><div class="ln" style="min-height:48px;padding:0 16px"><b style="font-weight:600">设置</b></div></div>'
ITEMS=[('我的申请','2 条在批',True),('提货计划','',False),('价格','',False),('报表','',False),('开发票','1 条在批',False),('结算','',False),('核销','',False),('导出','',False)]
def f_main(cls):
    t='<div class="pg" style="padding-top:2px"><div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+ucard('晋城分公司','张某某','业务经理')+todo()+'<div class="sec">业务工具</div>'+grid(ITEMS)+setrow()+'</div>'+tabbar(TABS,3)
    lg=None
    if not cls: t+=mk(1,196,244)+mk(2,342,560)+mk(3,342,740); lg=['待办＝Apple 钱包式卡栈：大圆角着色渐变＋玻璃高光，层叠露出上沿，点开展开最前一张；最前一张＝待你确认（out 点呼吸）','宫格一块 G2 容器，图标线描浅灰底；红点沿用，「N 条在批」文字并存','设置一行 G2，开弹层不带›']
    return frame(cls,'我的 · 业务经理（分公司单位行）· '+('正常态' if not cls else '.lite 降级态'),t,lg)
def f_ops():
    rq='<div style="display:flex;gap:10px;margin-bottom:10px">'+''.join('<div class="gn" style="flex:1;border-radius:16px;padding:12px 14px;position:relative"><div style="font-size:26px;font-weight:600">%s</div><div style="font-size:12px;color:var(--ink3)">%s</div>%s</div>'%x for x in [('3','人在等','<span class="dot d-e" style="position:absolute;top:12px;right:12px;margin:0"></span>'),('5','张在等','')])+'</div>'
    t='<div class="pg" style="padding-top:2px"><div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+ucard('山晋国贸','马某某','运维','150****3388')+'<div class="sec">业务工具</div>'+rq+grid([('单号自检','',False),('AI 使用统计','',False),('封账关闭','',False),('我的申请','',False)])+setrow()+'</div>'+tabbar(TOPS,3)+mk(1,342,215)
    return frame('','我的 · 运维视角（两块大数＋宫格）',t,['运维两块大数：普通浅底小格，数字 tabular-nums，红点 N>0 才出'])
def f_buyer():
    rows=''.join('<div style="padding:10px 4px;border-bottom:1px solid var(--line)"><div style="display:flex"><b>%s</b><b style="margin-left:auto">%s 吨</b></div><div style="font-size:12px;color:var(--ink3)">%s</div></div>'%x for x in [('RK-0918','6.200','HRB400E Φ18 · 10-01'),('RK-0915','9.800','HRB400E Φ25 · 09-30')])
    t='<div class="pg" style="padding-top:2px"><div class="lt" style="padding-bottom:2px"><h1>我的</h1></div>'+ucard('采购科','赵某某','物采','137****2096')+'<div class="card2 c3 ge"><div class="ln" style="padding:12px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div><div class="sec" style="display:flex">我的待办<span style="margin-left:auto;font-weight:500"></span></div><div class="card2 c3 ge"><div class="ln" style="padding:12px 16px"><span class="dot d-e"></span><b style="font-weight:600">没加载出来，点此重试</b></div></div><div class="sec">最近入库</div>'+rows+'<div style="color:var(--ink-g);font-weight:600;padding:10px 4px">查看全部 ›</div></div>'+tabbar(BTABS,3)+mk(1,342,215)+mk(2,342,330)
    return frame('','我的 · 物采（科室单位行；出错 / 最近入库裸行）',t,['读取失败：行淡染＋圆点，不显示「暂无待办」/0；本月经手取不到整块不出','最近入库裸行不套卡，查看全部次文字'])
def f_set():
    def r(t,a=True,c=''): return '<div class="row" style="min-height:48px"><span class="v" style="%s">%s</span>%s</div>'%(c,t,'<span class="a">›</span>' if a else '')
    sw=''.join('<div class="row" style="min-height:48px"><span class="dot %s" style="margin:0 8px 0 0"></span><span class="v" style="flex:1">%s<span style="color:var(--ink3);font-size:12px"> %s</span></span>%s</div>'%(d,n,tb,'<span class="tag">当前</span>' if d=='d-i' else '') for d,n,tb in [('d-i','运维','看板·入库·流水·我的'),('d-g','业务经理','看板·计划·流水·我的'),('d-g','客户','现货·提计划·我的计划')])
    g='<div class="grp" style="margin-bottom:10px">'+r('单号自检')+r('AI 使用统计')+r('封账关闭')+'</div><div style="font-size:12px;color:var(--ink4);padding:0 4px 6px">切换页签视图</div><div class="grp">'+sw+'</div><div style="text-align:center;color:var(--out);font-weight:600;padding:14px">退出登录</div>'
    t='<div class="pg" style="padding-top:2px"><div class="lt"><h1>我的</h1></div>'+ucard('山晋国贸','马某某','运维','150****3388')+'</div><div class="mask"></div><div class="sheet" style="height:560px"><div class="sh-hd">设置<i>✕</i></div><div style="padding:16px">'+g+'</div></div>'+mk(1,330,470)
    return frame('','我的 · 设置半屏（sheet 档，运维区＋切换视图）',t,['切换视图选中：琥珀描边删，改左 8px 点＋「当前」小标，不整块染色；退出登录居中 out 文字'])
def f_seal():
    rows=''.join('<div style="padding:9px 4px;border-bottom:1px solid var(--line);display:flex"><span>%s</span><span style="color:var(--ink3);margin-left:8px;font-size:12px">%s</span><b style="margin-left:auto">%s</b></div>'%x for x in [('RK-0801','08-01 · 山西某某','6.2 吨'),('CK-0803','08-03 · 晋城某某','9.8 吨')])
    g='<div class="grp" style="margin-bottom:10px"><div class="row focus" style="min-height:56px"><span class="v ph2">请输入关闭原因</span></div></div>'+rows+'<div class="btn dg" style="margin-top:14px">关闭这 2 笔</div><div class="tint-e" style="border-radius:10px;padding:8px 12px;margin-top:10px;font-size:13px"><span class="dot d-e"></span>结果未明，请刷新核对</div>'
    t='<div class="pg" style="padding-top:2px"><div class="lt"><h1>我的</h1></div>'+ucard('山晋国贸','马某某','运维','150****3388')+'</div><div class="mask"></div><div class="sheet" style="height:560px"><div class="sh-hd">封账关闭<i>✕</i></div><div style="padding:16px">'+g+'</div></div>'+mk(1,330,560)
    return frame('','我的 · 封账关闭半屏（破坏性批量动作）',t,['保持「原因先填、数字写按钮、逐笔列出」三条；危险主按钮 #8F4F43 系；结果未明不重复提交'])
write('12-我的页',[f_main(''),f_main('lite'),f_ops(),f_buyer(),f_set(),f_seal()])
