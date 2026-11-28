# -*- coding: utf-8 -*-
# 24 outimport（导入出库清单）／saleinvoice（销项发票导入）／lookup（查库存）无图页补画。
# 字段与文案只取现 wxml/js 原文；新帧句式一律在规格「待审核定」单列。数据均为合成。
from common import *
import common
from p23 import *
common.CSS+='''
.dlg{position:absolute;left:30px;right:30px;top:250px;z-index:41;border-radius:30px;overflow:hidden;text-align:center;padding:22px 18px 18px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.76),rgba(246,246,244,.62));backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid rgba(255,255,255,.78);box-shadow:inset 0 1.5px 0 #fff,0 18px 44px rgba(30,36,40,.28)}
.dlg .t{font-size:17px;font-weight:700;line-height:1.4}.dlg .c{font-size:13px;line-height:1.55;color:var(--ink2);margin-top:6px}
.dlg .bt{display:flex;gap:10px;margin-top:18px}.dlg .bt .btn{flex:1;height:44px;font-size:16px}
.dlg .skel{margin:10px 18px}
.lite .dlg{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.dock.tall{height:auto;flex-wrap:wrap;border-radius:32px;padding:12px 14px 14px;gap:10px}
.dock.tall .sm{flex:none;width:100%}.dock.tall .nq b{font-size:15px}
.dock.tall .save{flex:1;height:48px}
.dock.tall .fd{width:100%;font-size:12px;color:var(--ink3);font-weight:600;line-height:1.3}.dock.tall .fd.bad{color:var(--out)}
.ck{flex:none;width:24px;height:24px;border-radius:12px;border:1.5px solid var(--ink4);box-sizing:border-box;background:rgba(255,255,255,.5);box-shadow:inset 0 1px 2px rgba(40,44,48,.12);position:relative}
.ck.on{border:0;background:linear-gradient(180deg,rgba(98,128,112,.95),rgba(56,86,70,.96));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.5),0 0 0 1px rgba(255,255,255,.5),0 2px 6px rgba(40,70,56,.28)}
.ck.on::after{content:'';position:absolute;left:8px;top:4px;width:6px;height:11px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.lite .ck{background:#fff;box-shadow:none}.lite .ck.on{background:#46594E;box-shadow:none}
.od{display:flex;align-items:center;gap:12px;padding:12px 14px}.od+.od{border-top:1px solid var(--line)}
.od .o1{flex:1;min-width:0}.od .o1 b{font-size:15px;font-weight:700}
.od .am{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.od.off{opacity:.62}
.rw{display:flex;align-items:center;gap:8px;padding:9px 14px 0;font-size:12px;color:var(--ink3)}
.rw .tag{margin-left:auto}
.bk{text-align:center;font-size:15px;font-weight:600;color:var(--ink-g);padding:14px}
.lk{display:flex;align-items:center;padding:13px 14px;gap:8px}.lk+.lk{border-top:1px solid var(--line)}
.lk .ic{flex:none;width:36px;height:36px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:17px;color:var(--ink-g)}
.lk b{font-size:16px;font-weight:600}.lk .a{margin-left:auto;color:var(--ink4);font-size:18px}
.rs{padding:11px 14px;border-top:1px solid var(--line)}.rs:first-child{border-top:0}
.rs .m{display:flex;align-items:center;gap:10px}.rs .m .n{flex:1;font-size:16px;font-weight:700}
.rs .m .st{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}.rs .m .st u{text-decoration:none;font-size:11px;font-weight:600;color:var(--ink3);margin-left:2px}.rs .m .st.no{color:var(--ink4);font-weight:600}
.rs .ot{margin-top:8px;padding-left:18px}.rs .ot small.h{display:block;font-size:11px;color:var(--ink3);font-weight:600;margin-bottom:4px}
'''
BKL='‹ 返回'
def cardc(inner,cls='nb',extra=''): return '<div class="card2 %s" style="%s">%s</div>'%(cls,extra,inner)
def dlg(t,c,bts,skel=False):
    body='<div class="t">%s</div>'%t if t else ''
    if skel: body+='<div class="skel"></div><div class="skel" style="width:60%;margin-left:auto;margin-right:auto"></div>'
    elif c: body+='<div class="c">%s</div>'%c
    return '<div class="sp2"></div><div class="dlg">%s<div class="bt">%s</div></div>'%(body,''.join('<div class="btn %s">%s</div>'%(k,x) for x,k in bts))
