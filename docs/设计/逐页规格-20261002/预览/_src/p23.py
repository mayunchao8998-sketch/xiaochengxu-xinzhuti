# -*- coding: utf-8 -*-
# 23 aiask / profit / inventory / import 无图页补画（V2 换肤，字段与 wxml 一致）。数据均为合成。
from common import *
import common
from p22 import *
common.CSS+='''
.bub{max-width:78%;padding:11px 14px;border-radius:20px;font-size:15px;line-height:1.5}
.bub.me{margin-left:auto;background:linear-gradient(180deg,rgba(98,128,112,.92),rgba(62,92,76,.94));color:#fff;border-bottom-right-radius:6px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
.bub.ai{background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.34));border:1px solid rgba(255,255,255,.7);border-bottom-left-radius:6px;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 6px 16px rgba(30,36,40,.08)}
.lite .bub.me{background:#46594E;box-shadow:none}.lite .bub.ai{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none}
.inbar{position:absolute;left:12px;right:12px;bottom:14px;height:52px;border-radius:26px;display:flex;align-items:center;padding:0 8px 0 18px;gap:8px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.30));border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 8px 22px rgba(30,36,40,.12);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);color:var(--ink4);font-size:15px}
.lite .inbar{background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;backdrop-filter:none}
.inbar .go{margin-left:auto;width:38px;height:38px;border-radius:19px;background:linear-gradient(180deg,#6F8A7B,#46594E);color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px}
.qc{display:flex;gap:10px;align-items:center;padding:13px 14px}.qc+.qc{border-top:1px solid var(--line)}.qc .a{margin-left:auto;color:var(--ink4)}
.big{padding:6px 16px 14px}.big .l{font-size:12px;color:var(--ink3);font-weight:600}.big .v{font-size:34px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.5px}.big .v u{font-size:15px;color:var(--ink3);text-decoration:none;margin-left:4px;font-weight:500}
.sr{display:flex;align-items:center;height:42px;border-radius:21px;padding:0 16px;margin-bottom:10px;color:var(--ink4);font-size:15px;background:rgba(60,66,72,.07);box-shadow:inset 0 1px 3px rgba(40,44,48,.14)}
.lite .sr{background:#F3F0EB;box-shadow:none;border:1px solid #D9D5CC}
.sp{display:flex;align-items:center;padding:11px 14px;gap:10px;border-top:1px solid var(--line)}.sp:first-child{border-top:0}.sp .n{flex:1;font-size:15px;font-weight:600}.sp .n small{display:block;font-size:12px;color:var(--ink3);font-weight:500;margin-top:1px;font-variant-numeric:tabular-nums}
'''
BK=lambda t='‹ AI 助手':t
def tb(): return tabbar([('▦','看板'),('✚','入库'),('≡','流水'),('☺','我的')],3)
ERR=lambda t,k='ge': '<div class="card2 %s" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot d-e"></span><b style="font-weight:600">%s</b></div></div>'%(k,t)
INB=lambda ph='发消息问我…',off=False: '<div class="inbar"%s>%s<span class="go"%s>↑</span></div>'%(' style="opacity:.55"' if off else '',ph,' style="opacity:.5"' if off else '')
def qchips(on=True): return '<div style="display:flex;gap:8px;margin:2px 0 10px">'+''.join(gc(x) for x in ['本周经营','今日库存','今日到货'])+'</div>'
# ---------- aiask ----------
def A_welcome(cls=''):
    q=''.join('<div class="qc"><span class="dot d-i" style="margin:0"></span><div><b style="font-weight:600;font-size:15px">%s</b><div style="font-size:12px;color:var(--ink3)">%s</div></div><span class="a">›</span></div>'%x for x in [('本周经营','进货、销售和毛利'),('今日库存','各规格在库吨数'),('今日到货','今天到了几车、多少吨')])
    mascot='<div style="display:flex;justify-content:center;padding:18px 0 10px"><div class="ib" style="width:84px;height:84px;border-radius:28px;display:flex;align-items:center;justify-content:center;font-size:34px;color:var(--ink-g)">✦</div></div><div style="text-align:center;font-size:22px;font-weight:700;margin-bottom:16px">我是山晋国贸智能体</div>'
    sg='<div class="grp" style="margin-top:12px">'+bn(rig(42),'山晋智能体建议','','<span class="tag w" style="margin:0">3 待我决定</span>›')+'</div>'
    t=pg(mascot+card(q,'padding:0')+sg,back=BK())+INB()
    if not cls: t+=mk(1,350,200)+mk(2,350,520)+mk(3,350,740)
    lg=None if cls else ['欢迎态：一枚玻璃图标＋标题＋三条推荐问题（名称与副标题照 ai/index.js:818-820 原文，随角色变）','主动建议入口：问答下方一行玻璃入口，跳进山晋智能体建议列表（手册 01 要求）；名称领导／物采／库管／运维「山晋智能体建议」，业务经理／客户「AI建议」；带「N 待我决定」类计数','输入条＝悬浮玻璃胶囊，右圆形发送键']
    return frame(cls,'AI 助手 · 欢迎态'+('' if not cls else ' · .lite 降级态'),t,lg)
