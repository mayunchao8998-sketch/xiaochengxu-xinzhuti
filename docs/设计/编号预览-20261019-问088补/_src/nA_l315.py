# -*- coding: utf-8 -*-
import io
from nA_common import *
exec(io.open(OLD + '/mF_mine.py', encoding='utf-8').read().split('rows = [')[0].replace('from mF_common import *', ''))
gen.CSS += '''
.pfr{margin:8px 16px 0;min-height:60px;display:flex;align-items:center;padding:0 16px;gap:12px}
.pfr .n{flex:1;font-size:15px;font-weight:600}.pfr .vv{font-size:15px;font-weight:600;color:#1F5A5C}
.pgl{font-size:12px;color:#5F6368;font-weight:600;padding:20px 24px 4px}
.ox{display:flex;align-items:center;min-height:52px;padding:0 16px;margin-top:8px;font-size:15px;border-radius:16px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.1)}
.ox.on{background:linear-gradient(158deg,rgba(92,170,172,.4),rgba(66,146,150,.22));box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 0 0 1px rgba(66,146,150,.5);color:#1F5A5C;font-weight:600}
.ox span{margin-left:auto}
.lite .ox{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .ox.on{background:#CDE5E4}
'''
CK = svg('M5 12l5 5 9-10', '#1F5A5C', 18, 2.4)
def pref(wh='太原一库', fm='Excel'):
    return THEAD('偏好') + '<div class=pgl>问 AI 页</div><div class="pfr gl"><span class=n>默认仓库</span><span class=vv>%s</span>%s</div><div class=pgl>导出页</div><div class="pfr gl"><span class=n>默认格式</span><span class=vv>%s</span>%s</div>' % (wh, CHEV, fm, CHEV)
def opts(items, cur): return ''.join('<div class="ox%s">%s%s</div>' % (' on' if x == cur else '', x, '<span>%s</span>' % CK if x == cur else '') for x in items)
def sheet(t, items, cur): return SH(t, opts(items, cur))
OLDP = THEAD('AI 记住的') + '<div class="gl" style="margin:12px 16px 0;overflow:hidden"><div class=hrow><div class=n>偏好<small>默认：PDF</small></div>%s</div><div class=hrow><div class=n>常问规格<small>三级螺纹 25</small></div></div></div>' % pc('改', 'cel')
rows = [
 [fr('L315 改前　问 AI 页与导出页共用一条「偏好」，导出改成 PDF 后仓库偏好被覆盖', OLDP), fr('L315-1 改后　我的 → 业务工具多一格「偏好」', mine((ico('list'), '偏好')))],
 [fr('L315-2 偏好页按入口分设：问 AI 页、导出页各管各的', pref()), fr('L315-3 点「默认仓库」：只改问 AI 页的', pref(), False, sheet('默认仓库', ['太原一库', '太原二库', '阳泉库'], '太原一库'))],
 [fr('L315-4 点「默认格式」：只改导出页的', pref(), False, sheet('默认格式', ['Excel', 'PDF', '图片'], 'Excel')), fr('L315-5 导出改成 PDF：仓库仍是太原一库', pref('太原一库', 'PDF'))],
 [fr('L315-2 .lite　偏好页', pref(), True), fr('L315-4 .lite　选格式', pref(), True, sheet('默认格式', ['Excel', 'PDF', '图片'], 'Excel'))],
]
bld('L315-偏好按入口分设', 'L315 偏好按入口分设：问 AI 页与导出页互不覆盖', '业务经理、库管。落点：我的 → 业务工具 → 偏好。第四排为 .lite 降级。', rows)
