# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_ai import *
DR = '三级螺纹 32 还剩几吨'
def land(msg='', draft=''):
    poster = '<div style="margin:96px 32px 0;height:220px;border-radius:28px;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7);display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:700;color:#1F5A5C;letter-spacing:4px">山晋国贸</div>'
    vb = ('<div style="margin:24px 32px 0;padding:12px 16px;border-radius:16px;background:rgba(255,255,255,.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.8);font-size:14px;color:#2E3238">%s</div>' % msg) if msg else ''
    dr = ('<div style="margin:12px 32px 0;display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:#6C7178">草稿</span>%s</div>' % pc(draft, 'cel')) if draft else ''
    cta = '<div style="margin:24px 32px 0;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.15) 52%,rgba(255,255,255,.42));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7)">登录 / 注册 ›</div>'
    return '<div style="height:20px"></div>' + poster + vb + dr + cta
back = conv() + UM(DR) + IBX(text=None)
rows = [
 [fr('L355 改前　登录失效：回到落地页，刚打的字和对话都没了', land('登录已失效，请重新登录')),
  fr('L355-1 改后　落地页带着草稿：写明登录后回到刚才的对话', land('登录已失效，登录后回到刚才的对话', DR))],
 [fr('L355-2 登录后：回到问 AI 页，对话还在，草稿回到输入框', conv() + IBX(text=DR)),
  fr('L355-3 草稿已被清掉：只回对话，输入框空', conv() + IBX())],
 [fr('L355-1 .lite　落地页', land('登录已失效，登录后回到刚才的对话', DR), True),
  fr('L355-2 .lite　回到问 AI', conv() + IBX(text=DR), True)],
]
bld('L355-登录失效保草稿', 'L355 登录失效回落地页，草稿与对话上下文还在', '落点：落地页（pages/browse）与问 AI 页。草稿只存本机。第三排为 .lite 降级。', rows)
