# -*- coding: utf-8 -*-
# 25 millstock（建龙厂库存）/ market（行情详情）/ prices（指导价）无图页补画。V2 换肤，文字一律取现线上 wxml/js 原文。数据均为合成。
from common import *
import common
from p22 import *
from p23 import ERR
common.CSS+='''
.cl{margin-left:auto;flex:none;width:54px;border-radius:14px;overflow:hidden;text-align:center;color:var(--ink);text-shadow:none;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.46));border:1px solid rgba(255,255,255,.85);box-shadow:inset 0 1.5px 0 #fff,0 6px 14px rgba(20,28,32,.22)}
.cl i{display:block;font-style:normal;font-size:11px;font-weight:600;line-height:20px;color:#fff;background:linear-gradient(180deg,rgba(104,114,120,.95),rgba(78,88,94,.95))}
.cl b{display:block;font-size:26px;line-height:34px;font-variant-numeric:tabular-nums}
.lite .cl{background:#fff;border:1px solid #C4C6C6;box-shadow:none}.lite .cl i{background:#5C6A6C}
.mh{display:flex;align-items:center;padding:12px 14px 6px}.mh .cat{font-size:16px;font-weight:700;width:96px}
.mv{flex:1;display:grid;grid-template-columns:repeat(var(--c,3),1fr)}
.mv small{text-align:right;font-size:10.5px;font-weight:600;color:var(--ink3)}
.mv b{text-align:right;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}.mv b.z{color:var(--ink4);font-weight:500}
.mr3{display:flex;align-items:center;padding:9px 14px;border-top:1px solid var(--line)}.mr3 .mn{width:96px;font-size:15px;font-weight:600;flex:none}
.inp{height:36px;line-height:36px;border-radius:12px;padding:0 10px;text-align:right;font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;background:rgba(60,66,72,.07);box-shadow:inset 0 1px 3px rgba(40,44,48,.16);color:var(--ink)}
.lite .inp{background:#F3F0EB;box-shadow:none;border:1px solid #D9D5CC}
.oc{padding:10px 14px 12px}.oc+.oc{border-top:1px solid var(--line)}.oc .h{display:flex;align-items:center;font-size:15px;font-weight:600;margin-bottom:8px}.oc .h u{margin-left:auto;text-decoration:none;color:var(--out);font-size:14px;font-weight:600}
.oc .g3{display:grid;grid-template-columns:repeat(var(--c,3),1fr);gap:8px}.oc small{display:block;font-size:10.5px;font-weight:600;color:var(--ink3);margin-bottom:3px}
.dlg{position:absolute;left:52px;right:52px;top:270px;z-index:41;border-radius:26px;overflow:hidden;text-align:center;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.80),rgba(246,246,244,.66));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,0 14px 34px rgba(30,36,40,.24)}
.dlg .t{padding:20px 18px 6px;font-size:17px;font-weight:700}.dlg .c{padding:0 18px 16px;font-size:14px;line-height:1.5;color:var(--ink2);text-align:center}
.dlg .bt{display:flex;border-top:1px solid var(--line)}.dlg .bt div{flex:1;height:48px;line-height:48px;font-size:17px;font-weight:600}.dlg .bt div+div{border-left:1px solid var(--line)}
.lite .dlg{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.tst2{position:absolute;left:50%;top:330px;transform:translateX(-50%);z-index:41;border-radius:22px;padding:14px 26px;font-size:16px;font-weight:600;white-space:nowrap;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.72),rgba(246,246,244,.58));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.95),0 14px 34px rgba(30,36,40,.22)}
.lite .tst2{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.flaps{display:flex;gap:6px;align-items:center}
.flap{position:relative;width:40px;height:58px;border-radius:11px;text-align:center;line-height:58px;font-size:36px;font-weight:700;font-variant-numeric:tabular-nums;background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,.08));border:1px solid rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(8,12,16,.3)}
.flap::after{content:'';position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(8,12,16,.35)}
.flap.sym{width:30px;background:none;border:0;box-shadow:none}.flap.sym::after{display:none}
.up .arr,.up .flap.sym{color:#EDAE92}.down .arr,.down .flap.sym{color:#A3C5AC}
.lite .flap{background:#5C6A6C;border:0;box-shadow:none}
.bd{display:flex;align-items:center;gap:14px;margin-top:14px}.bd .arr{font-size:22px;font-weight:700}
.bd .cp{margin-left:auto;text-align:right;line-height:1.35}.bd .cp small{display:block;font-size:11px;font-weight:600;color:rgba(255,255,255,.78)}.bd .cp b{font-size:15px;font-weight:700}
.jg{display:flex;align-items:center;gap:10px;padding:14px 16px;font-size:16px;font-weight:600;margin-top:12px}
.aibr{display:flex;align-items:center;padding:9px 14px;border-top:1px solid var(--line)}.aibr .sp0{flex:1;font-size:15px;font-weight:600}.aibr .rg{width:150px;white-space:nowrap;text-align:right;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums}.aibr .rg u{text-decoration:none;font-size:11px;color:var(--ink3);font-weight:500;margin-left:2px}.aibr .trd{width:56px;white-space:nowrap;text-align:right;font-size:13px;font-weight:600;color:var(--ink2)}
.pdr{display:flex;align-items:center;gap:10px;padding:11px 14px;border-top:1px solid var(--line)}.pdr:first-child{border-top:0}.pdr .d{font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;width:56px}.pdr .go{margin-left:auto;color:var(--ink-g);font-weight:600;font-size:14px}
.pr3{display:flex;align-items:center;padding:8px 14px;border-top:1px solid var(--line);gap:8px}.pr3 .l{flex:1;min-width:0;font-size:15px;font-weight:600}.pr3 .l small{display:block;font-size:12px;color:var(--ink3);font-weight:500;margin-top:1px;font-variant-numeric:tabular-nums}.pr3 .inp{width:78px;flex:none}
.ph3{display:flex;padding:10px 14px 4px;font-size:12px;font-weight:600;color:var(--ink3);gap:8px}.ph3 span:first-child{flex:1}.ph3 span+span{width:78px;text-align:right}
.dr{display:flex;align-items:center;padding:11px 14px;border-top:1px solid var(--line);gap:10px;font-variant-numeric:tabular-nums}.dr:first-child{border-top:0}.dr .d{font-size:15px;font-weight:600;width:56px}.dr .n{font-size:14px;color:var(--ink2);width:46px}.dr .x{margin-left:auto;color:var(--out);font-weight:600;font-size:14px}
.okb{margin-bottom:12px;padding:14px 16px}.okb .hd0{display:flex;align-items:center;gap:10px;font-size:16px;font-weight:700}.okb .ic{width:22px;height:22px;border-radius:11px;background:rgba(255,255,255,.7);color:var(--ink-g);text-align:center;line-height:22px;font-size:13px;box-shadow:inset 0 1px 0 #fff}.okb .ln2{font-size:13px;color:var(--ink3);margin-top:6px}
.g3k{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.g3k small{display:block;font-size:10.5px;font-weight:600;color:var(--ink3)}.g3k b{font-size:18px;font-variant-numeric:tabular-nums}
.lnk{text-align:center;color:var(--ink-g);font-weight:600;font-size:15px;padding:14px}
.gl0{font-size:13px;font-weight:600;color:var(--ink4);padding:10px 6px 6px}
'''
def sg(t): return '<div class="gl0">%s</div>'%t
def navb(t='‹ 返回'): return t

