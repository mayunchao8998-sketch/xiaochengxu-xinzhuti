# -*- coding: utf-8 -*-
# 27 binder / vehicle / request / reqverify / register / welcome 无图页补画。
# 文案只取现 wxml/js 原文；新帧句式一律在规格「待审核定」单列。数据均为合成。
from common import *
import common
from p24 import *
common.CSS+='''
.shp{position:absolute;left:8px;right:8px;bottom:8px;z-index:41;border-radius:34px;padding:18px 16px 16px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.80),rgba(246,246,244,.66));backdrop-filter:blur(30px) saturate(1.7);-webkit-backdrop-filter:blur(30px) saturate(1.7);border:1px solid rgba(255,255,255,.8);box-shadow:inset 0 1.5px 0 #fff,0 -8px 40px rgba(30,36,40,.22)}
.shp .t{font-size:18px;font-weight:700;text-align:center}.shp .s{font-size:13px;color:var(--ink3);text-align:center;margin:2px 0 10px;font-variant-numeric:tabular-nums}
.lite .shp{background:#F6F6F4;backdrop-filter:none;border:1px solid #D2D4D2;box-shadow:none}
.bk2{display:flex;gap:10px;padding:2px 14px 14px}.bk2 .btn{flex:1;height:42px;font-size:15px}
.bkn{padding:0 16px 10px;font-size:13px;color:var(--ink2);line-height:1.45}
.bkh{display:flex;align-items:center;padding:14px 16px 6px}.bkh b{font-size:17px;font-weight:700}.bkh .gcap{margin-left:auto}
.vh{padding:4px 4px 10px}.vh .pl{font-size:30px;font-weight:700;letter-spacing:1px}.vh .vs{font-size:13px;color:var(--ink3);margin-top:2px;font-variant-numeric:tabular-nums}
.tp{padding:12px 14px}.tp+.tp{border-top:1px solid var(--line)}
.tp .l1{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}.tp .l1 .gcap{margin-left:auto}
.tp .l2{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:16px;font-weight:700}
.tp .l2 small{font-size:12px;font-weight:500;color:var(--ink3);margin-left:auto;font-variant-numeric:tabular-nums}
.tp .sp3{margin-top:8px;padding:8px 10px 6px;border-radius:14px;background:rgba(60,66,72,.05)}.tp .sp3 .sn{font-size:13px;font-weight:600;margin-bottom:4px}
.tp .zn{margin-top:8px;font-size:12px;color:var(--ink3)}
.lite .tp .sp3{background:#F1F2F0}
.vc{padding:14px 16px}.vc+.vc{border-top:1px solid var(--line)}
.vc .t{font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px}.vc .t small{margin-left:auto;font-size:12px;color:var(--ink3);font-weight:500;font-variant-numeric:tabular-nums}
.vc .r{font-size:14px;color:var(--ink);margin-top:6px;line-height:1.45}.vc .r.g{font-size:12px;color:var(--ink3)}
.wpass{border-radius:26px;padding:16px 18px 14px;color:#fff;margin-bottom:12px;background:var(--noise),linear-gradient(160deg,rgba(104,116,124,.95),rgba(58,68,76,.97));border:1px solid rgba(255,255,255,.45);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.55),0 10px 28px rgba(30,36,40,.22)}
.wpass .tp1{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}.wpass .tp1 .gcap{margin-left:auto;background:rgba(255,255,255,.22);color:#fff;border-color:rgba(255,255,255,.4)}
.wpass .nm{font-size:26px;font-weight:700;margin-top:16px}.wpass .nm.phd{opacity:.5}.wpass .rl{font-size:14px;opacity:.86;margin-top:2px;min-height:19px}
.wpass .ln2{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:14px;font-variant-numeric:tabular-nums}
.lite .wpass{background:#56606A;backdrop-filter:none;box-shadow:none}
.ro{display:flex;align-items:center;padding:12px 14px;gap:12px}.ro+.ro{border-top:1px solid var(--line)}
.ro .rci{flex:none;background:rgba(255,255,255,.5);border:1px solid rgba(255,255,255,.7);width:32px;height:32px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:var(--ink-g)}
.ro .rcn{flex:1;font-size:16px;font-weight:600}
.rd{flex:none;width:24px;height:24px;border-radius:12px;border:1.5px solid var(--ink4);box-sizing:border-box;background:rgba(255,255,255,.5)}
.rd.on{border:7px solid #46594E;background:#fff}
.fe{padding:4px 16px 8px;font-size:13px;color:var(--out);font-weight:600}
.ag{display:flex;gap:10px;align-items:flex-start;padding:6px 4px 10px;font-size:13px;color:var(--ink2);line-height:1.5}
.ag u{text-decoration:none;color:var(--ink-g);font-weight:600}
.sub1{padding:15px 0;text-align:center;font-weight:700;font-size:16px;border-radius:26px;margin:10px 0 0}
.bar{display:flex;align-items:center;gap:8px;padding:11px 16px;font-size:13px;color:var(--ink2)}.bar b{margin-left:auto;color:var(--ink-g);font-weight:600}
.cd{font-size:30px;font-weight:700;letter-spacing:6px;text-align:center;padding:14px 0 4px;font-variant-numeric:tabular-nums}
.wbg{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 18%,#8C969C 0%,#5C666E 46%,#3A444C 100%)}
.wbg svg{position:absolute;left:50%;top:84px;transform:translateX(-50%);opacity:.9}
.wv{position:absolute;left:24px;right:24px;top:392px;text-align:center;padding:20px 18px 16px;border-radius:30px;background:var(--noise),linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.14));backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.55);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),0 14px 36px rgba(20,26,30,.3);color:#fff}
.wv .m{font-size:22px;font-weight:700}.wv .h{font-size:14px;margin-top:8px;opacity:.9;line-height:1.5}.wv .d{font-size:12px;margin-top:12px;opacity:.62}
.wv .nb2{display:inline-block;margin-top:14px;padding:11px 26px;border-radius:24px;font-weight:700;font-size:15px;background:rgba(255,255,255,.26);border:1px solid rgba(255,255,255,.6)}
.lite .wbg{background:#4A545C}.lite .wv{background:#5E6870;backdrop-filter:none;border:1px solid #8A949B;box-shadow:none}.lite .wv .nb2{background:#6F7A82}
.wn{position:absolute;left:0;right:0;top:600px;text-align:center;color:#fff}
.mt{font-size:13px;color:var(--ink3);padding:0 16px 8px}
'''
import os,subprocess
def write(name,frames,H=1240,S=1):
    html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="v2.css"><style>%s</style></head><body><div class="board">%s</div></body></html>'%(common.CSS,''.join(frames))
    open(name+'.html','w',encoding='utf-8').write(html)
    out=os.path.abspath('../'+name+'.png'); n=len(frames)
    w=40*2+n*(375+46)+(n-1)*40+n*20
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=%s'%S,'--window-size=%d,%d'%(w,H),'--screenshot='+out,'file://'+os.path.abspath(name+'.html')],capture_output=True)
    print(out)