UNK=lambda form: '<div class="sp2"></div><div class="act"><div class="it">还没确认是否提交上%s</div><div class="it" style="color:var(--ink-g)">查看这张单现在的状态</div><div class="it" style="color:var(--ink-g)">再交一次</div><div class="it" style="color:var(--ink-g)">转运维核实</div><div class="it" style="color:var(--ink3)">取消</div></div>'%('，填的内容都还在' if form else '')
def dock3(cells,main,sub=None,fd=None,bad=False,off=False):
    return '<div class="dock tall"><div class="sm">%s</div>%s<div class="save%s">%s</div>%s</div>'%(cells,('<div class="fd%s">%s</div>'%(' bad' if bad else '',fd)) if fd else '',' off' if off else '',main,'')
def dock3b(cells,main,fd=None,bad=False,off=False):
    # 数格一行、说明一行、主按钮整宽
    f='<div class="fd%s">%s</div>'%(' bad' if bad else '',fd) if fd else ''
    return '<div class="dock tall"><div class="sm">%s</div>%s<div class="save%s" style="flex:1 1 100%%">%s</div></div>'%(cells,f,' off' if off else '',main)
DOC='<svg width="52" height="52" viewBox="0 0 64 64" fill="none" stroke="#46594E" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 1px 0 rgba(255,255,255,.7))"><path d="M18 8h20l12 12v34a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z"/><path d="M38 8v12h12"/><path d="M32 46V32M25 38l7-7 7 7"/></svg>'
def pickblock(btn,w=280):
    return '<div style="text-align:center;padding:96px 0 34px"><div class="eg">%s</div></div><div style="display:flex;justify-content:center"><div class="btn" style="width:%dpx;height:52px;font-size:17px">%s</div></div>'%(DOC,w,btn)
def ERRW(t): return ERR(t)
def WARN(t): return '<div class="card2 gw" style="margin:0 0 10px"><div class="ln" style="padding:11px 16px;line-height:1.45"><span class="dot d-w" style="flex:none"></span><b style="font-weight:600">%s</b></div></div>'%t
DD=lambda inner: '<div style="padding-bottom:150px">'+inner+'</div>'

# ======================= outimport =======================
TTL1='导入出库清单'
def O_pick():
    t=pg(h1(TTL1)+pickblock('选出库清单（Excel）'),back=BKL)+mk(1,350,300)
    return frame('','导入出库清单 · 选文件（入口态＝空态）',t,['入口态：一块无字玻璃图标＋一枚主胶囊「选出库清单（Excel）」（wxml:7-9）；页面无列表，不出「暂无」类句式；识别前不出任何字段'])
def O_parsefail():
    t=pg(h1(TTL1)+pickblock('选出库清单（Excel）')+'<div style="height:14px"></div>'+ERR('服务暂不可用，请稍后再试或联系管理员'),back=BKL)+mk(1,350,520)
    return frame('','导入出库清单 · 识别失败',t,['识别失败：错误行在按钮下方（wxml:10，原文 js:128）；不出任何数字，不写 0、不写「暂无」；识别中「上传中」「识别中」仍是系统加载提示，不改'])
def segrow(k,items,on): return sec(k)+seg(items,on)
def head_card():
    return cardc(rowk('客户名称','山西某某建设有限公司')+rowk('业务经理','李某某',a=True)+rowk('项目名称','汾河路 3 号楼')+rowk('项目地址','晋中市榆次区某某路 18 号')+rowk('出库日期','2026-10-03',a=True)+rowk('单号','SFC-1003'),'nb','padding:0')