# ================= millstock =================
def hero_m(m,d,asof=False):
    return '<div class="card2 dk hd2"><div style="display:flex;align-items:center"><div class="ti" style="margin:0;font-size:26px">建龙厂库存</div><div class="cl" style="%s"><i>%s 月</i><b>%s</b></div></div><div class="k" style="margin-top:8px;letter-spacing:0">山西建龙资源 · 单位 件</div></div>'%('opacity:.8' if asof else '',m,d)
LW=[('Φ12×12米',2149,1449,7),('Φ12×9米',1348,1044,470),('Φ14×12米',7,1303,279),('Φ14×9米',567,1216,286),('Φ16×12米',182,1516,1477)]
PL=[('盘螺Φ6',304),('盘螺Φ8',0),('盘螺Φ10',0),('盘螺Φ12',3770)]
def mgroup(n=5,pn=0,dim=False):
    h='<div class="mh"><span class="cat">螺纹钢</span><div class="mv"><small>厂内 400E</small><small>厂内 500E</small><small>太原</small></div></div>'
    for r in LW[:n]:
        h+='<div class="mr3"><span class="mn">%s</span><div class="mv">%s</div></div>'%(r[0],''.join('<b class="%s">%s</b>'%('z' if v<=0 else '',format(v,',').replace(',','')) for v in r[1:]))
    out='<div class="card2 nb" style="padding-bottom:4px%s">%s</div>'%(';opacity:.62' if dim else '',h)
    if pn:
        p='<div class="mh"><span class="cat">盘螺</span></div>'
        for r in PL[:pn]:
            p+='<div class="mr3"><span class="mn">%s</span><div class="mv" style="--c:1"><b class="%s">%s</b></div></div>'%(r[0],'z' if r[1]<=0 else '',r[1])
        out+='<div class="card2 nb" style="padding-bottom:4px%s">%s</div>'%(';opacity:.62' if dim else '',p)
    return out
