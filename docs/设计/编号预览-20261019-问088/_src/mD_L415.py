# -*- coding: utf-8 -*-
from mD_common import *
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
BT = '<div class=dcr style="margin:16px"><span class="gb">改</span><span class="kb f">提交计划</span></div>'
HEAD = '<div style="font-size:15px;font-weight:600;margin-bottom:8px">某某钢构　JH-1012-04　三级螺纹 25</div>'
CORE = [('吨数（吨）', '20.000'), ('单价（元/吨）', '3,450.00'), ('金额（万元）', '6.900')]
def card(*blocks): return NAV('确认提货计划') + ''.join(blocks) + BT
def old(l):
    return card(GL(HEAD + NG(CORE) + '<div style="height:8px"></div>' + NG([('在库（吨）', '86.400'), ('待出（吨）', '28.000'), ('可用（吨）', '58.400')]))), ''
def mgr(l): return card(GL(HEAD + NG(CORE))), ''
def boss(l): return card(GL(HEAD + NG(CORE)), GL('<div style="font-size:13px;font-weight:600;margin-bottom:8px">预付额度</div>' + NG([('可用（万元）', '12.000'), ('本单占用（万元）', '6.900'), ('提交后剩余（万元）', '5.100')]))), ''
def cust(l): return card(GL(HEAD + NG(CORE))), ''
rws = [[mk('改前　AI 帮提计划的确认卡：带出库存三个数', old), mk('改后　业务经理：只放批准所需的客户、规格、吨数、单价', mgr)],
       [mk('改后　公司领导：多一块预付额度', boss), mk('改后　客户：与业务经理同款，不出额度', cust)],
       [mk('改后 .lite 降级　业务经理', mgr, True), mk('改后 .lite 降级　公司领导', boss, True)]]
SH('L415-确认卡只放批准项', 'L415 影响钱和客户的动作，AI 只准备；确认卡只放批准所需的几项',
   '左改前、右改后；第二排为公司领导与客户，第三排为 .lite。预付额度只给公司领导（含贸易分公司领导）与运维看，业务经理、客户不出额度。落在：AI 帮提计划的确认卡。', rws)