def A_chat():
    c=card(nq(('在库合计','186.420','吨'),('库存占用','¥ 56.8','万')),'padding:14px 16px;margin-top:8px')
    t=pg('<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><span class="newc" style="font-size:14px;color:var(--ink-g);font-weight:600">新对话</span></div>'+qchips()+'<div class="bub me">今日库存</div><div style="height:12px"></div><div class="bub ai" style="max-width:92%">'+'今日库存如下。'+c+'<div style="font-size:12px;color:var(--ink3);margin-top:8px">查了：今日库存</div></div><div style="display:flex;gap:18px;margin:10px 6px;font-size:13px;color:var(--ink3);font-weight:600"><span>复制</span><span>重答</span><span>有用</span></div>',back=BK())
    t+=INB()+mk(1,350,130)+mk(2,350,230)+mk(3,350,520)
    return frame('','AI 助手 · 对话与答案',t,['快捷问题＝一行胶囊，「新对话」＝右上文字键；答案＝一个气泡内数格，来源「查了：…」；复制／重答／有用在最新一条下（aiask wxml:137-141）','用户气泡＝着色玻璃，AI 气泡＝无色玻璃；不再套第二层卡'])
def A_draft():
    def r(k,v,ph=False,a=False): return rowk(k,v,ph,a,kw=96)
    f='<div style="font-size:17px;font-weight:700;margin:2px 4px 8px">提货申请草稿</div>'+card(r('规格','HRB400E Φ25',a=True)+'<div class="rowk" style="padding:10px 16px">'+nq(('件','40'),('吨','0.980'),('单价','3,050'))+'</div>'+r('车牌','晋E12345')+r('司机','张师傅')+r('司机电话','138****5521')+r('司机证件号','',ph=True)+r('业务经理','李某某',a=True)+r('提货日期','10-06',a=True),'')+'<div style="display:flex;gap:8px;margin:10px 0">'+gc('＋ 再加一个规格')+gc('＋ 再加一车')+'</div><div style="font-size:12px;color:var(--ink3);text-align:center">AI 建议，需人工确认</div>'
    t=pg(f,back=BK())+dock('0.980 吨','','提交给业务经理')
    t+=mk(1,350,120)+mk(2,350,300)+mk(3,350,760)
    return frame('','AI 助手 · 草稿表单',t,['字段与线上草稿一致（aiask wxml:40-125）：规格、件／吨／单价、车牌、司机、司机电话、司机证件号、业务经理、提货日期；员工另有客户名称、项目名称、项目地点；＋再加一个规格／再加一车、删这车','提交＝悬浮坞主按钮「提交给业务经理」；末行「AI 建议，需人工确认」'])
def A_ok():
    t=pg('<div style="height:110px"></div><div style="text-align:center"><div style="font-size:22px;font-weight:700">已提交 · JH-1003-07</div><div style="font-size:15px;color:var(--ink3);margin-top:6px">等业务经理确认</div><div style="display:flex;justify-content:center;margin-top:20px"><div class="btn line" style="width:240px;height:44px">填错了？照这张再提一张</div></div></div>',back=BK())+mk(1,350,240)
    return frame('','AI 助手 · 已提交',t,['提交成功：原地换结果态，三行原文（aiask wxml:124-125）'])