SRB='<div class="sr">⌕　搜规格</div>'
PASTE='<div style="padding:2px 6px 10px;color:var(--ink-g);font-weight:600;font-size:14px">拍不清楚？粘贴数据更新 ›</div>'
SCAN='<div class="card2 nb" style="margin-bottom:10px">'+bn('◎','扫描图片导入库存','','›')+'</div>'
def M_main(cls='',write=True,title=None):
    t=pg(hero_m(8,21)+('' if not write else PASTE+SCAN)+SRB+mgroup(5,0 if write else 3)+('' if write else ''),back='‹ 返回')
    if not cls and write: t+=mk(1,350,70)+mk(2,350,190)+mk(3,350,250)+mk(4,350,330)
    if not cls and not write: t+=mk(1,350,70)+mk(2,350,190)
    lg=None
    if not cls and write: lg=['深玻璃块＝标题＋山西建龙资源 · 单位 件；右侧日历牌＝数据日期（wxml:5-14），换成玻璃日历（灰顶不用红）','采购、运维才有两行入口：「拍不清楚？粘贴数据更新 ›」「扫描图片导入库存」（canWrite，js:36、wxml:20-30）','搜规格胶囊（placeholder 只写字段名）','螺纹钢列名只出一次放卡头：厂内 400E／厂内 500E／太原，三列右对齐；0 或负数中灰（.rcv.zero）']
    if not cls and not write: lg=['领导、库管等只读：整行入口都不出（canWrite=false，js:8-9、36），其余同左']
    return frame(cls,title or ('建龙厂库存 · '+('采购／运维 · 有数据' if write else '只读（领导等）')+(' · .lite 降级态' if cls else '')),t,lg)
def M_empty():
    return frame('','建龙厂库存 · 空态',pg(hero_m(8,21)+PASTE+SCAN+'<div class="sr" style="color:var(--ink)">⌕　Φ99<span style="margin-left:auto;color:var(--ink4)">✕</span></div>'+exb('没有匹配的规格'),back='‹ 返回')+mk(1,350,420),['空态原文 wxml:56「没有匹配的规格」；整库无数据时同句（groups 为空）。'])
def M_fail():
    b='<div class="card2 ge" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot d-e"></span><b style="font-weight:600;line-height:1.4">未获取到最新厂库存，以下为存档数据</b></div></div>'
    t=pg(b+hero_m(8,21,True)+mgroup(4,0,True),back='‹ 返回',top=2)+mk(1,350,70)+mk(2,350,300)
    return frame('','建龙厂库存 · 读取失败',t,['读取失败：顶上一条淡红行，原文 wxml:3；不出 0、不写「暂无」。日历牌保留存档日期＝来源时间；存档数字降透明度','代码上读取失败与「云端没数据」是同一状态（js:46-54），只有这一句'])
