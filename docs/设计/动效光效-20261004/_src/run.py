# -*- coding: utf-8 -*-
import effects as X
from gen import *
import gen
SPEC=[
 ('01-玻璃扫光与提交成功','01 · 主按钮按下扫光','主按钮（提交、同意、保存）按下后一道高光从左扫到右；同时轻压回弹。触发：按下。900ms，缓动 cubic-bezier(.2,.8,.2,1)。仅 transform。参照：iOS 26/27 液态玻璃按钮按下镜面反光（系统 Liquid Glass 按钮）。',.9,[0.06,0.2,0.45,0.8],X.e1,150,None,True,2600),
 ('02-按下回弹与高光','02 · 胶囊与玻璃行按下回弹','胶囊按钮和玻璃行按下缩到 .95，回弹过冲 1.025 再落回，按下点出现一团高光渐隐。触发：按下。520ms，弹簧 cubic-bezier(.34,1.45,.5,1)。仅 transform、opacity。参照：iOS 26 控制中心磁贴按下回弹、Apple Wallet 卡片点按。',.52,[0.0,0.095,0.31,0.52],X.e2,150,None,True,2200),
 ('03-提示点与红点呼吸光','03 · 提示点与计数胶囊呼吸光','提示点外加一层柔光晕做呼吸，再加两圈错开的扩散环（现状只有一圈细环加阴影呼吸）；计数胶囊同步轻缩放加红光晕。触发：常驻（有待办才有）。周期 2.4s，ease-in-out。仅 transform、opacity（把现状 box-shadow 动画换成光晕层，更省）。参照：Apple 提醒事项和 iOS 通知红点的柔光；Apple Watch 未读点呼吸。',2.4,[0.0,0.6,1.2,1.8],X.e3,150,X.e3_now,True,2400),
 ('04-卡片列表入场错时','04 · 卡片与列表入场','进入页面或切换页签时，卡片一张一张错 70ms 淡入并上浮 18px。触发：页面入场、页签切换。440ms，cubic-bezier(.2,.8,.2,1)。仅 transform、opacity。参照：iOS 26 设置、Apple 钱包交易列表入场。',.65,[0.0,0.12,0.24,0.5],X.e4,215,X.e4_now,True,2400),
 ('05-数字翻滚','05 · 金额与吨数翻滚','数字变化时，变化的位像里程表一样逐位翻滚（右边位先动、错 70ms）；没变的位不动。吨数与件数各自翻滚，不换算。触发：数据刷新、提交后回写。760ms，cubic-bezier(.2,.8,.2,1)。仅 transform（每位一条竖带，一屏同时翻不超过 12 位）。参照：Apple 钱包余额、股市自选股价格翻动。',1.0,[0.0,0.2,0.42,0.85],X.e5,150,X.e5_now,True,2600),
 ('06-审批状态切换光扫','06 · 审批通过的状态切换','待审批行转成已同意：黄色玻璃淡出、绿色玻璃淡入，一道光扫过，对勾弹出过冲再落定。退回则是红色同一套（无光扫、无弹出）。触发：状态变化。900ms。仅 opacity、transform。参照：Apple 钱包支付成功对勾、iOS 26 提醒事项完成。',.9,[0.1,0.3,0.55,0.85],X.e6,150,X.e6_now,True,2800),
 ('07-半屏弹簧与背景虚化','07 · 半屏弹出与背景虚化','半屏从底部带弹性升起（过冲 7px 回落），背景遮罩同步淡入并虚化。收起用同曲线反向、略快（320ms）。触发：打开、关闭半屏。460ms。弹层用 transform；背景虚化为一层固定 8px 模糊的遮罩只做 opacity 淡入（整页只此一层模糊，低端机走 .lite 无模糊）。参照：iOS 26 分享面板、Apple 地图底部面板。',.46,[0.0,0.12,0.24,0.46],X.e7,330,X.e7_now,False,2400),
 ('08-钱包卡栈展开收起','08 · 待办卡栈展开与收起','三张待办卡原本叠成一摞（后两张缩到 .95/.90 只露边），展开时依次弹开各回原位；收起反向。触发：点按卡栈、页面入场。520ms，弹簧，错 40ms。仅 transform。参照：Apple 钱包卡片堆叠与展开。',.6,[0.0,0.14,0.28,0.55],X.e8,245,None,True,2400),
 ('09-封面慢光带','09 · 深色封面玻璃慢光带','深色封面玻璃上，一道很淡的光带慢慢扫过（6 秒一遍，只扫 3 遍就停，不永久循环）；进入页面时从第 0 秒起。触发：进入页面后常驻 18 秒。仅 transform，一层渐变。参照：Apple 钱包卡片倾斜时的高光、Apple Card 封面光泽。',6.0,[0.4,0.9,1.5,2.1],X.e9,170,None,True,0),
 ('10-底栏选中胶囊滑动','10 · 底栏选中胶囊滑动','底栏的选中玻璃胶囊不再跳变，而是带弹性滑到新位置，途中拉长到 1.2 倍再收回。触发：切换底栏。420ms，弹簧。仅 transform。只改动效，页签数量和顺序不动（ROLE_TABS 不碰）。参照：iOS 26 标签栏选中胶囊滑动。',.42,[0.0,0.1,0.2,0.42],X.e10,100,X.e10_now,True,2000),
]
only=sys.argv[1:] 
for slug,title,meta,cyc,times,make,h,now,pad,live_ms in SPEC:
    if only and not any(o in slug for o in only): continue
    html=effect(slug,title,meta,cyc,times,make,h,now,pad=pad)
    w=40*2+7*272+6*22+20
    shot(slug,html,w,h+215+int(len(meta)/150)*22)
# 动态预览
body='<div class="sheetw live"><div class="hd1">动效与光效 · 动态预览</div><div class="hd2s">每组左边是现在，右边是新。循环播放。</div>'
for slug,title,meta,cyc,times,make,h,now,pad,live_ms in SPEC:
    body+='<div class="hd2s" style="margin-top:14px"><b>%s</b>　%s</div>'%(title,meta)+live_cell(h,make,live_ms if live_ms else 0,now,pad)
body+='''</div><script>
document.querySelectorAll('.liveanim').forEach(function(c){var ms=+c.dataset.cycle;if(!ms)return;setInterval(function(){c.classList.remove('go');void c.offsetWidth;c.classList.add('go')},ms)});
</script>'''
open(os.path.join(OUT,'动态预览.html'),'w',encoding='utf-8').write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../_src/v2.css"><style>%s</style></head><body>%s</body></html>'%(gen.CSS+gen.EXTRA,body))