def A_fail():
    t=pg('<div class="bub me">今日库存</div><div style="margin:10px 6px"><span class="tag e">重试</span></div>',back=BK())+INB()+mk(1,350,130)
    return frame('','AI 助手 · 失败',t,['失败：保留用户的问题，只出「重试」（aiask wxml:130），不编数字、不写 0'])
def A_quota():
    q='<div class="card2 gw" style="margin:4px 0 12px"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;line-height:1.4">今天的次数用完了，明天 0 点自动恢复。下面几个常用问题仍然可以点。</b></div></div>'
    t=pg(q+qchips(),back=BK())+INB('今天的次数用完了，明天 0 点恢复',True)+mk(1,350,120)
    return frame('','AI 助手 · 额度用完',t,['额度提示＝琥珀行（原文 aiask wxml:155）；常用问题仍可点，输入条降透明度、发送键禁用；剩 3 次以内另有「今天还能问 N 次」一行'])
def A_unk():
    t=pg('<div style="font-size:17px;font-weight:700;margin:2px 4px 8px">提货申请草稿</div>',back=BK())+'<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上，填的内容都还在</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'
    return frame('','AI 助手 · 结果未明（表单类）',t+mk(1,350,640),['提交草稿属表单类：共用层原文（api.js:298），多一句「填的内容都还在」'])
# ---------- profit（页名：出库定价） ----------
def P_main(cls=''):
    q=card('<div class="big"><div class="l">客户报价</div><div class="v">3,150<u>元/吨</u></div></div>'+rowk('规格','HRB400E Φ25',a=True)+rowk('吨数','40.000')+rowk('交货','自提　配送')+rowk('交货地区','晋城',a=True),'padding:0')
    ref=card(nq(('保本价','3,042','元/吨'),('参考区间','3,090–3,180','元/吨')),'padding:14px 16px')
    v='<div class="card2 dk hd2"><div class="k">这一单</div><div style="font-size:34px;font-weight:700;margin-top:6px;font-variant-numeric:tabular-nums">+4,320<span style="font-size:15px;margin-left:4px">元</span></div>'+mini(('每吨','+108'),('吨数','40.000'))+'<div style="margin-top:12px">'+nq(('保本价','3,042'),('实收（已扣运费）','3,150'),('毛利率','3.4%'),c=3)+'</div></div>'
    br=card(rowk('加权均价','2,992',kw=96)+rowk('压货成本','50',kw=96)+rowk('保本价','3,042',kw=96),'')+'<div style="padding:8px 4px 0">'+mini(('批数','3 批'),('平均压库','21 天'))+'</div>'
    bt=card(''.join('<div class="sp"><div class="n">%s<small>%s</small></div><div style="text-align:right"><b>%s</b><div style="font-size:12px;color:var(--ink3)">%s</div></div></div>'%x for x in [('09-25 · RK-0925','',' +108','+2,160'),('09-28 · RK-0928','','+96','+1,920')]),'padding:0')
    t=pg(h1('出库定价')+q+sec('参考')+ref+v+sec('保本价构成')+br+sec('分批列示')+bt,back='‹ 我的')
    if not cls: t+=mk(1,350,200)+mk(2,350,470)+mk(3,350,600)
    lg=None if cls else ['页名保持「出库定价」；客户报价＝页顶大数输入，其余字段与线上一致（profit wxml:12-110）','「这一单」＝深玻璃块：元总额大数，每吨／吨数一组数格，保本价／实收（已扣运费）／毛利率三格；','保本价构成、分批列示、其他规格分行；其他规格亏损的排前（「N 档亏损，已列前」）']
    return frame(cls,'出库定价 · 结果'+('' if not cls else ' · .lite 降级态'),t,lg)
def P_fail():
    return frame('','出库定价 · 读取失败',pg(h1('出库定价')+ERR('数据没加载出来：请求超时。下拉重试。')+'<div class="sk" style="height:120px"></div><div class="sk"></div>',back='‹ 我的')+mk(1,350,200),['读不到：句式取自 profit/index.js:119，不出盈亏数字、不写 0，保留已填报价'])