def M_stale():
    b='<div class="card2 gw" style="margin:12px 0"><div class="ln" style="padding:13px 16px"><span class="dot d-w"></span><b style="font-weight:600;line-height:1.4">未获取到最新厂库存，以下为存档数据</b></div></div>'
    t=pg(b+hero_m(8,21,True)+PASTE+SCAN+mgroup(3,0,True),back='‹ 返回')+mk(1,350,70)+mk(2,350,220)
    return frame('','建龙厂库存 · 读取失败／旧数据（同一状态）',t,['读取失败与旧数据是同一个状态、一句原文（wxml:3，js:46-54），不拆两色；日历牌写存档日期＝来源时间，存档数字降透明度；不出 0、不写「暂无」；入口两行仍在','存档数字不拿来做采购决定（手册 04 P05），不另写字'])
def M_paste():
    ta='<div class="sr" style="height:150px;align-items:flex-start;padding-top:14px;border-radius:20px">粘贴库存表</div>'
    warn='<div style="font-size:13px;color:var(--out);font-weight:600;line-height:1.5;margin:-2px 4px 10px">这段里没有日期。请在任意一行写上更新日（如 9.18），免得记到上一次的日子上。</div>'
    t=pg(hero_m(8,21)+PASTE+SCAN,back='‹ 返回')+'<div class="mask"></div><div class="sheet" style="height:460px"><div class="sh-hd">更新建龙库存<i>✕</i></div><div style="padding:16px">'+ta+warn+'<div class="btn" style="height:48px;font-size:17px">导入更新</div><div style="text-align:center;font-size:17px;font-weight:600;color:var(--ink3);padding:14px">取消</div></div></div>'
    return frame('','建龙厂库存 · 粘贴更新半屏',t+mk(1,350,590)+mk(2,350,640)+mk(3,350,720),['标题「更新建龙库存」，占位「粘贴库存表」，主按钮「导入更新」（导入中变「导入中…」、置灰），「取消」文字键（wxml:58-66）','错误行示例＝js:122 原文（红字）；另有 js:117「没解析到数据，格式：每行「规格 数字…」」','不加说明性灰字'])
def M_ocr(cls=''):
    def oc(n,v3=True):
        if v3: g='<div class="g3"><div><small>400E</small><div class="inp">2149</div></div><div><small>500E</small><div class="inp">1449</div></div><div><small>太原</small><div class="inp">7</div></div></div>'
        else: g='<div class="g3" style="--c:1"><div><small>库存</small><div class="inp">304</div></div></div>'
        return '<div class="oc"><div class="h">%s<u>删</u></div>%s</div>'%(n,g)
    c=card(oc('Φ12×12米')+oc('Φ12×9米')+oc('盘螺Φ6',False),'padding:0')
    t=pg('<div style="font-size:20px;font-weight:700;margin:6px 4px 12px">核对建龙库存 · 8.22</div>'+c+'<div class="btn" style="height:48px;font-size:17px">确认入库</div><div style="text-align:center;font-size:17px;font-weight:600;color:var(--ink3);padding:14px">取消</div>',back='')
    if not cls: t+=mk(1,350,70)+mk(2,350,160)+mk(3,350,580)
    return frame(cls,'建龙厂库存 · 扫描后核对'+(' · .lite 降级态' if cls else ''),t,None if cls else ['标题「核对建龙库存 · 日期」（wxml:70）；每行规格名＋右侧「删」；输入列名 400E／500E／太原，盘螺／高线只有「库存」一格（wxml:77-84）；每格一个嵌入式玻璃输入','主按钮「确认入库」（入库中变「入库中…」），「取消」文字键；错误行＝ocrErr 原文（如「没有可入库的数据」，js:217）','AI 校对半屏（ai-confirm）沿用现组件，本规格不重画'])
def M_unk():
    t=pg('<div style="font-size:20px;font-weight:700;margin:6px 4px 12px">核对建龙库存 · 8.22</div>'+card('<div class="oc"><div class="h">Φ12×12米<u>删</u></div></div>','padding:0'),back='')
    t+='<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上，填的内容都还在</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'
    return frame('','建龙厂库存 · 结果未明（表单类）',t+mk(1,350,600),['共用层 api.js:298 原文；核对、粘贴两处都有输入，按表单类加「，填的内容都还在」。现代码 js:131、js:230 把 e.message 当红字直接显示，没走共用半屏——代码需改 alert(\'\',e,{form:true})（待审核定）'])
