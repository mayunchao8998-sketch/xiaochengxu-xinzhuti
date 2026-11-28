# -*- coding: utf-8 -*-
import io
from nA_common import *
exec(io.open(OLD + '/mF_task.py', encoding='utf-8').read().split('def fr(')[0].replace('from mF_common import *', ''))
gen.CSS += '''
.tpx{display:flex;align-items:center;gap:12px;margin:44px 16px 0}
.orbx{width:32px;height:32px;border-radius:50%;flex-shrink:0;background:radial-gradient(circle at 35% 30%,#fff,#BFD9DA 55%,#8FB4B7);box-shadow:0 2px 8px rgba(40,70,72,.2)}
.sgx{flex:1;display:flex;height:44px;border-radius:22px;padding:4px;background:rgba(255,255,255,.5);box-shadow:inset 0 0 0 .5px rgba(60,50,40,.1)}
.sgx div{flex:1;display:flex;align-items:center;justify-content:center;font-size:14px;color:#5F6368;border-radius:18px}
.sgx div.on{color:#1F5A5C;font-weight:700;background:linear-gradient(158deg,rgba(92,170,172,.4),rgba(66,146,150,.2));box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 0 0 1px rgba(66,146,150,.4)}
.lite .sgx div.on{background:#CDE5E4}
.rfl{margin:8px 24px 0;height:3px;border-radius:2px;background:rgba(66,146,150,.14);position:relative;overflow:hidden}
.rfl:after{content:'';position:absolute;left:0;top:0;bottom:0;width:58%;border-radius:2px;background:linear-gradient(90deg,rgba(92,170,172,.2),rgba(66,146,150,.9))}
.rfl.nn{background:transparent}.rfl.nn:after{display:none}
.grx{margin:16px 24px 0;display:flex;align-items:center;gap:16px;min-height:72px}
.grx .a{font-size:20px;font-weight:700}.grx .b{font-size:13px;color:#5F6368;margin-top:4px}
.skx{height:16px;border-radius:8px;background:rgba(60,66,72,.09);margin-top:8px}
.secx{font-size:12px;color:#5F6368;font-weight:600;padding:16px 24px 0}
.cd .why{font-size:12px;color:#5F6368;margin-top:2px}
'''
def card(t, why, st, btn):
    return '<div class=cd><div class=l1><span class=ci>%s</span><div class=mx><div class=sp>%s</div><div class=why>%s</div></div></div>%s<div class=l3><span class=stl></span>%s</div></div>' % (ICO('plan'), t, why, steps(st), pc(btn, 'cel'))
def top(line=''):
    return '<div class=tpx><span class=orbx></span><div class=sgx><div class=on>今天先办</div><div>我的数</div><div>问 AI</div></div></div><div class="rfl%s"></div>' % (' nn' if line == 'no' else '')
def gr(a, who='上午好，FAKE_周经理'): return '<div class=grx><span class=orbx style="width:52px;height:52px"></span><div><div class=a>%s</div><div class=b>%s</div></div></div>' % (a, who)
C_A = card('某某钢构　提货计划', '差车牌司机', ['done', 'now', 'next'], '去办')
C_A2 = card('某某钢构　提货计划', '差你批', ['done', 'now', 'next'], '去批')
C_B = card('某某建工　出库单', '差客户签收', ['done', 'done', 'now'], '去办')
C_C = card('某某钢构　销项发票', '差开票信息', ['now', 'next', 'next'], '去办')
BLANK = top('no') + '<div class=grx><span class=orbx style="width:52px;height:52px"></span><div style="flex:1"><div class=skx style="width:60%;height:20px"></div><div class=skx style="width:40%"></div></div></div>'
CACHE = top() + gr('眼下 3 件要你办') + '<div class=secx>为你精选</div>' + C_A + C_B + C_C
FRESH = top('no') + gr('眼下 2 件要你办') + '<div class=secx>为你精选</div>' + C_A2 + C_C
rows = [
 [fr('L319 改前　重开今天先办：招呼与精选区先空白，等载入才出卡', BLANK), fr('L319-1 改后　立即显示上次的卡，顶部细线表示在后台刷新', CACHE)],
 [fr('L319-2 刷新完成：就地更新，招呼变 2 件，第一张变「差你批」，已签收的移除', FRESH), fr('L319-1 .lite　缓存先显示', CACHE, True)],
 [fr('L319-2 .lite　就地更新', FRESH, True), fr('L319-0 .lite　改前空白', BLANK, True)],
]
bld('L319-重开今天先办先显缓存', 'L319 重开今天先办：先显示缓存，再静默刷新', '业务经理。落点：aiask 今天先办页内，看板首屏不动。第三排为 .lite 降级。', rows)