def P_empty():
    return frame('','出库定价 · 空态',pg(h1('出库定价')+exb('该规格无在库货物，或无可取进价，请另选规格。'),back='‹ 我的'),['空态原文 profit wxml:115；整个库为空时用 wxml:114「当前无在库货物，无法测算。」'])
# ---------- inventory ----------
def tbi(): return tabbar([('▦','看板'),('✚','入库'),('≡','流水'),('☺','我的')],0)
def I_main(cls=''):
    hero='<div class="card2 dk hd2"><div class="k">在库合计</div><div class="ti" style="font-size:34px;font-variant-numeric:tabular-nums">186.420 <span style="font-size:15px">吨</span></div><div style="margin-top:10px">'+mini(('库存占用','¥56.8 万'),('规格','6 个'))+'</div><div style="margin-top:8px;font-size:12px;opacity:.85">3 批缺少发货当日指导价，占用金额偏低　其中 2 批还没结算</div></div>'
    sr='<div class="sr">⌕　搜规格</div><div class="rk"><div class="btn line">对清单批量查</div><div class="btn line">导出现货图</div></div>'
    cap=card(nq(('可用额度','142.0','万元'),('已使用','31%','')),'padding:14px 16px')+'<div style="padding:8px 4px 0">'+mini(('已预付','200 万元'),('已用','62 万元'),('存货占用','¥56.8 万'))+'</div>'
    def sp(n,sub,w,tag=''): return '<div class="sp"><div class="n">%s%s<small>%s</small></div><b style="font-variant-numeric:tabular-nums">%s<small style="font-size:11px;font-weight:500"> 吨</small></b></div>'%(n,tag,sub,w)
    hh=card('<div class="sp"><div class="n">晋城库</div><div style="text-align:right"><b>112.000 吨</b><div style="font-size:12px;color:var(--ink3)">¥34.1 万　展开</div></div></div>'+sp('Φ25',mini(('均价','3,050'),('约','32 件'),('金额','¥24.4 万')),'80.000')+sp('Φ18',mini(('出库比入库多','0.500 吨')),'−0.500',gc('超卖','e')),'padding:0')
    t=pg(h1('库存')+hero+'<div style="height:10px"></div>'+sr+cap+sec('库房')+hh+'<div style="text-align:center;color:var(--ink-g);font-weight:600;padding:12px">显示零结存规格</div>',back='')+tbi()
    if not cls: t+=mk(1,350,100)+mk(2,350,300)+mk(3,350,500)
    lg=None if cls else ['可用额度数格与已预付／已用／存货占用一行只给公司领导、贸易分公司领导；运维、其他分公司领导、科室领导整块不出','首屏深玻璃块＝在库合计＋库存占用／规格数格；缺价、未结算两条提示并在块内（inventory wxml:11-24）；搜规格改嵌入式胶囊','可用额度＝数格＋已预付／已用／存货占用一行数格；库房点开分行出规格，超卖＝淡红小胶囊','「显示零结存规格」收到列表末尾']
    return frame(cls,'库存 · 主页'+('' if not cls else ' · .lite 降级态'),t,lg)
def I_batch():
    b=''.join('<div class="sp"><div class="n">%s%s%s</div><div style="text-align:right"><b>%s</b></div></div>'%x for x in [('RK-0925 ',gc('估价','w'),mini(('入库','09-25'),('库龄','62 天'),('剩','3.200 吨')),'估价 3,090 元/吨'),('RK-0928 ',gc('已结算'),mini(('入库','09-28'),('库龄','35 天'),('剩','6.000 吨')),'结算价 3,050 元/吨')])
    m='<div style="padding:4px 14px 12px">'+nq(('出库毛利','+108','元/吨','up'),c=1)+'<div class="g" style="display:flex;gap:6px;margin-top:6px">'+gc('不亏且库龄最老 · 推荐先出')+'</div><div class="rk" style="margin:10px 0 0"><div class="btn line">查看单据</div></div></div>'
    t=pg(h1('库存'),back='')+'<div class="mask"></div><div class="sheet" style="height:620px"><div class="sh-hd">HRB400E Φ25<i>✕</i></div><div style="padding:16px"><div class="sr" style="color:var(--ink)">按售价荐批　3,150 元/吨</div>'+card(b+m,'padding:0')+'</div></div>'+mk(1,350,420)+mk(2,350,540)
    return frame('','库存 · 按售价荐批半屏',t,['字段与线上批次半屏一致（inventory wxml:124-165）：售价输入、批次号、已结算／估价、入库日期与库龄、原／剩吨数、结算价或估价、出库毛利、推荐句、查看单据；缺价写「缺少发货当日指导价，未计价」，无法测算写「未计价，无法测算毛利」'])