def M_ok():
    t=pg(hero_m(8,22)+PASTE+SCAN+mgroup(3,0),back='‹ 返回')+'<div class="tst2">已更新 18 条</div>'
    return frame('','建龙厂库存 · 导入成功',t+mk(1,350,330),['成功＝系统 toast「已更新 N 条」（js:130、229，icon none），回列表后日历牌换成新日期'])
def M_idfail():
    t=pg(hero_m(8,21)+PASTE+SCAN,back='‹ 返回')+'<div class="sp2"></div><div class="dlg"><div class="t">识别失败</div><div class="c">未认出库存行</div><div class="bt"><div style="color:var(--ink-g)">确定</div></div></div>'
    return frame('','建龙厂库存 · 识别失败',t+mk(1,350,300),['失败＝系统弹窗，标题「识别失败」，正文＝服务端原因或「未认出库存行」，只有「确定」（js:153、158）；上传、识别中的「上传中」「识别图片中」为系统 loading'])

# ================= market =================
def board(tone,sign,digits):
    arr={'up':'▲','down':'▼'}.get(tone,'')
    return '<div class="bd %s"><span class="arr">%s</span><div class="flaps"><span class="flap sym">%s</span>%s</div><div class="cp"><small>较上期</small><b>元/吨</b></div></div>'%(tone,arr,sign,''.join('<span class="flap">%s</span>'%d for d in digits))
def mhero(tone,sign,digits,title='HRB400E Φ25×9米'):
    inner='<div class="k" style="font-size:17px;letter-spacing:0;color:#fff;font-weight:700">%s</div>'%title
    if digits: inner+=board(tone,sign,digits)
    return '<div class="card2 dk hd2 %s">%s</div>'%(tone,inner)
def judge(txt,tone):
    d={'up':'d-w','down':'d-i'}.get(tone,'d-g')
    return '<div class="card2 gn jg"><span class="dot %s" style="margin:0"></span>%s</div>'%(d,txt)
def K_main(tone='up',cls=''):
    sign,dg,tx={'up':('+','12','行情较上期上行。'),'down':('−','8','行情较上期回调。'),'flat':('','','行情较上期持平。')}[tone]
    t=pg(h1('行情详情')+mhero(tone,sign,dg)+judge(tx,tone),back='‹ 返回')
    lg=None
    if not cls and tone=='up': lg=['页面标题「行情详情」；深玻璃块：品种名＋涨跌翻牌（符号一张、每位一张、▲▼ 方向，「较上期」「元/吨」收在右侧小数格）（wxml:5-15）','翻牌颜色沿用现色：上行暖、回调绿；一句判断放无色玻璃条，前置状态点，句子原文 js:38-40，客户侧不给绝对挂牌价、不出交易建议']
    if not cls: t+=mk(1,350,100)+mk(2,350,230)
    names={'up':'上行','down':'回调','flat':'持平（不出翻牌，js:45 hasChg=false）'}
    return frame(cls,'行情详情 · '+names[tone]+(' · .lite 降级态' if cls else ''),t,lg)
def K_empty():
    return frame('','行情详情 · 空态',pg(h1('行情详情')+exb('暂无行情'),back='‹ 返回')+mk(1,350,200),['空态原文 wxml:23「暂无行情」；顶部深玻璃块、判断条都不出'])
def K_fail():
    return frame('','行情详情 · 读取失败',pg(h1('行情详情')+ERR('行情没取到，请稍后再试'),back='‹ 返回')+mk(1,350,130),['读取失败原文 js:50；不出翻牌、不出判断、不写 0 或「暂无」；出错时顶部深玻璃块也不出（wxml:4、18）；页面无重试键，走原生返回'])
def K_nob():
    return frame('','行情详情 · 没拿到品种',pg(h1('行情详情')+ERR('没拿到品种信息，请从「现货行情」页重新点进来。'),back='‹ 返回')+mk(1,350,130),['深链或 globalData 丢失且 url 无 spec：js:18 原文'])

