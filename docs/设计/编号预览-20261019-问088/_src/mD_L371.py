# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.ngc.sm2 .v{font-size:16px;font-weight:600}
.glab{font-size:13px;font-weight:600;margin:16px 16px 0;color:#25272A}
.g.lst{flex-direction:column}.rw9{width:100%;padding:8px 0;border-top:.5px solid rgba(60,66,72,.12)}.rw9:first-child{border:0}.rw9 .nm{font-size:15px;font-weight:600;margin-bottom:4px}
'''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
SEG = '<div class=tabs2><div class=on>近 14 天</div><div>全部</div></div>'
def seg2(a): return '<div class=tabs2><div%s>按岗位</div><div%s>按页面</div></div>' % (' class=on' if a else '', '' if a else ' class=on')
FUN = '<div class=glab>按功能</div><div class="g lst">%s</div>' % ''.join('<div class=lr style="gap:12px"><span>%s</span><span style="margin-left:auto">%s</span></div>' % (k, v) for k, v in [('问 AI', '412'), ('周报', '36')])
def quota():
    h = ''
    for n, a, b in [('公司领导', '186', '200'), ('业务经理', '142', '150')]:
        h += '<div class=rw9><div class=nm>%s</div>%s</div>' % (n, NG([('已用（次）', a), ('额度（次）', b)], 'sm2'))
    return '<div class=glab>岗位额度</div><div class="g lst">%s</div>' % h
def detail(role):
    data = [('公司领导', '186', '176', '52.900'), ('业务经理', '142', '134', '40.600'), ('库管', '120', '112', '31.450'), ('合计', '448', '422', '124.950')] if role else [('问 AI 页', '262', '248', '70.350'), ('今天先办', '120', '114', '31.600'), ('导入页', '66', '60', '23.000'), ('合计', '448', '422', '124.950')]
    h = ''.join('<div class=rw9><div class=nm>%s</div>%s</div>' % (n, NG([('次数（次）', a), ('成功（次）', b), ('用量（万 token）', c)], 'sm2')) for n, a, b, c in data)
    return '<div class=glab>用量明细</div>' + seg2(role) + '<div class="g lst">%s</div>' % h
def pg(*parts): return NAV('AI 使用统计') + SEG + ''.join(parts)
def a1(l): return pg(FUN, quota()), ''
def a2(l): return NAV('AI 使用统计') + detail(True), ''
def a3(l): return NAV('AI 使用统计') + detail(False), ''
rws = [[mk('改前　只有按功能与岗位额度', a1), mk('改后　页内新增「用量明细」，按岗位', a2)],
       [mk('改后　切到按页面', a3), mk('改后 .lite 降级　按岗位', a2, True)]]
SH('L371-用量明细', 'L371 运维页提供按岗位、按页面的 AI 用量明细',
   '左改前、右改后；第二排为按页面与 .lite。落在：运维，AI 使用统计页（额度管理）。', rws)