def I_lookup():
    r=''.join('<div class="sp"><div class="n">%s</div><b>%s</b></div>'%x for x in [('HRB400E Φ25','80.000 吨'),('HRB400E Φ22','无货')])
    t=pg(h1('库存'),back='')+'<div class="mask"></div><div class="sheet" style="height:560px"><div class="sh-hd">对清单批量查<i>✕</i></div><div style="padding:16px"><div class="rk"><div class="btn line">选 Excel 清单</div><div class="btn line">选清单图片</div></div><div style="font-size:15px;margin:10px 4px">共 3 项，<b>2</b> 项有货</div>'+card(r,'padding:0')+'<div style="text-align:center;color:var(--ink-g);font-weight:600;padding:12px">再查一份</div></div></div>'+mk(1,350,420)
    return frame('','库存 · 对清单批量查半屏',t,['选清单（Excel／图片）→ 逐项出有货吨数或「无货」；识别不到写「清单里没认出规格」；最后「再查一份」（inventory wxml:192-221）'])
def I_fail():
    return frame('','库存 · 读取失败',pg(h1('库存')+ERR('数据没加载出来：请求超时。下拉重试。')+'<div class="sk" style="height:110px"></div><div class="sk"></div>',back='')+tbi()+mk(1,350,200),['读不到：句式取自同类页，合计与占用不出，不写 0'])
def I_stale():
    s='<div class="card2 gw" style="margin:10px 0"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">数据截至 10-02 18:00</b><span class="tag w" style="margin-left:auto">刷新</span></div></div>'
    return frame('','库存 · 旧数据过期',pg(h1('库存')+s+'<div style="opacity:.62"><div class="card2 dk hd2"><div class="k">在库合计</div><div class="ti" style="font-size:34px">186.420 吨</div></div></div>',back='')+tbi()+mk(1,350,200),['旧数据：手册 01:165 要求单列；「数据截至」为新增句式，待审核定；整块降透明度，导出与批量查先刷新'])
def I_empty():
    t=pg(h1('库存')+'<div class="card2 nb" style="padding:0"><div class="sp"><div class="n">晋城库</div><b>0 吨</b></div><div style="text-align:center;color:var(--ink3);padding:20px">该库房暂无在库货物</div></div>',back='')+tbi()
    return frame('','库存 · 空态',t,['库房空：原文「该库房暂无在库货物」（inventory wxml:101）'])
# ---------- import（页名：一键导入） ----------
def M_main(cls=''):
    p='<div style="text-align:center;padding:30px 20px 20px;font-size:17px;font-weight:600">选择文件：发货表 / 每日报价 / 结算单</div><div style="display:flex;justify-content:center"><div class="btn" style="width:240px">选择文件</div></div><div style="display:flex;justify-content:center;margin-top:12px;padding-bottom:24px"><div class="btn line" style="width:240px">拍照识别报价单</div></div>'
    t=pg(h1('一键导入')+card(p,''),back='‹ 我的')
    if not cls: t+=mk(1,350,200)+mk(2,350,320)
    return frame(cls,'一键导入 · 选择文件'+('' if not cls else ' · .lite 降级态'),t,None if cls else ['线上主区只有一句选择提示＋选文件＋拍照识别报价单（import wxml:20-24）；选中后按类型出下方卡（结算单／收发存报表／提货计划／库房台账）'])