# ================= prices =================
def aic(stale=False,dim=False):
    d='10 月 2 日 06:00 生成（非今日）' if stale else '10 月 3 日 08:30 生成'
    rows=''.join('<div class="aibr"><span class="sp0">%s</span><span class="rg">%s<u>元/吨</u></span><span class="trd">%s</span></div>'%x for x in [('HRB400E Φ25','3,090–3,180','↑ 偏涨'),('HRB400E Φ18','3,020–3,110','↔ 震荡'),('HRB400E Φ32','3,060–3,150','↓ 偏跌')])
    h='<div class="card2 nb" style="%s"><div class="hd" style="padding-top:14px"><b>价格走势预判</b>%s</div><div style="padding:0 16px 8px;font-size:12px;color:var(--ink3)">%s</div>%s<div style="padding:8px 16px 12px;font-size:12px;color:var(--ink3);border-top:1px solid var(--line)">区间约八成把握</div></div>'%('opacity:.62' if dim else '','<span style="margin-left:auto">'+gc('AI 研判')+'</span>',d,rows)
    return h
PEND='<div class="gl0">这些发货日有到货、还缺当日指导价</div><div class="card2 nb" style="padding:0">'+''.join('<div class="pdr"><span class="d">%s</span>%s<span class="go">填这天</span></div>'%x for x in [('10-02',gc('缺 2 档','w')),('09-30',gc('缺 1 档','w'))])+'</div>'
def FILL(cnt=2): return '<div class="btn line" style="height:46px;margin:2px 0 12px">按当前价补齐全部（%d 天）</div>'%cnt
ENT='<div class="card2 nb" style="margin-bottom:12px">'+bn('◎','扫描图片导入指导价','','›')+'</div>'
def FIELDS(date='10-02',sp='103'): return card('<div class="rowk" style="min-height:52px"><span class="k" style="width:110px">生效日期</span><span class="v" style="text-align:right">%s</span></div><div class="rowk" style="min-height:52px"><span class="k" style="width:110px">价差（元/吨）</span><span class="v" style="text-align:right">%s</span></div>'%(date,sp),'padding:0')
def HINT(t): return '<div style="font-size:13px;color:var(--ink3);padding:0 6px 10px;line-height:1.5">%s</div>'%t
TBL=[('25mmHRB400E','螺纹钢','2,942','3,045','3,420'),('28mmHRB400E','螺纹钢','2,992','3,095','3,470'),('20mmHRB400E','螺纹钢','2,842','2,945','3,320'),('12mm','盘螺','3,172','3,275','3,650'),('6mm','高线','3,172','3,275','3,650')]
def PTAB(n=5,dim=False):
    h='<div class="ph3"><span>规格</span><span>建龙价</span><span>网价</span></div>'+''.join('<div class="pr3"><div class="l">%s<small>%s · 进价 %s</small></div><div class="inp">%s</div><div class="inp">%s</div></div>'%(r[0],r[1],r[2],r[3],r[4]) for r in TBL[:n])
    return '<div class="card2 nb" style="padding-bottom:4px%s">%s</div>'%(';opacity:.62' if dim else '',h)
SAVE='<div class="btn" style="height:50px;font-size:17px;margin:2px 0 12px">保存本期指导价</div>'
def SAVED(edit=True):
    r=''.join('<div class="dr"><span class="d">%s</span><span class="n">%s</span>%s%s</div>'%(a,b,gc(c) if c else '','<span class="x">删除</span>' if edit else '') for a,b,c in [('10-02','13 条',''),('10-04','13 条','周末 · 同 10-02'),('09-26','13 条','')])
    return '<div class="gl0">已存报价日期</div><div class="card2 nb" style="padding:0">%s</div>'%r
