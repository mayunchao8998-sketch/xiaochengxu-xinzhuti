# -*- coding: utf-8 -*-
from mF_common import *
gen.CSS += '''
.strip2{display:flex;gap:8px;margin:12px 16px 0}
.tile2{flex:1;height:60px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.08);backdrop-filter:blur(14px)}
.tile2 .l{font-size:11px;color:#5F6367;white-space:nowrap}.tile2 .n{font-size:21px;font-weight:700;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums}
.tile2.on{background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.66));box-shadow:inset 0 1px 0 #fff,0 8px 20px rgba(40,44,48,.14),0 0 0 1px rgba(255,255,255,.7)}.tile2.on .l{color:#25272A;font-weight:700}
.tile2.er .l,.tile2.er .n{color:#8F4F43}
.lite .tile2{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.2);backdrop-filter:none}.lite .tile2.on{background:#fff;border-color:rgba(60,66,72,.4)}
.gh2{display:flex;align-items:center;gap:8px;padding:16px 20px 4px;font-size:14px;font-weight:700}.gh2 i{width:8px;height:8px;border-radius:50%;background:#6B8E8F}.gh2 span{margin-left:auto;font-size:14px;font-variant-numeric:tabular-nums;color:#5F6367}
.cd{margin:8px 16px 0;padding:12px 16px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.52));box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.7),0 8px 22px rgba(60,66,90,.1);backdrop-filter:blur(20px) saturate(1.4)}
.lite .cd{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22);backdrop-filter:none}
.cd .l1{display:flex;align-items:center;gap:12px}
.cd .ci{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:#FDFBF7;box-shadow:0 2px 6px rgba(40,30,20,.1)}
.cd .mx{flex:1;min-width:0}.cd .sp{font-size:15px;font-weight:600;white-space:nowrap}.cd .sm{font-size:11px;font-weight:600;color:#1F5A5C;margin-right:6px}.cd .pt{font-size:12px;color:#8A8F96;margin-top:2px}
.cd .stp{display:flex;gap:4px;margin-top:12px}.cd .stp i{flex:1;height:4px;border-radius:2px;background:rgba(60,66,72,.14)}.cd .stp i.done{background:rgba(66,146,150,.6)}.cd .stp i.now{background:rgba(66,146,150,.3)}
.cd .l3{display:flex;align-items:center;margin-top:8px;min-height:44px}.cd .stl{font-size:12px;color:#5F6367;flex:1}
.cd .c3x{display:flex;margin-top:12px}.cd .c3x>div{flex:1;text-align:center}.cd .c3x>div+div{border-left:.5px solid rgba(60,66,72,.16)}.cd .c3x .k{font-size:11px;color:#5F6368}.cd .c3x .v{font-size:16px;font-weight:700;margin-top:4px;white-space:nowrap;font-variant-numeric:tabular-nums}
.cd .tnr{text-align:right}.cd .tnr .k{font-size:11px;color:#5F6368}.cd .tnr .v{font-size:16px;font-weight:700;margin-top:2px;font-variant-numeric:tabular-nums}
.cd .cl{margin-top:4px;border-top:.5px solid rgba(60,66,72,.12)}
.cd .cl .hdr{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;font-weight:600;color:#1F5A5C}
.cd .cl .hdr .cnt3{margin-left:auto}
.cnt3{background:none !important;box-shadow:none !important;border-radius:0 !important}.cnt3>div+div{border-left:.5px solid rgba(60,66,72,.16)}
.cd .cl .hdr .ch{display:inline-block;transition:none}
'''
ICO = lambda n: svg(IC[n][0], IC[n][1], 18, 1.9)
def tiles(on=0, names=None, nums=None):
    names = names or ['该我办', '等别人办', '已开始', '有异常', '已完成']
    nums = nums or ['2', '5', '2', '1', '18']
    return '<div class=strip2>%s</div>' % ''.join('<div class="tile2%s%s"><span class=l>%s</span><span class=n>%s</span></div>' % (' on' if i == on else '', ' er' if n == '有异常' else '', n, m) for i, (n, m) in enumerate(zip(names, nums)))