def M_ocr():
    r=card(rowk('生效日期','10-03',a=True,kw=96)+rowk('价差（元/吨）','+20',kw=110),'')
    tbl=card('<div class="sp" style="font-size:12px;color:var(--ink3)"><div class="n">品类 · 直径</div><span>建龙价</span><span style="width:70px;text-align:right">入库价</span></div>'+''.join('<div class="sp"><div class="n">%s</div><b>%s</b><b style="width:70px;text-align:right">%s</b></div>'%x for x in [('螺纹钢 Φ25','3,090','3,050'),('螺纹钢 Φ18','3,060','3,020')]),'padding:0')
    t=pg(h1('一键导入')+'<div style="padding:0 4px 8px"><b style="color:var(--ink-g)">已识别</b>'+mini(('识别自','报价单.jpg'),('共','2 行'))+'</div>'+r+tbl+'<div style="display:flex;gap:8px;margin:10px 0">'+gc('＋ 添加一行')+'</div>',back='‹ 我的')+dock('','','核对无误 · 入库','重新选')
    return frame('','一键导入 · 拍照识别确认',t+mk(1,350,200)+mk(2,350,500)+mk(3,350,760),['识别结果逐行可改（建龙价、入库价列，行末「删」）；主按钮「核对无误 · 入库」、次「重新选」（import wxml:130-187）；「共 N 行」「识别自」改数格'])
def M_recon():
    d=card(''.join('<div class="sp"><div class="n">%s<small>%s</small></div></div>'%x for x in [('库房有、系统没有','台账：JH-0925'),('系统有、库房没有','系统：JH-0928'),('同日同车、明细不同','台账与系统各一条')]),'padding:0')
    return frame('','一键导入 · 对账结果',pg(h1('一键导入')+'<div style="padding:0 4px 8px;font-weight:600">这是一份库房台账</div>'+d,back='‹ 我的')+mk(1,350,200),['分组名取线上原文：库房有、系统没有／系统有、库房没有／同日同车、明细不同／疑似同一车、车牌或日期对不上（import wxml:70-119），逐行写台账与系统两侧；不自动改'])
def M_fail():
    t=pg(h1('一键导入'),back='‹ 我的')+'<div class="mask"></div><div class="sheet" style="height:260px;top:auto"><div class="sh-hd">导入失败</div><div style="padding:16px;font-size:15px">发货日期无法识别</div><div style="display:flex;justify-content:center"><div class="btn" style="width:200px">确定</div></div></div>'
    return frame('','一键导入 · 失败',t+mk(1,350,300),['失败：标题「导入失败」＋服务端原因（import/index.js:615-616，系统弹窗 modal，只有一个确认键）；原因文字为示例'])
def M_unk():
    t=pg(h1('一键导入'),back='‹ 我的')+'<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'
    return frame('','一键导入 · 结果未明',t+mk(1,350,640),['导入超时：共用层原文（api.js:298；import/index.js:614 alert 不带 form，按钮类不加「填的内容都还在」），不新增文案'])
def M_done():
    d=card('<div style="padding:16px"><div style="font-size:20px;font-weight:700">导入完成</div><div style="margin-top:10px">'+nq(('车','12'),('吨','116.400'))+'</div><div style="margin-top:8px;font-size:15px">已入「晋城库」</div></div>','')+'<div class="btn" style="margin-top:12px">导出到货通知单 · 发闻喜库</div><div class="btn line" style="margin-top:10px">去库存页看</div><div style="text-align:center;color:var(--ink-g);font-weight:600;padding:14px">再传一份</div>'
    return frame('','一键导入 · 导入完成',pg(h1('一键导入')+d,back='‹ 我的')+mk(1,350,300),['完成卡：「N 车 · X 吨」改数格；到货通知单号、跳过重复、日期无法识别「没有入账」仍按线上原句（import wxml:300-312）'])
def main():
    write('23-aiask',[A_welcome(),A_chat(),A_draft(),A_ok(),A_fail(),A_quota(),A_unk(),A_welcome('lite')])
    write('23-profit',[P_main(),P_fail(),P_empty(),P_main('lite')])
    write('23-inventory',[I_main(),I_batch(),I_lookup(),I_fail(),I_stale(),I_empty(),I_main('lite')])
    write('23-import',[M_main(),M_ocr(),M_recon(),M_done(),M_fail(),M_unk(),M_main('lite')])
if __name__=='__main__': main()
