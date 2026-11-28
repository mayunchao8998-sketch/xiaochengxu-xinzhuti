# -*- coding: utf-8 -*-
# 智能体＋彩色气泡：小人在前，彩色气泡做背后的光晕/底座。素材只读主仓现有文件，不新画。
import base64, io
from PIL import Image
R='/Users/machao/Desktop/小程序-新主体/miniprogram/'
def _b64(im):
    b=io.BytesIO(); im.save(b,'PNG',optimize=True); return base64.b64encode(b.getvalue()).decode()
_h=Image.open(R+'images/ai-rig/ai-head.png').convert('RGBA'); _h=_h.crop(_h.getchannel('A').getbbox())
_m=Image.open(R+'pages/aiask/img/ai-mascot.png').convert('RGBA'); _m=_m.crop(_m.getchannel('A').getbbox())
HEAD=_b64(_h); BODY=_b64(_m); HW,HH=_h.size; BW,BH=_m.size
MCSS='''
.mc{position:relative;flex-shrink:0;display:inline-block}
.mc .halo{position:absolute;border-radius:50%;background:radial-gradient(circle at 30% 26%,#fff 0 6%,rgba(255,255,255,0) 34%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -4px -6px 12px rgba(70,74,110,.26),inset 3px 4px 8px rgba(255,255,255,.85),0 5px 16px rgba(110,120,170,.34)}
.mc .halo:after{content:'';position:absolute;inset:-4px;border-radius:50%;border:1.5px solid rgba(255,255,255,.7);box-shadow:0 0 12px rgba(170,180,240,.5)}
.mc img{position:absolute;display:block;filter:drop-shadow(0 3px 5px rgba(40,50,90,.28))}
.lite .mc .halo{background:#D9DDE3;box-shadow:none}.lite .mc .halo:after{display:none}.lite .mc img{filter:none}
'''
def av(s):
    """小头像位（顶栏左上、回答旁）：头像在前，彩色气泡光圈在后。占位仍是 s×s。"""
    hw=round(s*0.84); hh=round(hw*HH/HW)
    d=round(s*1.04)
    return ('<div class=mc style="width:%dpx;height:%dpx"><div class=halo style="width:%dpx;height:%dpx;left:%dpx;top:%dpx"></div>'
            '<img src="data:image/png;base64,%s" style="width:%dpx;left:%dpx;bottom:%dpx"></div>')%(s,s,d,d,round((s-d)/2),round((s-d)/2),HEAD,hw,round((s-hw)/2),round(s*0.12))
def big(slot=40,h=104):
    """欢迎页、空对话页的大位置：整身在前，彩色气泡做背后的光晕与底座。占位仍是 slot×slot，整身向上伸出。"""
    bw=round(h*BW/BH); d=round(h*0.92)
    return ('<div class=mc style="width:%dpx;height:%dpx"><div class=halo style="width:%dpx;height:%dpx;left:%dpx;bottom:%dpx"></div>'
            '<img src="data:image/png;base64,%s" style="height:%dpx;width:%dpx;left:%dpx;bottom:%dpx"></div>')%(slot,slot,d,d,round((slot-d)/2),-round(d*0.12),BODY,h,bw,round((slot-bw)/2),-2)
