# -*- coding: utf-8 -*-
import io
from nA_common import *
exec(io.open(OLD + '/mF_mine.py', encoding='utf-8').read().split('rows = [')[0].replace('from mF_common import *', ''))
gen.CSS += '''
.vgl{font-size:12px;color:#5F6368;font-weight:600;padding:20px 24px 4px}
.vbx{margin:8px 16px 0;padding:4px 16px}
.vbx .arow{padding:8px 0}
.vbx .arow .t .tag3{margin-left:0}
.vbx .acts{display:flex;gap:8px;min-height:44px;align-items:center;margin-top:8px}
.vbx .acts .pc{margin:0}
.vbx .acts .dg{color:#8F4F43}
.rng{display:flex;gap:0;margin-top:8px}
'''
def kpi(): return '<div class="cg big" style="margin-top:12px">%s</div>' % GRID([('调用（次）', '1,286'), ('成功率（%）', '97.6'), ('平均用时（秒）', '6.2')])
def ver(pct, hit, err, rng):
    cur = '<div class=arow><div class=t><span class="tag3 cel">线上</span>v12<span style="margin-left:auto;font-size:12px;color:#5F6368">全员</span></div></div>'
    g = '<div class=arow><div class=t><span class=tag3>灰度</span>v13%s</div><div class=c3x><div><div class=k>灰度比例（%%）</div><div class=v>%s</div></div><div><div class=k>命中人数（人）</div><div class=v>%s</div></div><div><div class=k>错误率（%%）</div><div class=v>%s</div></div></div><div class=acts>%s%s</div></div>' % (pc(rng, 'cel'), pct, hit, err, pc('扩到 50%', 'cel') if pct == '30' else '', pc('一键回滚', 'dg'))
    return '<div class=vgl>守则版本</div><div class="vbx cg">%s%s</div>' % (cur, g)
def page(sec=''): return THEAD('AI 使用统计') + kpi() + sec
def after_rb():
    cur = '<div class=arow><div class=t><span class="tag3 cel">线上</span>v12<span style="margin-left:auto;font-size:12px;color:#5F6368">全员</span></div></div><div class=arow><div class=t><span class="tag3 gy">已回滚</span>v13</div></div>'
    return '<div class=vgl>守则版本</div><div class="vbx cg">%s</div>' % cur
TOA = lambda t: '<div class=toastx style="bottom:120px">%s</div>' % t
RB = SH('回滚到 v12', GRID([('当前', 'v13'), ('回到', 'v12')]) + '<div style="display:flex;gap:8px;margin-top:16px">%s%s</div>' % (pc('取消'), pc('确认回滚', 'cel')))
S30 = ver('30', '3', '0.8', '30%')
rows = [
 [fr('L247 改前　AI 使用统计页没有守则版本', page()), fr('L247-1 改后　多「守则版本」：线上 v12 全员，v13 灰度中', page(S30))],
 [fr('L247-2 点「扩到 50%」：灰度比例与命中人数一起变', page(ver('50', '5', '0.8', '50%')), False, TOA('已扩到 50%')), fr('L247-3 点「一键回滚」：确认半屏', page(S30), False, RB)],
 [fr('L247-4 回滚后：v13 标「已回滚」，全员回到 v12', page(after_rb()), False, TOA('已回滚')), fr('L247-1 .lite　守则版本', page(S30), True)],
]
bld('L247-守则版本灰度与回滚', 'L247 守则版本灰度发布，可一键回滚', '运维。落点：aistats AI 使用统计页新增「守则版本」。灰度范围可选运维、杨晓锋、30%、全员。第三排右为 .lite 降级。', rows)
