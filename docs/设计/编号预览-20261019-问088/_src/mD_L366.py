# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
def card(extra='', btns=None, note=''):
    b = btns or '<span class="gb">退回</span><span class="kb f">知道亏，照出</span>'
    return NAV('亏损单确认') + GL('<div style="font-size:15px;font-weight:600;margin-bottom:8px">某某钢构　JH-1012-11　三级螺纹 25</div>' + NG([('售价（元/吨）', '3,000.00'), ('采购价（元/吨）', '3,110.00'), ('亏损（元）', '−2,640.00', 'neg')]) + note) + extra + '<div class=dcr style="margin:16px">%s</div>' % b
def c1(l): return card(), ''
def c2(l): return card(btns='<span class="gb">加一句备注</span><span class="gb">退回</span><span class="kb f">知道亏，照出</span>'), ''
def c3(l):
    f = '<div class=btns><span class="gb">取消</span><span class="kb f">保存备注</span></div>'
    return card(btns='<span class="gb">加一句备注</span><span class="gb">退回</span><span class="kb f">知道亏，照出</span>') + DR('加一句备注', '<div style="margin:0 16px;padding:12px 16px;border-radius:16px;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 1px rgba(66,146,150,.4);font-size:15px;min-height:72px">客户长期合作，先保量</div>' + f), ''
def c4(l):
    return NAV('亏损单确认') + GL('<div style="font-size:15px;font-weight:600;margin-bottom:8px">某某钢构　JH-1012-11　三级螺纹 25</div>' + NG([('售价（元/吨）', '3,000.00'), ('采购价（元/吨）', '3,110.00'), ('亏损（元）', '−2,640.00', 'neg')])) + GL('<div class=dst ok style="margin:0"><i></i>已确认照出</div>'.replace('class=dst ok', 'class="dst ok"') + NG([('确认人', '公司领导'), ('时间', '10-19 14:36')], 'sm') + '<div style="font-size:15px;margin-top:8px">备注　客户长期合作，先保量</div>'), ''
rws = [[mk('改前　确认卡只有退回与「知道亏，照出」', c1), mk('改后　多一个「加一句备注」', c2)],
       [mk('改后　点开写一句备注', c3), mk('改后　确认后留痕，备注随单显示', c4)],
       [mk('改后 .lite 降级　确认卡', c2, True), mk('改后 .lite 降级　写备注', c3, True)]]
SH('L366-亏损单备注', 'L366 确认「知道亏，照出」时领导可附一句理由，留痕',
   '左改前、右改后；第二排为写备注与确认后，第三排为 .lite。落在：公司领导，亏损单确认（G08）、审批卡。', rws)