def gh(t, n): return '<div class=gh2><i></i>%s<span>%s</span></div>' % (t, n)
def steps(st): return '<div class=stp>%s</div>' % ''.join('<i class="%s"></i>' % s for s in st)
def card_settle(fold=None):
    cl = ''
    if fold is not None:
        its = [('查库存', 'done'), ('核对待出', 'done'), ('比对价差', 'done'), ('生成出账稿', 'now'), ('提交审批', 'next')]
        hdr = '<div class=hdr>清单<div class=cnt3><div><div class=k>已完成（项）</div><div class=v>3</div></div><div><div class=k>总数（项）</div><div class=v>5</div></div></div><span>%s</span></div>' % (svg('M9 5l7 7-7 7' if not fold else 'M5 9l7 7 7-7', '#8A8F96', 16, 2))
        body = ''
        if fold:
            body = ''.join('<div class=fl3><span class="jc %s">%s</span><span class="t %s">%s</span></div>' % (s, '✓' if s == 'done' else (str(i + 1) if s == 'now' else str(i + 1)), 'dn' if s == 'done' else ('nx' if s == 'next' else ''), n) for i, (n, s) in enumerate(its))
        cl = '<div class=cl>%s%s</div>' % (hdr, body)
    return '<div class=cd><div class=l1><span class=ci>%s</span><div class=mx><div class=sp><span class=sm>出账稿</span>9 月月度结算</div><div class=pt>某某钢构</div></div><div class=tnr><div class=k>毛利（万元）</div><div class=v>12.480</div></div></div>%s%s<div class=l3><span class=stl>生成出账稿中</span>%s</div></div>' % (ICO('doc'), steps(['done', 'done', 'done', 'now', 'next']), cl, pc('去看', 'cel'))
def card_plan():
    return '<div class=cd><div class=l1><span class=ci>%s</span><div class=mx><div class=sp><span class=sm>提货计划</span>三级螺纹 25</div><div class=pt>某某钢构　JH-1012-03</div></div><div class=tnr><div class=k>吨数（吨）</div><div class=v>40.000</div></div></div>%s<div class=l3><span class=stl>等你批准</span>%s</div></div>' % (ICO('plan'), steps(['done', 'now', 'next']), pc('去办', 'cel'))
def page_sys(seg=None, fold=None, lite=False):
    b = THEAD('任务中心')
    if seg is not None: b += '<div class=seg>%s</div>' % ''.join('<div class="%s">%s</div>' % ('on' if i == seg else '', t) for i, t in enumerate(['我让 AI 盯的', '系统自动的']))
    return b + tiles() + gh('该我办的', '2') + card_plan() + card_settle(fold)
def watch_card(t, sub, cells, btn='暂停', ico='bell'):
    c = '<div class=c3x>%s</div>' % ''.join('<div><div class=k>%s</div><div class=v>%s</div></div>' % kv for kv in cells)
    return '<div class=cd><div class=l1><span class=ci>%s</span><div class=mx><div class=sp><span class=sm>提醒</span>%s</div><div class=pt>%s</div></div>%s</div>%s</div>' % (ICO(ico), t, sub, pc(btn), c)
