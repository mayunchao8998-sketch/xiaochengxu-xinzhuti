# -*- coding: utf-8 -*-
from mE_common import *
LONG = 'FAKE_华澳 要三级螺纹 25 共 40 吨，三级螺纹 32 共 20 吨，盘螺 8 共 6 吨，下周二到太原，两辆车，把上次的差额一起对一下'
def bar(exp):
    ex = '<span class=tg style="width:32px;height:32px;box-shadow:none;background:none">%s</span>' % svg(ICON_EXP, '#43464A', 18, 1.9) if exp else ''
    mid = '<div style="align-self:flex-start;margin:-0px 0 0">%s</div>' % ex if exp else ''
    # 展开钮放在输入栏右上，发送钮在右下
    t = '<div class="tx3 multi" style="min-height:112px;max-width:208px">%s</div>' % LONG
    right = '<div style="display:flex;flex-direction:column;justify-content:space-between;align-self:stretch;align-items:center;padding:0 0 0 0"><span class=tg style="width:44px;height:44px;box-shadow:none;background:none">%s</span><span class=sd3>%s</span></div>' % (svg(ICON_EXP, '#43464A', 20, 1.9), ARR) if exp else '<span class=sd3 style="align-self:flex-end">%s</span>' % ARR
    left = '<span class=snap style="align-self:flex-end">%s</span>' % SNAP
    return '<div class="ibar ib3">%s%s%s</div><div class=foot3>内容由AI生成</div>' % (left, t, right)
def chat(exp): return TOP() + UM('三级螺纹 25 还剩几吨') + ANS + bar(exp)
def full(kb, lite=False):
    hd = '<div class=hd3x style="justify-content:space-between;padding:0 112px 0 16px"><span class=tg style="width:44px;height:44px;box-shadow:none;background:none">%s</span>%s</div>' % (svg('M6 9l6 6 6-6', '#43464A', 22, 2), pc('发送', 'cel'))
    txt = '<div style="margin:8px 16px 0;font-size:16px;line-height:26px;color:#25272A">%s<i style="display:inline-block;width:1.5px;height:20px;background:#1F5A5C;vertical-align:middle;margin-left:2px"></i></div>' % LONG
    if kb: return hd + txt + KB()
    return hd + txt
def fullsimple(kb): return full(kb)
r1 = [FR('改前　长问题只在小输入栏里内部滚', chat(False)), FR('改后　输入栏右上多一个展开图标，上拉也能展开', chat(True))]
r2 = [FR('改后　全屏编辑：键盘弹起，文字区让出键盘高度', full(True)), FR('改后　全屏编辑：键盘收起，文字区占满全屏', full(False))]
r3 = [FR('改后 .lite　输入栏', chat(True), True), FR('改后 .lite　全屏编辑（键盘弹起）', full(True), True)]
build('L379-全屏编辑输入', 'L379 输入框可上拉成全屏编辑', '领导、业务经理的问 AI 页。改前｜改后；第二排全屏编辑的键盘弹起与收起；第三排 .lite 降级。', [r1, r2, r3])