def split(name,frames,k=3):
    for i in range(0,len(frames),k):
        write('%s-分图%s'%(name,'ABCDEFG'[i//k]),frames[i:i+k],S=1.5)
common.CSS+='.ph:has(.wbg) .sb{color:#fff}'
TOWER='<svg width="150" height="230" viewBox="0 0 150 230" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-linejoin="round"><path d="M75 8v22M62 30h26v26H62zM52 56h46v34H52zM40 90h70v52H40zM28 142h94v70H28z"/><path d="M75 212v-30M60 212v-18h30v18" /></svg>'
def sh(t,s,inner): return '<div class="sp2"></div><div class="shp"><div class="t">%s</div>%s%s</div>'%(t,'<div class="s">%s</div>'%s if s else '',inner)
BTN=lambda t,k='',st='': '<div class="btn %s" style="%s">%s</div>'%(k,st,t)
def stale(t): return '<div class="card2 gn" style="margin:6px 0 10px"><div class="ln" style="padding:12px 16px"><span class="dot d-g"></span><b style="font-weight:600;font-variant-numeric:tabular-nums">%s</b><span class="tag" style="margin-left:auto">刷新</span></div></div>'%t
TOAST=lambda t,top=330:'<div class="tst" style="top:%dpx">%s</div>'%(top,t)

# ============================ binder ============================
TB1='装订清单'
YM='2026 年 10 月'
def mhead(): return seg(['本月','上月'],0)+cardc(rowk('月份',YM,a=True),'nb','padding:0;margin-top:10px')
def outcard(state='open',can=True,dim=False):
    if state=='done':
        cells=nq(('出库单','24','张'),('已齐','24','张'),('缺盖章件','0','张'),('缺闻喜库照片','0','张'))
        note='本月出库单已标记装订（李某某）'; stp=gc('已装订'); bt=BTN('导出出库单清单','line')+(BTN('撤销装订','line') if can else '')
    elif state=='ready':
        cells=nq(('出库单','24','张'),('已齐','24','张'),('缺盖章件','0','张'),('缺闻喜库照片','0','张'))
        note='都齐了，可以装订'; stp=gc('已齐'); bt=BTN('导出出库单清单','line')+(BTN('标记为已装订','') if can else '')
    else:
        cells=nq(('出库单','24','张'),('已齐','21','张'),('缺盖章件','2','张'),('缺闻喜库照片','1','张'))
        note='有 3 张还没传齐'; stp=''; bt=BTN('导出出库单清单','line')+(BTN('标记为已装订','dis') if can else '')
    return cardc('<div class="bkh"><b>出库单</b>%s</div><div style="padding:4px 16px 8px">%s</div><div class="bkn">%s</div><div class="bk2">%s</div>'%(stp,cells,note,bt),'nb','padding:0;margin-top:12px'+(';opacity:.62' if dim else ''))
def pickcard(dim=False):
    cells=nq(('提货单','18','张'),('已传盖章提货单','16','张'),('缺盖章提货单','2','张'))
    return cardc('<div class="bkh"><b>提货单</b></div><div style="padding:4px 16px 8px">%s</div><div class="bkn">有 2 张还没传盖章提货单</div><div class="bk2">%s</div>'%(cells,BTN('导出提货单清单','line')),'nb','padding:0;margin-top:12px'+(';opacity:.62' if dim else ''))
def rentry(): return cardc('<div class="lk"><span class="ic ib">▤</span><b>收发存报表</b><span class="a" style="font-size:14px;color:var(--ink3)">导出 Excel ›</span></div>','nb','padding:0;margin-top:12px')
def B_main(cls='',can=True,state='open'):
    t=pg(h1(TB1)+mhead()+outcard(state,can)+pickcard()+rentry(),back=BKL)
    if not cls: t+=mk(1,350,100)+mk(2,350,200)+mk(3,350,420)+mk(4,350,610)
    lg=None if cls else ['月份：本月／上月两段玻璃分段＋「月份」选择行，行内写「2026 年 10 月」（wxml:11-17；js:17）','出库单一块玻璃：标题＋数格（出库单张数／已齐／缺盖章件／缺闻喜库照片），下面一句状态原话（wxml:29-38）；已齐时右上出「已齐」胶囊、已标记时出「已装订」胶囊（wxml:27-28）；缺件时「标记为已装订」置灰','提货单一块玻璃：数格（提货单张数／已传盖章提货单／缺盖章提货单），一句原话，一枚「导出提货单清单」（wxml:49-63）；提货单只导出不标记','入口一行「收发存报表」，右侧「导出 Excel」，点开半屏（wxml:90-91）']
    return frame(cls,'装订清单 · 有数据 · 库管／运维'+(' · .lite 降级态' if cls else ''),t,lg)
def B_boss():
    t=pg(h1(TB1)+mhead()+outcard('done',False)+pickcard()+rentry(),back=BKL)+mk(1,350,300)
    return frame('','装订清单 · 领导（只读）',t,['领导能看、能导出，但看不到「标记为已装订」「撤销装订」两个键，整颗不出（js:35-36 canMark＝库管／运维）；已装订的出库单只留一句「本月出库单已标记装订（姓名）」（wxml:37）'])
def B_empty():
    t=pg(h1(TB1)+mhead()+exb(YM+'还没有出库单')+'<div style="text-align:center;font-size:13px;color:var(--ink3);margin-top:8px">这个月不用装订</div>',back=BKL)
    return frame('','装订清单 · 空态（这个月没有出库单）',t+mk(1,350,330),['空态原文两句（wxml:75-76，emptydraw），不出数格，不写 0；收发存报表入口仍在底部（wxml:90）'])
def B_fail():
    t=pg(h1(TB1)+mhead()+ERR('没加载出来，点此重试'),back=BKL)+mk(1,350,200)
    return frame('','装订清单 · 读取失败',t,['原文「没加载出来，点此重试」（js:87，wxml:78），整行可点；不出任何张数，不写 0、不写「暂无」；现页失败时 stat 置空（旧数据不保留）'])
def B_stale():
    t=pg(h1(TB1)+stale('数据截至 10-03 08:30')+mhead()+outcard('ready',True,True)+pickcard(True),back=BKL)+mk(1,350,100)
    return frame('','装订清单 · 旧数据过期（待审核定）',t,['手册 04 P05：重取失败时保留上一次的数，写来源时间，「标记为已装订」「撤销装订」按钮禁用，不能凭旧数装订；「数据截至」「刷新」为新增句式；现页读取失败会清空数据（js:87），此帧是设计扩展，见待代码核'])
def B_unmark():
    t=pg(h1(TB1)+mhead()+outcard('done'),back=BKL)+dlg('撤销装订标记','撤销「出库单已装订」？撤销会留痕。',[('取消','line'),('撤销','dg')])+mk(1,350,300)
    return frame('','装订清单 · 撤销装订确认',t,['原文（js:113）；危险键「撤销」深红胶囊；成功 toast「已撤销」、失败「撤销失败」（js:114-115）'])
def B_unk():
    t=pg(h1(TB1)+mhead()+outcard('ready'),back=BKL)+UNK(False)+mk(1,350,420)
    return frame('','装订清单 · 标记结果未明（目标态，待代码核）',t,['共用层半屏原文（api.js:298），标记属按钮类，不加「填的内容都还在」；三项与「取消」原文不改。现页 js:105-106 只弹 toast「还没确认是否提交上」，未出三条出路，见规格「待代码核」'])
def B_ok():
    t=pg(h1(TB1)+mhead()+outcard('done'),back=BKL)+TOAST('已标记装订',250)
    return frame('','装订清单 · 标记成功',t+mk(1,350,250),['成功 toast「已标记装订」（js:104-105）；卡片右上变「已装订」胶囊，按钮换成「撤销装订」；失败 toast「标记失败」；之后又新增单时卡内改写「已标记装订，但之后新增了 N 张单」（wxml:36）'])
def B_sheet():
    body=cardc(rowk('开始','2026-10-01',a=True)+rowk('结束','2026-10-31',a=True),'nb','padding:0;margin-bottom:12px')+BTN('生成收发存报表','','height:50px;font-size:16px')
    t=pg(h1(TB1)+mhead()+outcard('ready'),back=BKL)+sh('收发存报表',YM,body)
    return frame('','装订清单 · 收发存报表半屏',t+mk(1,350,540),['半屏：标题「收发存报表」、副标月份、开始／结束两行日期、主胶囊「生成收发存报表」，生成中改「生成中…」（wxml sheet）；开始晚于结束时 toast「开始日期不能晚于结束日期」（js:64）'])
def B_deny():
    t=pg(h1(TB1)+exb('装订清单由库管导出'),back=BKL)
    return frame('','装订清单 · 无权（业务经理、物采、客户等）',t+mk(1,350,300),['无权整页只写原文「装订清单由库管导出」，底下「‹ 返回」（wxml:5-6）；月份、数格、按钮整块不出'])
def main_b():
    F=[B_main(),B_boss(),B_empty(),B_fail(),B_unmark(),B_unk(),B_ok(),B_sheet(),B_deny(),B_main('lite')]
    write('27-binder',F)
    split('27-binder',F)

# ============================ vehicle ============================
TV='车辆记录'
def vhead(n='12'): return '<div class="vh"><div class="pl">晋 A·12345</div><div class="vs">张某某</div><div class="vs">138 0000 1234</div></div>'+'<div style="padding:0 4px 10px">'+nq(('近 30 天',n,'趟'),('入','7' if n!='0' else '0','趟'),('出','5' if n!='0' else '0','趟'))+'</div>'
def trip(date,dot,tag,dr,code,party,specs,w,state,zone,cs=False):
    sp=''.join('<div class="sp3"><div class="sn">%s</div>%s</div>'%(s,nq(('计划',p,'件'),('实发',a,'件'),('差',d,'件'))) for s,p,a,d in specs)
    return '<div class="tp"><div class="l1">%s%s</div><div class="l2"><span class="dot %s" style="margin:0"></span>%s<b>%s</b><small>%s</small></div><div style="margin-top:2px;font-size:13px;color:var(--ink2)">%s</div>%s<div style="display:flex;align-items:center;margin-top:8px;gap:8px">%s<b style="margin-left:auto;font-size:17px;font-variant-numeric:tabular-nums">%s<small style="font-size:11px;font-weight:500;color:var(--ink3)"> 吨</small></b></div><div class="zn">库区 %s</div></div>'%(date,gc('客户存货') if cs else '',dot,'',dr,code,party,sp,gc(state),w,zone)
def trips(n=2):
    a=trip('10-03','d-i','','出库','SFC-1003-07','山西某某建设有限公司',[('HRB400E Φ25','40','38','−2')],'12.500','已出库','A 区')
    b=trip('10-01','d-g','','入库','JH-1001','建龙钢铁',[('HRB400E Φ18','60','60','0')],'8.200','已入库','B 区',True)
    return cardc(a+(b if n>1 else ''),'nb','padding:0')
def V_main(cls=''):
    seg_=seg(['全部','入库','出库'],0)
    t=pg(vhead()+seg_+'<div style="height:10px"></div>'+trips()+'<div class="bk">显示更早的记录</div>',back=BKL)
    if not cls: t+=mk(1,350,90)+mk(2,350,210)+mk(3,350,330)+mk(4,350,470)
    lg=None if cls else ['车牌大字；司机、电话各占一行不再用「·」串；「近 N 天」「入」「出」三个趟数改数格（wxml:5-7）','「全部／入库／出库」玻璃分段（wxml:9-11）','每趟一行：日期、客户存货胶囊、方向与单号、对方；规格行里「计划／实发／差」改数格（wxml:20-22）；重量大数靠右＋「吨」，状态胶囊，库区一行（wxml:23）','「显示更早的记录」文字键（wxml:26）；点一趟进详情页']
    return frame(cls,'车辆记录 · 有数据'+(' · .lite 降级态' if cls else ''),t,lg)
def V_hidden():
    t=pg(vhead()+seg(['全部','入库','出库'],1)+'<div style="height:6px"></div>'+exb('这一段你看不到'),back=BKL)
    return frame('','车辆记录 · 入库一段无权',t+mk(1,350,330),['无权看入库段时只写原文「这一段你看不到」（wxml:15）；不写 0 趟、不露「还有 N 趟」（wxml:1 注）；其余段照常'])
def V_empty():
    t=pg(vhead('0')+seg(['全部','入库','出库'],0)+'<div style="height:6px"></div>'+exb('这段时间没有这辆车的记录'),back=BKL)
    return frame('','车辆记录 · 空态',t+mk(1,350,330),['空态原文「这段时间没有这辆车的记录」（wxml:16）；统计格里的趟数此时来自服务端 0 趟的真实结果，不是读取失败'])
def V_fail():
    t=pg('<div class="vh"><div class="pl">晋 A·12345</div></div>'+seg(['全部','入库','出库'],0)+ERR('没加载出来，点此重试'),back=BKL)+mk(1,350,200)
    return frame('','车辆记录 · 读取失败',t,['错误行（wxml:14）：现页显示服务端 err.message；代码配皮时改成这句「没加载出来，点此重试」（pg-* 共用文案），不再显示服务端原话；整行可点重试；统计格与列表不出，不写 0、不写「暂无」。服务端原话有无固定兜底，见待代码核'])
def V_stale():
    t=pg(vhead()+stale('数据截至 10-03 08:30')+'<div style="opacity:.62">'+trips()+'</div>',back=BKL)+mk(1,350,360)
    return frame('','车辆记录 · 旧数据过期（待审核定）',t,['手册 04 P05：重取失败保留旧列表，写来源时间；本页只读，无决策按钮；「数据截至」「刷新」为新增句式；现页重取失败不留旧数据，需代码核'])
def V_keep():
    t=pg(vhead()+ERR('没加载出来，点此重试')+'<div style="opacity:.62">'+trips()+'</div>',back=BKL)+mk(1,350,330)
    return frame('','车辆记录 · 读取失败，旧列表照常显示',t,['重取失败时旧列表照常显示（index.js:28；planexport/logic.js:557 共用）：顶一条淡红行「没加载出来，点此重试」，整行可点重试；下面旧列表照常排、降透明度；不加「数据截至」等任何新字'])
def V_load():
    t=pg(vhead()+seg(['全部','入库','出库'],0),back=BKL)+'<div style="position:absolute;left:0;right:0;top:420px;text-align:center"><div class="skel" style="width:120px;margin:0 auto 12px"></div><div style="font-size:14px;color:var(--ink3)">正在取这辆车的记录…</div></div>'
    return frame('','车辆记录 · 载入中',t+mk(1,350,430),['品牌载入提示原文「正在取这辆车的记录…」（wxml:27 brandload tip）；载入中不出统计行'])
def main_v():
    write('27-vehicle',[V_main(),V_hidden(),V_empty(),V_fail(),V_keep(),V_load(),V_main('lite')])

# ============================ request ============================
def fld(k,v,ph=False,a=False,lock=False,was=None):
    r=rowk(k,v,ph,a,kw=104 if len(k)>5 else 0)
    if lock: r=r.replace('</div>','<span class="gcap" style="margin-left:6px">已记账</span></div>',1) if False else r
    if was: r+='<div style="padding:0 16px 8px;font-size:12px;color:var(--ink3)">原 %s</div>'%was
    return r
def banner(t,m,code): return '<div class="card2 dk" style="margin:4px 0 10px;padding:14px 16px;border-radius:24px"><div style="font-size:15px;font-weight:700;font-variant-numeric:tabular-nums">%s · %s %s</div></div>'%(t,m,code)
def r_nav(t): return pg(h1(t),back='‹ 返回单据')
def itemc(i,spec,pc,wt,pr,heat,delbtn=True):
    top='<div class="rw" style="padding-top:12px"><b style="flex:1;color:var(--ink);font-size:14px">第 %d 项</b>%s</div>'%(i,gc('删除','e') if delbtn else '')
    return cardc(top+rowk('规格',spec,a=True)+'<div style="padding:8px 16px 10px">'+nq(('件数',pc,'件'),('理论重量',wt,'吨'),('销售单价',pr,'元/吨'))+'</div>'+rowk('炉批号',heat),'nb','padding:0;margin-top:10px')
def DF(f,o,n): return '<div style="padding:10px 16px 2px;font-size:14px;color:var(--ink3)">%s</div><div style="padding:2px 16px 10px">%s</div>'%(f,nq(('旧',o),('新',n)))
def sumcard():
    return cardc('<div class="rw" style="padding-top:12px"><b style="color:var(--ink);font-size:14px">本次改动</b></div>'+DF('司机','张某某','李某某')+DF('第 1 项 件数','40','38'),'nb','padding:0;margin-top:10px')
def sumcard_old(): return cardc('<div class="rw" style="padding-top:12px"><b style="color:var(--ink);font-size:14px">本次改动 · 2 项</b></div>'+rowk('司机','张某某 → 李某某')+rowk('第 1 项 件数','40 → 38'),'nb','padding:0;margin-top:10px')
def reason(ph,txt=''): return cardc('<div class="rw" style="padding-top:12px"><b style="color:var(--ink);font-size:14px">原因</b><span style="margin-left:auto;font-variant-numeric:tabular-nums">%d/200</span></div><div style="padding:8px 16px 14px;min-height:40px;font-size:15px;color:%s">%s</div>'%(len(txt),'var(--ink)' if txt else 'var(--ink4)',txt or ph),'nb','padding:0;margin-top:10px')
SUBM=lambda t,off=False: '<div class="btn%s" style="height:52px;font-size:17px;margin:14px 0 0">%s</div>'%(' dis' if off else '',t)
def R_edit(cls=''):
    f=cardc(fld('车牌号','晋 A·12345')+fld('提货通知单号','TH-1003-07')+fld('客户名称','山西某某建设有限公司')+fld('司机','李某某',was='张某某')+fld('司机电话','138 0000 1234')+fld('证件号','1401******1234')+fld('提货仓库','一号库')+fld('发货日期','2026-10-03',a=True)+fld('装车时间','未填写',ph=True,a=True)+fld('备注','—',ph=True),'nb','padding:0')
    seg2=sec('业务类型')+seg(['对内保供','对外销售'],1)+sec('回款状态')+seg(['未回款','已回款'],0)
    t=r_nav('申请修改')+'<div style="padding:0 16px">'
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07')+f+seg2+'<div class="sec" style="display:flex">货物明细</div><div style="padding:0 4px 4px">'+nq(('件数','38','件'),('理论重量','0.980','吨'),c=2)+'</div>'+itemc(1,'HRB400E Φ25','38','0.980','3,150','2610-A1')+'<div class="bk">＋ 添加货物</div>'+sumcard()+reason('修改原因')+SUBM('提交申请修改申请'),back='‹ 返回单据')
    t=f'<div style="height:0"></div>'+t
    if not cls: t+=mk(1,350,90)+mk(2,350,480)+mk(3,350,780)
    lg=None if cls else ['顶部深玻璃块「申请修改 · 出库 单号」（wxml:20-22）；字段一块玻璃分组，标签取自单据类型（doclabel.js:12-14）；改过的字段下一行「原 xxx」（wxml:36 起）','「货物明细 · N 件 · X 吨」原是用「·」串三段，改成「货物明细」标题＋件数／理论重量数格（wxml:137）；每项一块玻璃，件数／理论重量／销售单价成数格（wxml:155-180）','「本次改动」「原因 n/200」两块玻璃，主胶囊「提交申请修改申请」（wxml:218-220；typeText＋「申请」，js:69 如实）']
    return frame(cls,'提交申请 · 申请修改（有数据）'+(' · .lite 降级态' if cls else ''),t,lg)
def R_void():
    t=pg(h1('申请作废')+banner('申请作废','出库','SFC-1003-07')+'<div style="padding:2px 6px 6px;font-size:14px;color:var(--ink2)">作废后不计入库存与资金，记录保留</div>'+reason('作废原因')+SUBM('提交申请作废申请'),back='‹ 返回单据')
    return frame('','提交申请 · 申请作废（申请撤销结算／申请解封同式）',t+mk(1,350,100)+mk(2,350,170),['banner 下一句后果警示（wxml:27）：作废「作废后不计入库存与资金，记录保留」；撤销结算「撤销后结算价、税额、发票标记都会清掉，金额回到按指导价算」；解封「领导批准后才能改吨数、价格、客户名、日期」；页标题随类型换（js:67-70）','没填原因时 toast「请填写申请原因」（js 校验）；按钮「提交申请作废申请」文字取 typeText'])
def R_sealed():
    f=cardc(fld('车牌号','晋 A·12345')+fld('提货通知单号','TH-1003-07')+fld('客户名称','山西某某建设有限公司<span class="gcap" style="margin-left:8px">已记账</span>')+fld('司机','李某某')+fld('发货日期','2026-10-03<span class="gcap" style="margin-left:8px">已记账</span>'),'nb','padding:0')
    lk='<div class="card2 gn" style="margin:10px 0"><div class="ln" style="padding:11px 16px;line-height:1.45"><span class="dot d-w" style="flex:none"></span><b style="font-weight:600">吨数、件数、价格、规格要先申请，入口在单据详情</b></div></div>'
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07')+f+lk+reason('修改原因')+SUBM('提交申请修改申请',True),back='‹ 返回单据')
    return frame('','提交申请 · 已封账只改三项',t+mk(1,350,100)+mk(2,350,270)+mk(3,350,490),['已记账的单只能改司机、车牌、单号（wxml:30）；客户名称、日期锁住，行尾「已记账」（wxml:68、84）','货物明细整块不出，换一条提示「吨数、件数、价格、规格要先申请，入口在单据详情」（wxml:138）；已结算未封账时改写「已结算，货物明细不可修改；数量有误请作废后重新登记」（wxml:141）','没改任何内容：「还没改任何内容」（wxml:209）、提交键置灰'])
def R_fix():
    f=cardc(fld('车牌号','晋 A·12345')+fld('司机','—',ph=True)+fld('司机电话','—',ph=True)+fld('证件号','1401******1234'),'nb','padding:0')
    f=f.replace('<div class="rowk"><span class="k" >司机</span>','<div class="rowk" style="background:rgba(255,255,255,.62);box-shadow:inset 3px 0 0 var(--ink3)"><span class="k" >司机</span>',1)
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07')+f+reason('修改原因')+SUBM('提交申请修改申请',True)+'<div class="bk">补不了</div>',back='‹ 返回单据')
    return frame('','提交申请 · 补资料（fix=1）',t+mk(1,350,150)+mk(2,350,520),['补资料只摆车牌号、司机、司机电话、证件号四项；库管点名缺的那一格标灰玻高亮（wxml:33-58，fixMiss）','底部文字键「补不了」（wxml:221）；点后弹「补不了」写原因，主键「交给库管」'])
def R_cant():
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07'),back='‹ 返回单据')+dlg('补不了','',[('取消','line'),('交给库管','')],skel=True)
    t=t.replace('<div class="skel"></div>','<div class="sr" style="margin:10px 6px 0;color:var(--ink4)">原因</div>',1)
    return frame('','提交申请 · 补不了（弹窗）',t+mk(1,350,300),['可编辑弹窗：标题「补不了」，输入位只写字段名「原因」，确认键「交给库管」（js:351）；失败弹「没能交回库管」'])
def R_confirm():
    t=pg(h1('申请作废')+banner('申请作废','出库','SFC-1003-07')+reason('作废原因','登记错了'),back='‹ 返回单据')+dlg('提交作废申请','作废后这张单不计入库存与资金，记录保留并划掉。\n\n原因：登记错了\n\n提交后等领导审批，批准即生效。',[('再看看','line'),('提交申请','')])
    t=t.replace('\n','<br>')
    return frame('','提交申请 · 提交确认',t+mk(1,350,300),['确认弹窗（js:386）：标题「提交作废申请」（随类型），内容＝预览句＋「原因：…」＋「提交后等领导审批，批准即生效。」；主键「提交申请」，取消「再看看」。修改类预览句为改动摘要；撤销结算「撤销后这张单的结算金额清空，回到「按当日指导价暂估」，可重新结算。发票核销也一并撤掉。」；解封「领导批准后就能改吨数和价格」'])
def DFD(f,o,n): return '<div style="font-size:12px;opacity:.7;margin-top:8px">%s</div><div style="display:flex;gap:24px;margin-top:2px"><div><small style="opacity:.7;font-size:11px">旧</small><div style="font-size:16px;font-weight:700">%s</div></div><div><small style="opacity:.7;font-size:11px">新</small><div style="font-size:16px;font-weight:700">%s</div></div></div>'%(f,o,n)
def R_ok():
    d='<div class="card2 dk hd2" style="margin-top:6px"><div class="k">申请修改 · SFC-1003-07</div><div class="ti" style="font-size:24px">已提交 · 等 领导</div><div style="margin-top:12px;font-size:14px">'+DFD('司机','张某某','李某某')+DFD('第 1 项 件数','40','38')+'</div></div>'
    t=pg(h1('申请修改')+d+'<div style="height:16px"></div><div style="display:flex;justify-content:center"><div class="btn" style="width:280px">完成</div></div>',back='')
    return frame('','提交申请 · 提交成功',t+mk(1,350,110)+mk(2,350,380),['结果卡三段：单号、状态「已提交 · 等 领导」、改动明细（wxml:228-245；js doneLine，stview.js:42）；表单整块收起，只留一颗「完成」','提交瞬间描线对勾「已提交审批」沿用；加载提示「提交中」'])
def R_fail():
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07')+reason('修改原因','登记错了'),back='‹ 返回单据')+dlg('提交失败','',[('确定','')],skel=True)
    return frame('','提交申请 · 提交失败（弹窗）',t+mk(1,350,300),['明确失败：alert(「提交失败」，服务端原话)（js alert 调用）；原话不在图里伪造，灰条示意；表单与已填内容都保留'])
def R_unk():
    t=pg(h1('申请修改')+banner('申请修改','出库','SFC-1003-07')+reason('修改原因','登记错了'),back='‹ 返回单据')+UNK(True)+mk(1,350,420)
    return frame('','提交申请 · 结果未明（表单类）',t,['共用层半屏原文（api.js:298；submitFlow.js:66 已接 api.alert），表单类带「，填的内容都还在」；三项原文不改'])
def R_err():
    t=pg('<div style="height:20px"></div>'+ERR('该单据已作废')+'<div class="bk">‹ 返回单据</div>',back='')
    return frame('','提交申请 · 读取失败／进不来',t+mk(1,350,70)+mk(2,350,140),['进页失败句取现页原文：缺 id「缺少单据标识，请从单据详情进来」（js:72）、「该单据已作废」（js:79）、读不出来「加载失败：…」（js:125，…为服务端原话）；一律不出表单；底下「‹ 返回单据」'])
def R_draft():
    b='<div class="card2 gn" style="margin:2px 0 8px"><div class="bar">接着填 · 14:32 存的<b>清掉</b></div></div>'
    t=pg(h1('申请修改')+b+banner('申请修改','出库','SFC-1003-07')+reason('修改原因','登记错了'),back='‹ 返回单据')
    return frame('','提交申请 · 草稿恢复条',t+mk(1,350,130),['表单顶一条：「接着填 · HH:MM 存的」＋「清掉」（draftbar.js:34；wxml:15）；清掉后变「已清掉」＋「撤销」（wxml:16）；一动手输入就收起'])
def main_r():
    F=[R_edit(),R_void(),R_sealed(),R_fix(),R_cant(),R_confirm(),R_ok(),R_fail(),R_unk(),R_err(),R_draft(),R_edit('lite')]
    write('27-request',F)
    split('27-request',F)

# ============================ reqverify ============================
def vcard(t,code,sm,tr,who,btns,off=False):
    h='<div class="vc"><div class="t">%s<small>%s</small></div>'%(t,code)
    if sm: h+='<div class="r">%s</div>'%sm
    if tr: h+='<div class="r">%s</div>'%tr
    h+='<div class="r g">%s</div><div style="display:flex;gap:10px;margin-top:12px">%s</div></div>'%(who,btns)
    return h
SB=lambda t,k='',off=False:'<div class="btn %s%s" style="flex:1;height:40px;font-size:15px">%s</div>'%(k,' dis' if off else '',t)
def RV_card1(off=False): return vcard('提交入库计划 · SFC-1003-07','plan.submit','入库计划　共 3 车','有痕迹，没完成：入库计划 SFC-1003-07','张某某 · 10-03 09:12',SB('已办成','',off)+SB('没办','line',off))
def RV_card2(off=False): return vcard('登记出库 · TH-1003-02','out.register','出库　2 车','查询出错','王某某 · 10-03 08:40',SB('已办成','',off)+SB('重查','line',off))
def Q_main(cls=''):
    t=pg(h1('结果未明核实')+cardc(RV_card1()+RV_card2(),'nb','padding:0;margin-top:8px'),back='')
    if not cls: t+=mk(1,350,110)+mk(2,350,160)+mk(3,350,260)+mk(4,350,300)
    lg=None if cls else ['每件一块：标题「动作 · 对象」、右侧操作码（wxml:7）；摘要、痕迹、提交人与时间各一行，提交人行灰（wxml:8-10）','痕迹四种原文：「有痕迹，没完成」「没查到」「查询出错」「已完成」，后接「：命中单号」（js:9、js:46）','按钮：「已办成」；可作废时「没办」；查询出错先出「重查」（wxml:11-15）；有痕迹没完成不出「没办」','只有运维进得来，不进任何页签；待办点进来带 kind 时只列「审计没写上」']
    return frame(cls,'结果未明核实 · 有数据 · 运维'+(' · .lite 降级态' if cls else ''),t,lg)
def Q_empty(): return frame('','结果未明核实 · 空态',pg(h1('结果未明核实')+exb('没有等核实的'),back='')+mk(1,350,300),['空态原文「没有等核实的」（wxml:5）；请求读回后才出，读取中不出这句'])
def Q_fail(): return frame('','结果未明核实 · 读取失败',pg(h1('结果未明核实')+ERR('没取到，请下拉刷新'),back='')+mk(1,350,110),['错误行：服务端原话，没有时兜底「没取到，请下拉刷新」（js:43，wxml:4）；不写 0、不写「没有等核实的」'])
def Q_stale():
    t=pg(h1('结果未明核实')+ERR('没取到，请下拉刷新')+stale('数据截至 10-03 09:20')+'<div style="opacity:.62">'+cardc(RV_card1(True),'nb','padding:0')+'</div>',back='')
    return frame('','结果未明核实 · 旧数据过期（待审核定）',t+mk(1,350,200),['现页重取失败时保留上一次的列表（js:44 只改 err），此帧补上来源时间并把「已办成」「没办」「重查」置灰：不许凭旧数据判定；「数据截至」「刷新」为新增句式；页面没记取数时刻，见待代码核'])
def Q_audit():
    c1=vcard('补发货单 · SFC-1003-07','audit.fix','登记时没留痕','','张某某 · 10-03 09:12',SB('已补记'))
    c2=vcard('删除出库 · TH-1003-02','audit.del','','','王某某 · 10-03 08:40',SB('已核对'))
    t=pg(h1('审计没写上')+cardc(c1+c2,'nb','padding:0;margin-top:8px')+'<div class="mt" style="margin-top:8px;text-align:center">至少 200 件</div>',back='')
    return frame('','审计没写上 · 有数据',t+mk(1,350,110)+mk(2,350,250)+mk(3,350,420),['待办点进来的专页，页标题「审计没写上」（js:18）；每件：动作名＋操作键、摘要、提交人与时间；按钮「已补记」，栅栏来源写「已核对」（wxml:27）','栏位在总页里则带分组标题「审计没写上」（wxml:19）','列表满额：原文「至少 200 件」（wxml:30）'])
def Q_audit_empty():
    return frame('','审计没写上 · 空态／读取失败',pg(h1('审计没写上')+exb('没有没写上的')+'<div style="height:10px"></div>'+ERR('审计待办暂时查不到'),back='')+mk(1,350,300)+mk(2,350,520),['空态原文「没有没写上的」（wxml:21）；读取失败时错误行换成原话，没有时兜底「审计待办暂时查不到」（js:28），两句不同时出'])
def Q_warn():
    t=pg(h1('结果未明核实')+cardc(RV_card1()+RV_card2(),'nb','padding:0;margin-top:8px'),back='')+dlg('已办成','提交人会看到办成，原编号再来只回放',[('取消','line'),('确定','')])
    return frame('','结果未明核实 · 判定前警示',t+mk(1,350,300),['点「已办成」先弹后果：标题「已办成」，内容「提交人会看到办成，原编号再来只回放」；点「没办」标题「没办」，内容「原编号作废，以后再来也不办，提交人要重交」，警示色同深红胶囊（js:12，MODAL_WARN）'])
def Q_why():
    t=pg(h1('结果未明核实')+cardc(RV_card1()+RV_card2(),'nb','padding:0;margin-top:8px'),back='')+dlg('依据','',[('取消','line'),('确定','')],skel=True)
    t=t.replace('<div class="skel"></div><div class="skel" style="width:60%;margin-left:auto;margin-right:auto"></div>','<div class="sr" style="margin:10px 6px 0;color:var(--ink4)">依据</div>',1)
    return frame('','结果未明核实 · 填依据',t+mk(1,350,300),['可编辑弹窗：标题「依据」，输入位只写字段名「依据」（js:52）；不填点确定不提交（js:55）'])
def Q_fail2():
    t=pg(h1('结果未明核实')+cardc(RV_card1()+RV_card2(),'nb','padding:0;margin-top:8px'),back='')+dlg('没有办成','',[('确定','')],skel=True)
    return frame('','结果未明核实 · 判定失败（弹窗）',t+mk(1,350,300),['明确失败：alert(「没有办成」，服务端原话)（js:60）；原话不在图里伪造，灰条示意；成功后无弹窗，列表重取，该件消失'])
def Q_deny():
    t=pg('<div style="height:260px"></div>',back='')+TOAST('这一页不归你的岗位',330)
    return frame('','结果未明核实 · 非运维（无权）',t,['guardPage([])：只放行运维，其余岗位先看到一句提示（js:15；role.js:159 原文），回本岗首页，页面内容整块不出'])
def Q_keep():
    t=pg(h1('结果未明核实')+ERR('没加载出来，点此重试')+'<div style="opacity:.62">'+cardc(RV_card1()+RV_card2(),'nb','padding:0;margin-top:8px')+'</div>',back='')+mk(1,350,200)
    return frame('','结果未明核实 · 读取失败，旧列表照常显示',t,['重取失败时旧列表照常显示（index.js:43；planexport/logic.js:557 共用）：顶一条淡红行「没加载出来，点此重试」，下面旧列表照常排、降透明度；不加「数据截至」等任何新字'])
def main_q():
    F=[Q_main(),Q_empty(),Q_fail(),Q_keep(),Q_audit(),Q_audit_empty(),Q_warn(),Q_why(),Q_fail2(),Q_deny(),Q_main('lite')]
    write('27-reqverify',F)
    split('27-reqverify',F)

# ============================ register ============================
TR='人员注册'
ROLES=[('库管','keeper'),('物采','purchase'),('业务经理','sales'),('领导','boss'),('客户','guest')]
def badge(name='',role='',phone=None,tag='员工'):
    ph='<span>%s</span>%s'%(phone,gc('已验证')) if phone else '<span class="btn" style="height:32px;font-size:13px;padding:0 14px;background:rgba(255,255,255,.26);border:1px solid rgba(255,255,255,.55)">一键验证手机号</span>'
    return '<div class="wpass"><div class="tp1"><span>山晋国贸</span>%s</div><div class="nm %s">%s</div><div class="rl">%s</div><div class="ln2">%s</div></div>'%(gc(tag),'' if name else 'phd',name or '你的名字',role,ph if role else '')
def rolelist(on=None):
    r=''.join('<div class="ro"><span class="rci">%s</span><span class="rcn">%s</span><span class="rd %s"></span></div>'%(n[0],n,'on' if n==on else '') for n,k in ROLES)
    return cardc(r,'nb','padding:0')
def agree(on=False): return '<div class="ag"><span class="ck %s"></span><div>我已阅读并同意<u>《用户服务协议》</u>与<u>《隐私政策》</u></div></div>'%('on' if on else '')
def fields(role='业务经理',name='',ph=False,unit=None,err=None,agreed=False,off=False):
    err=err or {}
    e=lambda k:'<div class="fe">%s</div>'%err[k] if k in err else ''
    c1=cardc(rowk('姓名',name or '<span style="color:var(--ink4);font-weight:400">姓名</span>')+e('name')+rowk('手机号','13800001234 <span class="gcap" style="margin-left:6px">已验证</span>' if ph else '<span style="color:var(--ink-g);font-weight:600">一键验证手机号</span>')+e('phone'),'nb','padding:0;margin-top:2px')
    if role=='客户': c2=cardc(rowk('公司全称','<span style="color:var(--ink4);font-weight:400">公司全称</span>')+e('company'),'nb','padding:0;margin-top:10px')
    else: c2=cardc(rowk('公司全称','山西建投物资贸易有限公司<span style="color:var(--ink3);font-weight:500;font-size:12px"> 不可改</span>')+rowk('所属单位',unit or '请选择',a=True)+e('orgUnit'),'nb','padding:0;margin-top:10px')
    return c1+c2+agree(agreed)+e('agree')+'<div class="btn%s" style="height:52px;font-size:17px">提交注册</div>'%(' dis' if off else '')
def G_pick():
    t=pg(h1(TR)+badge()+rolelist()+'<div class="btn line" style="margin-top:14px;height:48px">已有账号，找运维绑定</div>',back='')
    return frame('','人员注册 · 选职务（入口态＝空态）',t+mk(1,350,100)+mk(2,350,330)+mk(3,350,610),['入口态：工牌预览（山晋国贸、「员工」小标、名字占位「你的名字」）＋职务列表（库管、物采、业务经理、领导、客户），先选职务才出下面的字段（wxml:8-13、179-189）','职务行：首字图标块＋名称＋单选圈，不写岗位说明（js:13-19 的 desc 页面不显示）','「已有账号，找运维绑定」（wxml:15）']) 
def G_form(cls=''):
    t=pg(h1(TR)+badge('张某某','业务经理')+fields('业务经理','张某某',False,'贸易分公司',agreed=False,off=True),back='')
    if not cls: t+=mk(1,350,100)+mk(2,350,300)+mk(3,350,460)+mk(4,350,640)
    lg=None if cls else ['工牌随输入同步：姓名、职务、手机号；未验证时工牌上就是「一键验证手机号」（wxml:12）','姓名、手机号一块玻璃；手机号只能微信验证，不给手填（wxml:202-209）','内部四岗：公司全称锁「不可改」＋所属单位选择行（wxml:222-235）；客户岗改为可填「公司全称」（wxml:213-220）','协议勾选整行可点；没勾协议或没选单位时「提交注册」置灰（wxml:245）']
    return frame(cls,'人员注册 · 填写（业务经理）'+(' · .lite 降级态' if cls else ''),t,lg)
def G_guest():
    t=pg(h1(TR)+badge('张某某','客户',tag='客户')+fields('客户','张某某',True,agreed=True),back='')
    return frame('','人员注册 · 填写（客户）',t+mk(1,350,300),['客户岗：工牌小标「客户」；手机号验证后显示号码＋「已验证」胶囊；公司全称可填，占位只写字段名（wxml:213-220）'])
def G_err():
    t=pg(h1(TR)+badge('张','业务经理')+fields('业务经理','张',True,None,{'name':'请填写真实姓名','orgUnit':'请选择所属部门、科室或分公司','agree':'请先阅读并勾选同意协议'},False),back='')
    return frame('','人员注册 · 校验提示',t+mk(1,350,300)+mk(2,350,450)+mk(3,350,520),['红字落在出错字段下面（wxml:199、210、219、234、243）；原文：「请填写真实姓名」「请先一键验证手机号」「客户须填公司全称（至少 4 字）」「请选择所属部门、科室或分公司」「请先阅读并勾选同意协议」（js:316-321）；同时弹 toast 同一句','没选职务点提交：toast「请先选择岗位」（js:315）'])
def G_confirm():
    t=pg(h1(TR)+badge('张某某','业务经理',phone='138 0000 1234'),back='')+dlg('确认提交','姓名：张某某<br>岗位：业务经理<br><br>姓名提交后不能自行修改，需管理员处理。',[('取消','line'),('提交','')])
    return frame('','人员注册 · 确认提交',t+mk(1,350,300),['确认弹窗原文（js:330-332）：标题「确认提交」，姓名、岗位两行，末句「姓名提交后不能自行修改，需管理员处理。」；主键「提交」；加载提示「提交中」'])
def G_fail():
    t=pg(h1(TR)+badge('张某某','业务经理',phone='138 0000 1234'),back='')+dlg('提交失败','',[('确定','')],skel=True)
    return frame('','人员注册 · 提交失败（弹窗）',t+mk(1,350,300),['明确失败：标题「提交失败」＋服务端原话，没有时兜底「提交失败，请重试」（js:361、393）；原话不在图里伪造，灰条示意；表单已填内容保留'])
def G_unk():
    t=pg(h1(TR)+badge('张某某','业务经理',phone='138 0000 1234'),back='')+UNK(True)+mk(1,350,420)
    return frame('','人员注册 · 结果未明（目标态，待代码核）',t,['共用层半屏原文（api.js:298），表单类带「，填的内容都还在」；三项原文不改。现页 js:_submitReg 直接调云函数，不走 submitFlow，超时只落到「提交失败」，见规格「待代码核」'])
def G_net():
    t=pg(h1(TR)+'<div style="text-align:center;padding:90px 0 0"><div class="eg">%s</div><div style="margin-top:18px;font-size:17px;font-weight:700">没连上服务器，现在判不出你的身份</div><div class="btn" style="width:200px;height:46px;margin:18px auto 0">点此重试</div><div style="margin-top:14px;font-size:14px;color:var(--ink3)">一直这样的话，联系运维</div></div>'%DOC,back='')
    return frame('','人员注册 · 读取失败（没连上）',t+mk(1,350,300)+mk(2,350,390),['三样缺一不可：发生了什么「没连上服务器，现在判不出你的身份」、能点的「点此重试」、找谁「一直这样的话，联系运维」（wxml:257-261）；不出表单，不当作未注册','载入中：品牌载入「正在载入…」（wxml:251）'])
def stcard(title,tone,lines,btns,nm='张某某 · 业务经理'):
    return cardc('<div style="padding:16px"><div style="display:flex;align-items:center;gap:8px"><span class="dot %s" style="margin:0"></span><b style="font-size:19px">%s</b></div><div style="margin-top:6px;font-size:14px;color:var(--ink2)">%s</div>%s<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">%s</div></div>'%(tone,title,nm,''.join('<div style="margin-top:8px;font-size:14px">%s</div>'%l for l in lines),btns),'nb','padding:0;margin-top:10px')
def G_wait():
    t=pg(h1(TR)+stcard('等待审批','d-w',['注册信息已提交，等领导审批。'],BTN('通过后提醒我','','height:46px')+BTN('刷新','line','height:46px')),back='')
    return frame('','人员注册 · 状态：等待审批',t+mk(1,350,130)+mk(2,350,230),['状态卡标题「等待审批」，一句「注册信息已提交，等领导审批。」（wxml:51）；「通过后提醒我」订阅后换「审批有结果会发消息提醒你」；「刷新」。公司员工申请加入时标题「等公司主账号确认」，另有「撤回申请」（wxml:36-42）'])
def G_rej():
    rb='<div class="card2 ge" style="margin-top:10px"><div class="ln" style="padding:12px 16px;display:block"><div style="font-size:12px;color:var(--ink3);font-weight:600">没通过的原因</div><div style="font-size:15px;margin-top:4px"><span class="skel" style="display:inline-block;width:160px;margin:0"></span></div></div></div>'
    t=pg(h1(TR)+stcard('注册被驳回','d-e',['注册申请未通过，改好之后可以重新申请。'],BTN('重新申请','','height:46px'))+rb,back='')
    return frame('','人员注册 · 状态：被驳回',t+mk(1,350,130)+mk(2,350,330),['标题「注册被驳回」，一句「注册申请未通过，改好之后可以重新申请。」，原因块「没通过的原因」写服务端原话（灰条示意，wxml:57-65）；主键「重新申请」；加入被拒时标题「加入未同意」，键「改公司名重新申请」'])
def G_ret():
    t=pg(h1(TR)+stcard('账号已停用','d-e',['此账号已停用。如需恢复，请联系领导或运维。'],''),back='')
    return frame('','人员注册 · 状态：已停用',t+mk(1,350,130),['标题「账号已停用」，一句「此账号已停用。如需恢复，请联系领导或运维。」（wxml:32）；无按钮'])
def G_act():
    t=pg(h1(TR)+stcard('已启用','d-i',[],BTN('进入系统','','height:46px')),back='')
    return frame('','人员注册 · 状态：已启用',t+mk(1,350,130)+mk(2,350,230),['标题「已启用」，主键「进入系统」（wxml:78）；退出登录后标题「已退出登录」，一句「当前微信已绑定此账号（手机号尾号）」，键「登录」（wxml:28、79）；手机号未验证时一句「请用微信验证本人手机号后继续使用。」＋「一键验证手机号」（wxml:71-72）'])
def G_edit():
    c=cardc(rowk('姓名','张某某')+rowk('手机号','138 0000 1234 <span class="gcap" style="margin-left:6px">已验证</span>')+'<div class="rowk"><span class="v" style="color:var(--ink-g);font-weight:600">换个号：重新验证 ›</span></div>'+rowk('公司全称','山西建投物资贸易有限公司<span style="color:var(--ink3);font-weight:500;font-size:12px"> 不可改</span>')+rowk('所属单位','贸易分公司',a=True)+rowk('岗位','业务经理<span style="color:var(--ink3);font-weight:500;font-size:12px"> 不可改</span>'),'nb','padding:0')
    t=pg(h1('账号资料')+c+SUBM('提交申请',True),back='')
    return frame('','账号资料 · 从「我的」进入（mode=edit）',t+mk(1,350,110)+mk(2,350,200)+mk(3,350,420)+mk(4,350,520),['标题页内改写「账号资料」（js:191）；不出工牌和品牌图','姓名可改但要领导批；改了姓名才出「为什么要改」原因块，输入位「改名原因」（wxml:151-155）','公司全称、岗位只读，行尾「不可改」，点它弹「公司名不可自己改」「岗位不可自己改」（js:240）；所属单位真跳页，带 ›','没改动时「提交申请」置灰；已有申请在等：「你有一条资料修改申请在等审批。要改成别的名字，先去「我的」撤回那条申请。」（wxml:162）'])
def G_bind():
    t=pg(h1(TR)+badge()+rolelist(),back='')+sh('绑定码','','<div class="cd">482 619</div><div style="text-align:center;font-size:13px;color:var(--ink3)">10 分钟内有效</div><div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">'+BTN('已绑好，进入','','height:48px')+BTN('换一个','line','height:48px')+'</div>')
    return frame('','人员注册 · 绑定码半屏',t+mk(1,350,520)+mk(2,350,610),['半屏：大字码（前三位、后三位中间空一格）、「10 分钟内有效」、主键「已绑好，进入」、次键「换一个」（wxml:276-282）；取不到码弹「绑定码没拿到，再试一次」；没绑上弹「还没绑上，找运维」'])
def G_join():
    t=pg(h1(TR)+badge('张某某','客户',tag='客户'),back='')+sh('这家公司已经开通','','<div style="text-align:center;font-size:15px;margin-bottom:16px">「某某建设有限公司」已在本系统开通</div><div style="display:flex;flex-direction:column;gap:10px">'+BTN('申请加入','','height:48px')+BTN('公司名填错了，回去改','line','height:48px')+'</div>')
    return frame('','人员注册 · 公司已开通半屏',t+mk(1,350,520),['公司名撞上已开通的公司（wxml:267-273）：标题「这家公司已经开通」，一句「「公司名」已在本系统开通」（开通申请还在审批时改「…的开通申请还在审批中」）；键「申请加入」「公司名填错了，回去改」；不显示主账号是谁'])
# ---- 全员选所属单位（10-03 用户令）----
OMSG='请选择所属部门、科室或分公司'
LOCK='<span style="color:var(--ink3);font-weight:500;font-size:12px"> 不可改</span>'
def fe(t): return '<div class="fe">%s</div>'%t
def O_cust(cls='',unit='贸易分公司',fail=False):
    if fail:
        c2=cardc(rowk('公司全称','山西某某建设有限公司')+rowk('所属单位','请选择',a=True)+fe(OMSG),'nb','padding:0;margin-top:10px')
    else:
        c2=cardc(rowk('公司全称','山西某某建设有限公司')+rowk('所属单位',unit,a=True),'nb','padding:0;margin-top:10px')
    c1=cardc(rowk('姓名','张某某')+rowk('手机号','13800001234 <span class="gcap" style="margin-left:6px">已验证</span>'),'nb','padding:0;margin-top:2px')
    btn='<div class="btn%s" style="height:52px;font-size:17px">提交注册</div>'%(' dis' if fail else '')
    t=pg(h1(TR)+badge('张某某','客户','13800001234',tag='客户')+c1+c2+agree(True)+btn+(fe(OMSG) if fail else ''),back='')
    if cls: return frame(cls,'客户注册 · 填好 · .lite 降级态',t,None)
    if fail: return frame('','客户注册 · 未选所属单位提交',t+mk(1,350,460)+mk(2,350,590),['未选单位提交：红字 ORG_MSG 落在「所属单位」行下，原文「请选择所属部门、科室或分公司」（js:249、320）；同时弹 toast 同一句','「提交注册」置灰，按钮下常显 ORG_MSG（同内部岗，wxml:243）。已定：客户沿用内部同式'])
    return frame('','客户注册 · 填好（新增所属单位行）',t+mk(1,350,455),['公司全称（可填）后新加「所属单位」选择行：「所属单位」＋picker「请选择 ›」，选后显示单位名；样式同内部四岗（wxml:229-235）。已定：行是新加，客户单位清单是否同内部 27 项'])
def O_edit(role):
    if role=='internal':
        c=cardc(rowk('公司全称','山西建投物资贸易有限公司'+LOCK)+rowk('所属单位','请选择',a=True)+fe(OMSG),'nb','padding:0')
        t=pg(h1('账号资料')+c+SUBM('提交申请',True)+fe(OMSG),back='')
        return frame('','补资料页（org=1）· 内部岗 · 未选单位',t+mk(1,350,130)+mk(2,350,202)+mk(3,350,260),['公司全称只读，行尾「不可改」（wxml:129-132）；所属单位选择行（wxml:133-137）','未选单位：红字 ORG_MSG 落在该行下（wxml:137）','按钮「提交申请」置灰，按钮下常显 ORG_MSG（wxml:166-167）'])
    c=cardc(rowk('公司全称','山西某某建设有限公司'+LOCK)+rowk('所属单位','请选择',a=True),'nb','padding:0')
    t=pg(h1('账号资料')+c+SUBM('提交申请'),back='')
    return frame('','补资料页（org=1）· 客户 · 公司已定',t+mk(1,350,130)+mk(2,350,229),['客户公司已定：公司全称只读并标「不可改」，只出缺的「所属单位」选择行。已定：现码客户 orgMode 公司全称可填（wxml:124-128），新令改只读、只选单位','「提交申请」（wxml:166）'])
def O_wait():
    c=cardc(rowk('公司全称','山西建投物资贸易有限公司'+LOCK)+rowk('所属单位','贸易分公司',a=True),'nb','padding:0')
    note='<div class="card2 gn" style="margin:10px 0"><div class="ln" style="padding:12px 16px;line-height:1.45"><span class="dot d-w" style="flex:none"></span><b style="font-weight:600">资料补全在等领导批。要重填，先撤回那条申请。</b><span class="tag" style="margin-left:auto;flex:none">撤回</span></div></div>'
    t=pg(h1('账号资料')+c+note+SUBM('提交申请',True),back='')
    return frame('','补资料页（org=1）· 提交后待审批',t+mk(1,350,234)+mk(2,350,310),['提示行原文「资料补全在等领导批。要重填，先撤回那条申请。」＋「撤回」（wxml:164）；再点提交：toast「已有申请在审批中」（js:253）','按钮「提交申请」置灰（wxml:166）。提交后弹窗为系统 wx.showModal，不自绘：老账号「已提交」「等领导批。审批期间照常使用。」；被锁新注册「已提交审批」「资料审批通过后才能继续使用小程序。」（js:257-262）'])
def main_o():
    write('27-register-全员选单位',[O_cust(),O_cust(fail=True),O_edit('internal'),O_edit('guest'),O_wait(),O_cust('lite')])
def main_g():
    write('27-register',[G_pick(),G_form(),G_guest(),G_err(),G_confirm(),G_fail(),G_unk(),G_net(),G_form('lite')])
    write('27-register-状态与资料',[G_wait(),G_rej(),G_ret(),G_act(),G_edit(),G_bind(),G_join()])

# ============================ welcome ============================
def wl(m,h,d,extra=''):
    return '<div class="wbg">%s</div><div class="wv"><div class="m">%s</div>%s%s%s</div>'%(TOWER,m,'<div class="h">%s</div>'%h if h else '','<div class="d">（%s）</div>'%d if d else '',extra)
def W(title,m,h,d,leg,extra=''): return frame('',title,wl(m,h,d,extra),leg)
WLG=lambda t:['判定句：一句「判成了什么」、一句「接下来干什么」、括号里小字是身份诊断，截图给运维看（js:49-62；wxml:9-13）；%s'%t]
def main_w():
    fr=[
     W('欢迎页 · 判定：未注册','这个微信还没注册过','正在返回首页，在那儿点「登录 / 注册」','身份：未注册',WLG('约 2.8 秒后自动回首页，点屏幕可立即跳')),
     W('欢迎页 · 判定：等待审批','账号还在等审批','正在返回首页；审批通过会给你发消息','身份：等待审批',WLG('同式')),
     W('欢迎页 · 判定：被驳回','注册没通过','正在返回首页，可以重新提交一次','身份：注册被驳回',WLG('同式')),
     W('欢迎页 · 判定：已停用','账号已停用','正在返回首页；要恢复请联系运维','身份：已停用',WLG('同式')),
     W('欢迎页 · 判定：已退出登录','已退出登录','回首页点「登录 / 注册」重新进入','身份：已启用 · 已退出',WLG('身份诊断里的「 · 」是现页原文，两段文字、无数字，不属数格范围')),
     W('欢迎页 · 判定：手机号未验证','还没验证手机号','正在带你去验证','身份：已启用 · 手机号未验证',WLG('随后跳人员注册页')),
     W('欢迎页 · 判定：正在进入','正在进入…','','身份：已启用 · 业务经理 · 正在去看板',WLG('成功态：按岗位进各自首页，客户进现货页，闻喜库进任务页；身份诊断里「业务经理」「看板」随岗位换')),
     W('欢迎页 · 失败：没能进入','没能进入','请退出小程序重新进入','跳转失败：navigateTo fail',WLG('跳转失败（js:62）：诊断写服务端／系统原话，此处为示意')),
    ]
    net='<div class="wbg">%s</div><div class="wv"><div class="m">网络连接失败</div><div class="nb2">点屏幕重试</div></div>'%TOWER
    fr.append(frame('','欢迎页 · 读取失败（网络连接失败）',net,['读取失败：原文「网络连接失败」「点屏幕重试」（wxml:14-17），整屏可点；不当作未注册']))
    lite='<div class="wbg">%s</div><div class="wv"><div class="m">这个微信还没注册过</div><div class="h">正在返回首页，在那儿点「登录 / 注册」</div><div class="d">（身份：未注册）</div></div>'%TOWER
    fr.append(frame('lite','欢迎页 · 判定：未注册 · .lite 降级态',lite,None))
    write('27-welcome',fr)
def main_s(): write('27-补帧',[V_keep(),Q_keep()])
def main(): main_o(); main_s(); main_b(); main_v(); main_r(); main_q(); main_g(); main_w()
if __name__=='__main__': main()
