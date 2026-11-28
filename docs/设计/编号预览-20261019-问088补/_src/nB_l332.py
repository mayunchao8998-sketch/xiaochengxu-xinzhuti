# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
def wave():
    hs = [10, 18, 28, 16, 34, 22, 12, 30, 20, 36, 14, 26, 18, 32, 12, 22, 28, 16, 10]
    return '<div style="display:flex;align-items:center;gap:4px;height:40px;margin:12px 0">%s</div>' % ''.join('<i style="width:4px;border-radius:2px;background:rgba(66,146,150,.6);height:%dpx"></i>' % h for h in hs)
def rec():
    return '<div style="margin:0 16px 8px;padding:16px;border-radius:24px;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 1px rgba(255,255,255,.85)"><div style="display:flex;justify-content:space-between;font-size:14px;color:#2E3238"><b>录音中</b><span>0:06</span></div>%s<div style="display:flex;gap:12px;justify-content:flex-end">%s%s</div></div>' % (wave(), pc('取消'), pc('完成', 'cel'))
VT = '<span class=pl2>语音</span>'
def vum(t):
    return '<div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:12px 16px 0">%s<div class=um style="margin:0">%s</div></div>' % (mic(True), t)
def hist(voice):
    ex = pc('语音') if voice else ''
    return HDR() + '<div style="margin:12px 16px 0;font-size:13px;color:#6C7178">今天</div>' + LIST([HROW('三级螺纹 32 还剩几吨', '11:42', 'box', ex), HROW(Q, '10:16', 'box'), HROW('JH-1012-03 提货安排', '09:30', 'doc')])
base = TOP() + UM(Q) + A1
rows = [
 [fr('L332 改前　输入栏没有麦克风，问题只能打字', base + IBX()),
  fr('L332-1 改后　输入栏多一枚麦克风', base + IBX(mid=mic()))],
 [fr('L332-2 按下说话：录音半屏，松手前可取消', base + rec() + IBX(mid=mic(True))),
  fr('L332-3 说完：转成文字直接发出，问句旁带话筒标', base + vum('三级螺纹 32 还剩几吨') + WAIT('正在查库存') + IBX(send='stop'))],
 [fr('L332 改前　历史会话没有语音这类', hist(False)),
  fr('L332-4 改后　历史会话：语音提问只存转写的文字，行尾标「语音」', hist(True))],
 [fr('L332-3 .lite　语音提问', base + vum('三级螺纹 32 还剩几吨') + WAIT('正在查库存') + IBX(send='stop'), True),
  fr('L332-4 .lite　历史会话', hist(True), True)],
]
bld('L332-语音提问转文字', 'L332 语音提问转成文字，留在历史会话', '落点：问 AI 页输入栏与历史记录页。录音文件不保存，只留转写文字。第四排为 .lite 降级。', rows)