LINK='<div class="lnk">查看库存 ›</div>'
def R_top(cls=''):
    t=pg(h1('指导价')+aic()+PEND+FILL()+ENT+FIELDS()+HINT('默认取最近一次入库的发货日 10-02'),back='‹ 我的')
    if not cls: t+=mk(1,350,150)+mk(2,350,380)+mk(3,350,510)+mk(4,350,600)+mk(5,350,700)
    lg=None if cls else ['AI 价格走势预判（只读）：标题＋「AI 研判」胶囊＋生成时间，规格行区间＋走势，「区间约八成把握」（wxml:16-24）','缺价提醒：每行发货日＋「缺 N 档」＋「填这天」（wxml:26-31）','「按当前价补齐全部（N 天）」仅采购、运维（wxml:33）','入口「扫描图片导入指导价」（wxml:36-44）','生效日期、价差（元/吨）；提示句 js:128 原文']
    return frame(cls,'指导价 · 上半屏 · 采购／运维'+(' · .lite 降级态' if cls else ''),t,lg)
def R_tab(cls=''):
    t=pg(PTAB(5)+SAVE+SAVED()+LINK,back='')
    if not cls: t+=mk(1,350,60)+mk(2,350,430)+mk(3,350,530)
    lg=None if cls else ['价表：列名「规格」「建龙价」「网价」放卡头，每行规格名＋「品类 · 进价 N」，建龙价、网价为两格嵌入式输入，右对齐成列（wxml:61-75）','主按钮「保存本期指导价」，仅采购／运维可见（canEdit，wxml:77）；17 号胶囊','「已存报价日期」每行：日期、「N 条」、周末标「周末 · 同 日期」、「删除」（仅采购／运维）；末行「查看库存 ›」（wxml:80-92）']
    return frame(cls,'指导价 · 下半屏 · 采购／运维'+(' · .lite 降级态' if cls else ''),t,lg)
def R_ro():
    t=pg(h1('指导价')+aic()+PEND+ENT+FIELDS()+PTAB(2)+SAVED(False)+LINK,back='‹ 返回',top=2)+mk(1,350,300)+mk(2,350,640)
    return frame('','指导价 · 只读（领导等，canEdit=false）',t,['非采购、运维：「按当前价补齐全部」「保存本期指导价」「删除」整块不出（wxml:33、77、88）；其余行原样；本版不新增禁用态或说明字'])
def R_empty():
    t=pg(h1('指导价')+ENT+FIELDS('10-03')+HINT('还没有入库单据，默认填今天')+PTAB(3)+SAVE+LINK,back='‹ 我的')+mk(1,350,380)+mk(2,350,640)
    return frame('','指导价 · 空态（没有历史报价、没有缺价日）',t,['无 AI 卡、无缺价区、无「已存报价日期」整块（均靠 wx:if 收起）；表内为默认值；提示 js:132 原文','「暂无已存报价日期」类新句线上没有，不画，列待审核定'])
def R_fail():
    e=ERR('指导价历史没加载出来：请求超时。请下拉重试——在加载成功之前不要保存，表里现在是默认值不是真实报价。')
    t=pg(h1('指导价')+e+ENT+FIELDS('10-03')+PTAB(3,True)+SAVE,back='‹ 我的')+mk(1,350,130)+mk(2,350,520)
    return frame('','指导价 · 读取失败',t,['读取失败原文 js:180（红字行，淡红玻璃）；不出已存报价日期，不写 0；表内默认值整块降透明度（仅视觉）','点保存会弹「先把历史价加载出来」（见下一帧）'])
def R_gate():
    t=pg(h1('指导价')+ERR('指导价历史没加载出来：请求超时。请下拉重试——在加载成功之前不要保存，表里现在是默认值不是真实报价。')+PTAB(2,True)+SAVE,back='‹ 我的')
    t+='<div class="sp2"></div><div class="dlg" style="top:250px"><div class="t">先把历史价加载出来</div><div class="c">指导价还没从服务器读到，表里现在是默认值不是真实报价。下拉刷新一次，等价出来了再保存。</div><div class="bt"><div style="color:var(--ink-g)">确定</div></div></div>'
    return frame('','指导价 · 读取失败后点保存',t+mk(1,350,300),['弹窗原文 js:484-486；系统弹窗只有一个确认键（showCancel:false，按钮字为系统默认确认键，示意写「确定」）'])
