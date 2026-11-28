# -*- coding: utf-8 -*-
import io
from nA_common import *
_s = io.open(OLD + '/mA_snap.py', encoding='utf-8').read().split('# ---- L088')[0].replace('from mA_common import *', '')
exec(_s)
gen.CSS += '''
.cg.big2{margin:12px 16px 0;padding:12px 8px}.big2 .gr3 .v,.big2 .gr3 .v.sm{font-size:16px}
.amx{display:inline-block;padding:2px 10px;border-radius:10px;background:rgba(232,190,90,.34);box-shadow:inset 0 0 0 1px rgba(200,150,40,.4);color:#7A5410}
.lite .amx{background:#F6E7BD}
'''
DOC = doc().replace('2026-10-12', '2026-10-16').replace('class="dc "', 'class="dc" style="height:208px"')
DOC = DOC.replace('<div class="dc ">', '<div class=dc style="height:208px">')
def ty(k, v): return '<div class=ty>%s<span class=nw>%s</span></div>' % (k, v)
def table(): return '<div class=pnl>%s%s%s</div>' % (ty('单据', '入库单　RK-1012-03'), ty('日期', '2026-10-16'), ty('吨数（吨）', '58.400'))
def newp(loc='太原市小店区', diff=True):
    d = '<span class=amx>3</span>' if diff else '3'
    g = '<div class="cg big2">%s</div>' % GRID([('拍照时间（服务器）', '10-19 09:41'), ('单据日期', '10-16'), ('日期差（天）', d)])
    l = '<div class="pnl">%s</div>' % ty('拍摄位置', loc)
    return THEAD('识别结果') + DOC + table() + g + l
OLDP = THEAD('识别结果') + DOC + table()
ASK = SH('允许记录拍摄位置', '<div style="display:flex;gap:8px;margin-top:16px">%s%s</div>' % (pc('不允许'), pc('允许', 'cel')))
rows = [
 [fr('L082 改前　识别结果只有项目、AI 读法、规则值', OLDP), fr('L082-1 改后　多拍照时间、日期差、拍摄位置；差 3 天标黄', newp())],
 [fr('L082-2 首次拍摄：问是否允许记录位置', newp(), False, ASK), fr('L082-3 选「不允许」：位置显示未记录，其余照常', newp('未记录'))],
 [fr('L082-1 .lite　拍照时间与日期差', newp(), True), fr('L082-2 .lite　位置授权', newp(), True, ASK)],
]
bld('L082-拍照时间位置', 'L082 单据识别结果带拍照时间、日期差与拍摄位置', '物采、业务经理拍单据识别结果页（闻喜库不涉及）。落点：aiask 拍单据结果。第三排为 .lite 降级。', rows)