def page_watch(empty=False):
    b = THEAD('任务中心') + '<div class=seg><div class=on>我让 AI 盯的</div><div>系统自动的</div></div>'
    b += tiles(0, ['盯着', '已触发', '已暂停'], ['0', '0', '0'] if empty else ['2', '2', '1'])
    if empty: return b + '<div style="text-align:center;margin-top:96px;font-size:15px;color:#5F6368">没有盯着的任务</div><div style="display:flex;justify-content:center;margin-top:16px">%s</div>' % pc('去问 AI', 'cel')
    paused = watch_card('盘螺 8 低库存', '低于 10.000 吨提醒', [('阈值（吨）', '10.000'), ('在库（吨）', '42.000'), ('已触发（次）', '0')], '恢复', 'bell').replace('class=sm>提醒', 'class=sm>已暂停')
    return b + gh('盯着的', '2') + watch_card('查库存', '三级螺纹 25', [('周期', '每周一'), ('时间', '8:00'), ('已触发（次）', '6')]) + watch_card('盯审批超时', '某某钢构　JH-1012-03', [('超时（小时）', '24'), ('已提醒（次）', '2'), ('状态', '盯着')], '暂停', 'clock') + gh('已暂停', '1') + paused
def fr(lab, body, lite=False, ex=''): return FR(lab, body, lite, ex)
rows = [
 [fr('L392 改前　任务中心只有一栏', page_sys()), fr('L392-1 改后　多两栏，默认系统自动的', page_sys(seg=1))],
 [fr('L392-2 切到「我让 AI 盯的」：自己让 AI 设的提醒与盯办', page_watch()), fr('L392-3 「我让 AI 盯的」为空', page_watch(True))],
 [fr('L392-1 .lite　两栏切换', page_sys(seg=1), True), fr('L392-2 .lite　我让 AI 盯的', page_watch(), True)],
]
build('L392-任务中心两栏', 'L392 任务中心分两栏：「我让 AI 盯的」和「系统自动的」', '业务经理、领导的任务中心页。第三排为 .lite 降级。', rows)

# ---- L393 多步任务清单 ----
def jobr(done):
    its = ['查库存', '核对待出', '比对价差', '生成出账稿', '提交审批']
    r = ''
    for i, n in enumerate(its):
        s = 'done' if i < done else ('now' if i == done else 'next')
        r += '<div class=fl3><span class="jc %s">%s</span><span class="t %s">%s</span></div>' % (s, '✓' if s == 'done' else str(i + 1), 'dn' if s == 'done' else ('nx' if s == 'next' else ''), n)
    return r
def ai_job(fold=None, done=3):
    b = HD() + UM('做 9 月月度结算')
    if fold is None:
        inner = '<div style="margin-top:8px">%s</div>' % jobr(done)
    else:
        hdr = '<div class=hdr style="display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;font-weight:600;color:#1F5A5C">清单<div class=cnt3 style="margin-left:auto"><div><div class=k>已完成（项）</div><div class=v>%d</div></div><div><div class=k>总数（项）</div><div class=v>5</div></div></div><span>%s</span></div>' % (done, svg('M9 5l7 7-7 7' if not fold else 'M5 9l7 7 7-7', '#8A8F96', 16, 2))
        inner = hdr + ('<div>%s</div>' % jobr(done) if fold else '')
    return b + A('接着做月度结算：', inner, '查了：库存、待出库') + IBX()
rows = [
 [fr('L393 改前　任务卡只有分段进度条', page_sys()), fr('L393-1 改后　任务卡下多一行「清单」，已完成 3、共 5，默认折叠', page_sys(fold=False))],
 [fr('L393-2 点开清单：逐项打勾，当前项带圈', page_sys(fold=True)), fr('L393-3 .lite　展开的清单', page_sys(fold=True), True)],
 [fr('L393-4 问 AI 页　改前：步骤一直铺开', ai_job(None)), fr('L393-5 问 AI 页　改后：清单可折叠，折叠时只留已完成与共数', ai_job(False))],
 [fr('L393-6 问 AI 页　展开：与任务中心同一清单', ai_job(True)), fr('L393-6 .lite　问 AI 页展开', ai_job(True), True)],
]
build('L393-多步任务清单', 'L393 多步任务执行时，任务卡里显示可折叠清单、逐项打勾', '领导的任务中心与问 AI 页。第二排右、第四排右为 .lite 降级。', rows)