def item_card(raw,spec,pcs,price,wt,heat,bad=False,noprice=False):
    ph=lambda x:'<span style="color:var(--ink4);font-weight:400">—</span>'
    sp=('<span style="color:var(--out);font-weight:600">选规格</span>' if bad else spec)
    pr=ph('') if noprice else price
    grid='<div style="padding:10px 16px 12px">'+nq(('件数',pcs,'件'),('销售单价',pr,'' if noprice else '元/吨'),('理论重量',wt,'吨'))+'</div>'
    top='<div class="rw"><span style="flex:1;min-width:0">原文：%s</span>%s</div>'%(raw,gc('删除','e'))
    return cardc(top+rowk('规格',sp,a=True)+grid+rowk('炉批号',heat if heat else '<span style="color:var(--ink4);font-weight:400">—</span>'),'ge' if bad else 'nb','padding:0')
def stat_grid(total,un): return '<div style="width:62%%;padding:0 4px 10px">%s</div>'%nq(('共',str(total),'行'),('规格待选',str(un),'行'),c=2)
SUMC=lambda p,w,n: nq(('件数',str(p),'件'),('理论重量',w,'吨'),('共',str(n),'行'))
def O_preview(cls=''):
    body=(segrow('发货方式',['出库','直发'],0)+segrow('业务类型',['对内保供','对外销售'],0)+segrow('回款方式',['先款后货','先货后款'],0)
          +head_card()+'<div style="height:12px"></div>')
    t=pg(h1(TTL1)+body,back=BKL)+dock3b(SUMC(5,'1.200',3),'提交出库计划')
    if not cls: t+=mk(1,350,100)+mk(2,350,330)+mk(3,350,740)
    lg=None if cls else ['三组选择＝三条无色玻璃分段控件，标签在上：发货方式（出库／直发）、业务类型（对内保供／对外销售）、回款方式（先款后货／先货后款，仅对内保供出现，wxml:34）','客户资料一块无色玻璃分组：客户名称、业务经理（选择器）、项目名称、项目地址、出库日期、单号；输入位空时只写字段名','悬浮坞：件数／理论重量／共 三格对齐，主胶囊「提交出库计划」（直发时为「提交直发计划」）']
    return frame(cls,'导入出库清单 · 核对（有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def O_rows():
    wl=WARN('有 1 行缺少重量，提交时将跳过')
    t=pg('<div style="height:34px"></div>'+wl+stat_grid(3,1)
         +item_card('HRB400E Φ25 9m','HRB400E Φ25','40','3,150','0.980','2610-A1')
         +item_card('HRB400E 18*9','', '60','','—','',bad=True,noprice=True)
         +ERR('还有 1 行规格没选，红色那几行点一下规格选一个')+'',back='')+dock3b(SUMC(100,'0.980',3),'提交出库计划')
    t=t.replace('<div class="pg" style="padding-top:2px">','<div class="pg" style="padding-top:14px">')
    return frame('','导入出库清单 · 核对行（规格待选＋校验提示）',t+mk(1,350,100)+mk(2,350,300)+mk(3,350,480),['琥珀提示（wxml:83）；多车合并提示同式「清单含 N 辆车（…），合并为一份计划」（wxml:80）；统计行改数格（wxml:87-88）','每一行是一块无色玻璃：原文＋「删除」胶囊；规格没对上的行整块着淡红玻璃，「选规格」红字（wxml:99）；件数／销售单价／理论重量一组数格，单位随数','点提交后的校验句（js:189）；其余同式，见规格出处表（js:183-193）'])
def O_reset():
    t=pg(h1(TTL1)+segrow('发货方式',['出库','直发'],0)+head_card(),back=BKL)+dlg('重新选文件？','已填的单价和改动会清空。',[('取消','line'),('清空重选','dg')])
    return frame('','导入出库清单 · 重新选文件确认',t+mk(1,350,260),['已填过单价才会弹（js:256-262）；危险键用深红胶囊（js:258 danger）；取消＝系统默认'])
def O_unk():
    t=pg(h1(TTL1)+segrow('发货方式',['出库','直发'],0)+head_card(),back=BKL)+UNK(True)+mk(1,350,420)
    return frame('','导入出库清单 · 结果未明（表单类）',t,['提交超时：共用层半屏原文（api.js:298 unknownSheet）；本页走 alert(…{form:true})（js:249），属表单类，标题多一句「填的内容都还在」；三项与「取消」原文不改'])
def O_fail():
    t=pg(h1(TTL1)+segrow('发货方式',['出库','直发'],0)+head_card(),back=BKL)+dlg('提交失败','',[('确定','')],skel=True)
    return frame('','导入出库清单 · 提交失败（弹窗）',t+mk(1,350,300),['明确失败：标题「提交失败」＋服务端原话（js:250，只有一个确认键）；原话文字不在图里伪造，用灰条示意。近似重复时（js:234）标题为空、内容为服务端原话、两键「先不提」「仍要新建」，同此式'])
def O_done():
    d='<div class="card2 dk hd2" style="margin-top:6px"><div class="k">计划已提交</div><div class="ti" style="font-size:30px;font-variant-numeric:tabular-nums;letter-spacing:.5px">SFC-1003-07</div><div style="margin-top:6px;font-size:15px;font-weight:600">出库计划 · 等领导审批</div><div style="margin-top:14px">'+nq(('件数','5','件'),('理论重量','1.200','吨'))+'</div></div>'
    t=pg(h1(TTL1)+d+'<div style="height:14px"></div>'+rk(('查看计划列表','')),back='')+'<div style="text-align:center" class="bk">再导一份</div>'.replace('<div','<div style="margin-top:-6px"',0)
    t=pg(h1(TTL1)+d+'<div style="height:14px"></div><div style="display:flex;justify-content:center"><div class="btn" style="width:280px">查看计划列表</div></div><div class="bk">再导一份</div>',back='')
    return frame('','导入出库清单 · 提交成功',t+mk(1,350,120)+mk(2,350,400),['成功态（wxml:140-150）：深玻璃块「计划已提交」＋单号大字＋「出库计划 · 等领导审批」；「合计 N 件 · X 吨」改数格；主胶囊「查看计划列表」，文字键「再导一份」','提交瞬间的描线对勾「计划已提交」（oksign，js:245）沿用，不改'])
def O_deny():
    t=pg('<div style="height:260px"></div>',back='')+'<div class="tst" style="top:330px">这一页不归你的岗位</div>'
    return frame('','导入出库清单 · 非业务经理（无权）',t,['guardPage 只放行业务经理与运维（js:54；role.js:159 toast 原文），其余岗位先看到一句提示、600ms 后回本岗首页；页面内容整块不出'])
def main_o():
    write('24-outimport',[O_pick(),O_parsefail(),O_preview(),O_rows(),O_reset(),O_unk(),O_fail(),O_done(),O_deny(),O_preview('lite')])

# ======================= saleinvoice =======================
TTL2='销项发票导入'
INV=[('12345678','2026-10-02','山西某某建设有限公司','126,000.00'),('87654321','2026-10-03','晋城某某工程有限公司','48,500.00')]
def S_pick(cls=''):
    l=cardc('<div class="lk"><span class="ic ib">▤</span><b>导入开票文件</b><span class="a">›</span></div><div class="lk"><span class="ic ib">◉</span><b>拍照识别发票</b><span class="a">›</span></div>','nb','padding:0;margin-top:8px')
    t=pg(h1(TTL2)+l,back=BKL)
    if not cls: t+=mk(1,350,130)+mk(2,350,190)
    lg=None if cls else ['两个入口＝一块无色玻璃分组，每行左侧玻璃图标块、右侧›：导入开票文件、拍照识别发票（wxml:9-20）；不写任何提示语（wxml:7 已删）','只有业务经理（与运维）有这两行；其余岗位整块不出，见只读帧']
    return frame(cls,'销项发票导入 · 选来源 · 业务经理',t,lg)
def S_list():
    r=''.join('<div class="sp"><div class="n">%s<small>%s</small></div><b style="font-variant-numeric:tabular-nums">%s<small style="font-size:11px;font-weight:500"> 元</small></b></div>'%(a,b+' · '+c,d) for a,b,c,d in INV)
    t=pg(h1(TTL2)+sec('识别到 2 张发票')+cardc(r,'nb','padding:0')+'<div class="bk" style="margin-top:6px">‹ 重选</div>',back='')
    return frame('','销项发票导入 · 多张票先选一张',t+mk(1,350,110)+mk(2,350,200),['「识别到 N 张发票」作分组标题（wxml:40）；每张一行：票号、「日期 · 购买方」、右侧价税合计＋元；未识别写「票号未识别」「日期未识别」「未识别」（wxml:44-47）','「‹ 重选」文字键（wxml:103）'])
def inv_head(a=INV[0]):
    return ('<div class="card2 dk hd2"><div class="k">票面信息</div><div style="margin-top:8px;font-size:12px;opacity:.82">购买方</div><div style="font-size:16px;font-weight:700;margin-top:2px;line-height:1.35">%s</div><div style="margin-top:12px">'%a[2]
            +nq(('发票号码',a[0]),('开票日期',a[1]))+'</div><div style="margin-top:12px;font-size:11px;font-weight:600;opacity:.82">价税合计</div><div style="font-size:32px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.2">%s</div></div>'%a[3])
ORD=[('JH-0925','2026-09-25','12.500','68,000.00',1),('JH-0928','2026-09-28','10.800','58,000.00',1),('JH-1001','2026-10-01','8.200','44,500.00',0)]
def orders(on=None,off=False):
    h=''
    for i,(c,d,w,a,_) in enumerate(ORD):
        o=(_ if on is None else on[i])
        h+='<div class="od"><span class="ck %s"></span><div class="o1"><b>%s</b><div style="margin-top:5px">%s</div></div><span class="am">%s</span></div>'%('on' if o else '',c,mini(('日期',d),('吨数',w)),a)
    return cardc(h,'nb','padding:0')
def S_match(cls='',diff=False):
    on=[1,1,0] if not diff else [1,1,1]
    cells=nq(('已选','2' if not diff else '3','单'),('金额','126,000.00' if not diff else '170,500.00','元'),c=2)
    fd='与票面一致' if not diff else '与票面差 +44,500.00 元'
    t=pg(inv_head()+sec('这张票覆盖的提货申请单')+orders(on)+'<div class="bk">‹ 重选</div><div style="height:110px"></div>',back='')+dock3b(cells,'回填',fd,bad=diff)
    if not cls and not diff: t+=mk(1,350,90)+mk(2,350,420)+mk(3,350,720)
    lg=None if (cls or diff) else ['票面信息＝深玻璃块：购买方、号码／日期数格、价税合计大数（wxml:54-60）','提货申请单＝一块玻璃分组，圆形勾选；金额靠右；预勾规则不改（js:181）','悬浮坞：已选／金额数格＋核对句（wxml:84-87）＋主胶囊「回填」']
    return frame(cls,'销项发票导入 · 挑单回填（有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def S_confirm():
    on=[1,1,1]
    cells=nq(('已选','3','单'),('金额','170,500.00','元'),c=2)
    t=pg(inv_head()+sec('这张票覆盖的提货申请单')+orders(on),back='')+dock3b(cells,'回填','与票面差 +44,500.00 元',bad=True)
    t+=dlg('回填销项发票','所选单据合计 170,500.00 元，与票面 126,000.00 元差 +44,500.00 元。仍要回填？',[('取消','line'),('回填','')])
    return frame('','销项发票导入 · 有差额的回填确认',t+mk(1,350,300),['有差额时的确认弹窗（js:218-222）：标题「回填销项发票」，主键「回填」；无差额时内容为「把发票 N 回填到 N 张提货申请单上？」同式。差额行用淡红（wxml:85）'])
def S_empty():
    t=pg(inv_head()+sec('这张票覆盖的提货申请单')+exb('没有待开票的提货申请单')+'<div class="bk">‹ 换一张发票</div>',back='')
    return frame('','销项发票导入 · 没有可选单（空态）',t+mk(1,350,400)+mk(2,350,640),['空态句式原文：「没有待开票的提货申请单」（wxml:74，emptydraw）；此时不出底栏（wxml:78），返回键改写「‹ 换一张发票」（wxml:103）'])
def S_unk():
    cells=nq(('已选','2','单'),('金额','126,000.00','元'),c=2)
    t=pg(inv_head()+sec('这张票覆盖的提货申请单')+orders(),back='')+dock3b(cells,'回填','与票面一致')+UNK(False)+mk(1,350,420)
    return frame('','销项发票导入 · 回填结果未明',t,['共用层半屏原文（api.js:298），回填属按钮类，不加「填的内容都还在」。注意：现页 js:137 只在页底出红字「还没确认是否提交上」，未接共用层三项——见规格「待代码核」'])
def S_done():
    d='<div class="card2 dk hd2" style="margin-top:6px"><div class="ti" style="margin-top:0">已回填 2 张提货申请单</div><div style="margin-top:10px;font-size:14px;line-height:1.5">发票 12345678 已记到 2 张提货申请单上</div></div><div style="height:16px"></div><div style="display:flex;justify-content:center"><div class="btn" style="width:280px">继续导入下一张</div></div>'
    t=pg(h1(TTL2)+d,back='')
    return frame('','销项发票导入 · 回填成功',t+mk(1,350,130)+mk(2,350,260),['成功态（wxml:94-100）：深玻璃块两行原文＋主胶囊「继续导入下一张」；有已记别票的单时另弹「有 N 张没回填」，见状态帧'])
def S_ro():
    r=''.join('<div class="sp"><div class="n">%s<small>%s</small></div><div style="text-align:right"><b style="font-variant-numeric:tabular-nums">%s<small style="font-size:11px;font-weight:500"> 元</small></b><div style="margin-top:4px">%s</div></div></div>'%(a,b+' · '+c,d,gc(n+' 单')) for (a,b,c,d),n in zip(INV,['3','1']))
    t=pg(h1(TTL2)+'<div style="height:6px"></div>'+cardc(r,'nb','padding:0'),back=BKL)+mk(1,350,130)+mk(2,350,200)
    return frame('','销项发票导入 · 只读列表（领导／不能回填的岗）',t,['入口两行整块不出，只出已回填过的发票（wxml:26-31，不能点）：票号、「日期 · 购买方」、右侧金额＋元；「N 单」由行尾「· N 单」改成小胶囊，范围按权限表（领导按单位）','没有金额的写「未识别」，没日期写「日期未识别」'])
def S_rofail():
    t=pg(h1(TTL2)+ERR('没加载出来，点此重试')+'<div class="sk"></div><div class="sk"></div>',back=BKL)+mk(1,350,130)
    return frame('','销项发票导入 · 读取失败（只读）',t,['读不到：原文「没加载出来，点此重试」（wxml:32），整行可点；不出列表，不写「还没有识别过的发票」，也不写 0'])
def S_roempty():
    return frame('','销项发票导入 · 空态（只读）',pg(h1(TTL2)+exb('还没有识别过的发票'),back=BKL)+mk(1,350,300),['空态原文「还没有识别过的发票」（wxml:33）；取数中不出这句（js:39）'])
def S_deny():
    return frame('','销项发票导入 · 无权（库管、物采）',pg(h1(TTL2)+exb('这一页你看不到'),back=BKL)+mk(1,350,300),['库管、物采：权限表无 qSaleInvoiceDone，整页只写原文「这一页你看不到」（wxml:24）；入口与列表都不出'])
def S_stale():
    s='<div class="card2 gw" style="margin:6px 0 10px"><div class="ln" style="padding:12px 16px"><span class="dot d-w"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">数据截至 10-02 18:00</b><span class="tag w" style="margin-left:auto">刷新</span></div></div>'
    r=''.join('<div class="sp"><div class="n">%s<small>%s</small></div><b style="font-variant-numeric:tabular-nums">%s<small style="font-size:11px;font-weight:500"> 元</small></b></div>'%(a,b+' · '+c,d) for a,b,c,d in INV[:1])
    t=pg(h1(TTL2)+s+'<div style="opacity:.62">'+cardc(r,'nb','padding:0')+'</div>',back=BKL)+mk(1,350,140)
    return frame('','销项发票导入 · 旧数据过期（只读，待审核定）',t,['手册 04 P05：有旧内容保留并写来源时间，按钮禁用；「数据截至」「刷新」为新增句式，沿用 22／23 号稿，待审核定；现页取数失败会清空列表，此帧为设计扩展，需代码核'])
def S_parsefail():
    t=pg(h1(TTL2)+ERR('没能识别这份发票。')+cardc('<div class="lk"><span class="ic ib">▤</span><b>导入开票文件</b><span class="a">›</span></div><div class="lk"><span class="ic ib">◉</span><b>拍照识别发票</b><span class="a">›</span></div>','nb','padding:0;margin-top:2px'),back=BKL)+mk(1,350,130)
    return frame('','销项发票导入 · 识别失败',t,['识别失败（js:141）：错误行在入口上方，入口保留可再选；其他失败句：服务端业务原话照显示，部署类才写「服务暂不可用，请稍后再试或联系管理员」（js:135-137）'])
def S_conf():
    t=pg(h1(TTL2)+inv_head(),back=BKL)+dlg('有 1 张没回填','JH-0925 已经记着别的发票号，没有覆盖。确要换票，请在单据详情先取消开票标记再回填。',[('确定','')])
    return frame('','销项发票导入 · 部分没回填（弹窗）',t+mk(1,350,300),['有单已记别的票号（js:233-236）：标题「有 N 张没回填」，内容原文，只有一个确认键。无权回填的岗位点回填会弹「无权回填」「销项发票由业务经理回填。」（js:214），回填键本身已灰'])
def main_s():
    write('24-saleinvoice',[S_pick(),S_list(),S_match(),S_confirm(),S_empty(),S_unk(),S_done(),S_match('lite')])
    write('24-saleinvoice-只读与状态',[S_ro(),S_rofail(),S_roempty(),S_deny(),S_parsefail(),S_conf()])

# ======================= lookup =======================
TTL3='查库存'
def L_pick():
    t=pg(h1(TTL3)+'<div style="text-align:center;padding:96px 0 30px"><div class="eg">%s</div></div><div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="btn" style="width:280px;height:52px;font-size:17px">选 Excel 清单</div><div class="btn line" style="width:280px;height:52px;font-size:17px">选清单图片</div></div>'%DOC,back=BKL)
    return frame('','查库存 · 选清单（入口态＝空态）',t+mk(1,350,300)+mk(2,350,370),['入口态：无字玻璃图标＋两枚胶囊「选 Excel 清单」「选清单图片」（wxml:7-12）；一主一次；不写说明语'])
def L_res(cls=''):
    sumg='<div style="width:70%%;margin:4px 0 12px">%s</div>'%nq(('共','3','项'),('有货','2','项'),c=2)
    def one(n,has,stock,others=None):
        st='<span class="st">%s<u>吨</u></span>'%stock if has else '<span class="st no">无货</span>'
        dot='<span class="dot %s" style="margin:0"></span>'%('d-i' if has else 'd-g')
        ot=''
        if others: ot='<div class="ot"><small class="h">同直径其他定尺</small>'+nq(*[(a,b,'吨') for a,b in others])+'</div>'
        return '<div class="rs"><div class="m">%s<span class="n">%s</span>%s</div>%s</div>'%(dot,n,st,ot)
    rows=one('HRB400E Φ25',1,'80.000',[('Φ25 9m','12.000'),('Φ25 12m','6.500')])+one('HRB400E Φ22',0,'')+one('HRB400E Φ18',1,'24.600')
    t=pg(h1(TTL3)+'<div style="font-size:15px;font-weight:600;margin:0 4px 8px">10月出库清单</div>'+sumg+cardc(rows,'nb','padding:0')+'<div class="bk">再查一份</div>',back=BKL)
    if not cls: t+=mk(1,350,130)+mk(2,350,190)+mk(3,350,420)
    lg=None if cls else ['文件名（不带扩展名，js:52）＋「共 N 项」「N 项有货」改数格（wxml:20）','每项一行：有货＝绿玻璃珠＋吨数大字靠右；无货＝灰珠＋灰字「无货」（wxml:26）；「同直径其他定尺」下的各定尺各占一格，不再用「·」串联（wxml:29）','文字键「再查一份」（wxml:33）']
    return frame(cls,'查库存 · 结果（有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def L_empty():
    sumg='<div style="width:70%;margin:4px 0 6px">'+nq(('共','0','项'),('有货','0','项'),c=2)+'</div>'
    t=pg(h1(TTL3)+'<div style="font-size:15px;font-weight:600;margin:0 4px 8px">10月出库清单</div>'+sumg+exb('清单里没认出规格')+'<div class="bk">再查一份</div>',back=BKL)
    return frame('','查库存 · 清单里没认出规格（空态）',t+mk(1,350,300),['现页空态原文「清单里没认出规格」（wxml:21），沿用现页，不另写「暂无」句；「再查一份」保留'])
def L_fail():
    t=pg(h1(TTL3)+'<div style="height:6px"></div>'+ERR('服务暂不可用，请稍后再试或联系管理员')+'<div style="text-align:center;padding:60px 0 30px"><div class="eg">%s</div></div><div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="btn" style="width:280px;height:52px">选 Excel 清单</div><div class="btn line" style="width:280px;height:52px">选清单图片</div></div>'%DOC,back=BKL)
    return frame('','查库存 · 读取失败',t+mk(1,350,130),['失败原文（js:77、wxml:14）：错误行在入口上方，入口保留可再选；不出任何吨数，不写「无货」「0」，也不写「暂无」'])
def L_ai():
    t=pg(h1(TTL3)+'<div style="height:6px"></div><div class="card2 ge" style="margin:12px 0"><div class="ln" style="padding:13px 16px;flex-direction:column;align-items:stretch"><div class="skel" style="margin:4px 0"></div><div class="skel" style="margin:4px 0;width:62%"></div></div></div>'
         +'<div class="card2 gn" style="margin:0 0 12px"><div class="ln" style="padding:12px 16px;line-height:1.5;font-size:13px;color:var(--ink2);align-items:flex-start"><span class="dot d-i" style="flex:none;margin-top:6px"></span>AI 提示：AI 看着像：Φ25、Φ18。把清单的规格写成这种格式再查（AI 建议，需人工确认）（仅提示，不影响操作）</div></div>'
         +'<div style="text-align:center;padding:30px 0 30px"><div class="eg">%s</div></div><div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="btn" style="width:280px;height:52px">选 Excel 清单</div><div class="btn line" style="width:280px;height:52px">选清单图片</div></div>'%DOC,back=BKL)
    return frame('','查库存 · 没认出钢筋规格（Excel）＋AI 提示',t+mk(1,350,130)+mk(2,350,230),['服务端业务原话（d.msg，js:67；兜底「查库失败」），原话不在图里伪造，灰条示意；只有 Excel 且原话含「认出钢筋规格」时才追加 AI 提示行（js:68、wxml:15），文字为 ai-note 组件原文与 js:88 句式','AI 提示只提示、不替人查；闻喜库不进本页（js:22）'])
def main_l():
    write('24-lookup',[L_pick(),L_res(),L_empty(),L_fail(),L_ai(),L_res('lite')])
def main():
    main_o(); main_s(); main_l()
if __name__=='__main__': main()