def R_stale():
    t=pg(h1('指导价')+aic(True,True)+PEND+ENT+FIELDS()+HINT('最近入库 10-03 不是工作日，生效日期按规则归到上一个工作日 10-02')+PTAB(2),back='‹ 我的')+mk(1,350,150)+mk(2,350,640)
    return frame('','指导价 · 旧数据过期',t,['AI 卡生成时间后加「（非今日）」（ai-card wxml:8，隔夜 06:00 前）；整卡降透明度，不拿它改价（本卡只读）','非工作日来源日照 js:29 原句写明归到哪天；价表自身是服务器当日取，无自己的「截至」字段，不新增'])
def R_conf():
    t=pg(h1('指导价')+FIELDS()+PTAB(2)+SAVE,back='‹ 我的')
    t+='<div class="sp2"></div><div class="dlg" style="top:230px"><div class="t">确认保存</div><div class="c">生效日期 10-02<br>价差 103 元/吨<br>共 13 条<br><br>同一天已存过的会被覆盖。历史日期的价格不动，旧单据仍按当时的价算。</div><div class="bt"><div style="color:var(--ink3)">取消</div><div style="color:var(--warnfg)">保存</div></div></div>'
    return frame('','指导价 · 确认保存',t+mk(1,350,300),['弹窗原文 js:493-495；覆盖保存「保存」用琥珀（warn:true）；正文三个数各占一行（换行，不用点号，措辞不动），仍是系统 wx.showModal'])
def R_ok():
    ok='<div class="card2 gi okb"><div class="hd0"><span class="ic">✓</span>指导价已保存</div><div class="g3k"><div><small>生效日期</small><b>10-02</b></div><div><small>条数</small><b>13 条</b></div></div><div class="ln2">已按周末规则同时覆盖 10-04</div></div>'
    t=pg(h1('指导价')+ok+FIELDS()+PTAB(2),back='‹ 我的')
    return frame('','指导价 · 保存成功',t+mk(1,350,110),['成功横幅 wxml:6-7：标题「指导价已保存」，生效日期、条数各一格（数格，不用点号串），下行周末覆盖原句；点横幅收起'])
def R_fail2():
    t=pg(h1('指导价')+FIELDS()+PTAB(2)+SAVE,back='‹ 我的')
    t+='<div class="sp2"></div><div class="dlg" style="top:260px"><div class="t">保存失败</div><div class="c">价差数值不对</div><div class="bt"><div style="color:var(--ink-g)">确定</div></div></div>'
    return frame('','指导价 · 保存失败',t+mk(1,350,310),['失败＝共用 alert：标题「保存失败」＋服务端原因（js:513 alert(\'保存失败\', err)）；表内内容保留；校验类提示为 toast（js:307-326），如「价差须为非负数字」'])
def R_unk():
    t=pg(h1('指导价')+FIELDS()+PTAB(2)+SAVE,back='‹ 我的')
    t+='<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上，填的内容都还在</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'
    return frame('','指导价 · 结果未明（表单类）',t+mk(1,350,600),['共用层 api.js:298 原文；保存是表单类，加「，填的内容都还在」。现代码 js:513 的 alert 未传 {form:true}，会只显示前半句——代码需补（待审核定）；补齐全部另有自己的「N 天还没确认」汇总（js:287）'])

def main():
    write('25-millstock',[M_main(),M_main(write=False),M_empty(),M_stale(),M_paste(),M_ocr(),M_unk(),M_ok(),M_idfail(),M_main('lite'),M_ocr('lite')])
    write('25-market',[K_main('up'),K_main('down'),K_main('flat'),K_empty(),K_fail(),K_nob(),K_main('up','lite')])
    write('25-prices',[R_top(),R_tab(),R_ro(),R_empty(),R_fail(),R_gate(),R_stale(),R_conf(),R_ok(),R_fail2(),R_unk(),R_top('lite'),R_tab('lite')])
    write('25-millstock-分图',[M_main(),M_stale(),M_paste(),M_ocr(),M_unk(),M_main('lite')])
    write('25-prices-分图',[R_top(),R_tab(),R_fail(),R_conf(),R_ok(),R_unk()])
if __name__=='__main__': main()
