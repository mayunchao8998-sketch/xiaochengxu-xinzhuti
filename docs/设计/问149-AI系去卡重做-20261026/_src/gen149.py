# -*- coding: utf-8 -*-
# 问149 AI 系去卡重做：出图脚本（只出预览，不碰小程序代码）。cwd 必须是本目录。
import io, os, subprocess, base64
import base as B
from base import ico, PLUS, BACK, UP, DOWN, UNDO, UPA, SWAP
OUT = os.path.abspath('..')
REF = os.path.join(OUT, u'参考')
CH = B.CH

# 字号只用四档：56（额度大数）／40（数格数字）／30（问候、行标题、正文）／26（小标题、副标题、标签、右侧灰字）
CSS = B.CSS + u'''
.flow{left:0;right:0;top:196px;padding:0 var(--m,48px)}
.gray{color:#5F6368}
/* 问候一句话 */
.hi{font-size:28px;line-height:56px;color:#5F6368;padding-top:72px}
.hi b{font-weight:600;color:#25272A;font-variant-numeric:tabular-nums}
.hi a{color:#1F5A5C;font-weight:600}
.hi a i{display:inline-block;width:12px;height:12px;border-right:3px solid #1F5A5C;border-bottom:3px solid #1F5A5C;transform:rotate(-45deg);margin:0 0 3px 6px}
/* 分组小标题 */
.gh{display:flex;align-items:center;justify-content:flex-start;height:56px;margin-top:96px;margin-bottom:16px;font-size:28px;color:#5F6368}
.gh b{font-weight:600;color:#25272A;margin-left:12px;font-variant-numeric:tabular-nums}
.gh .r{font-variant-numeric:tabular-nums;margin-left:12px}
/* 统一行：左 64 小圆图标，中两行字，右一个关键数；整行是点按区；细线从文字列起画 */
.row{position:relative;display:flex;align-items:flex-start;height:144px;padding:0}
.row.one{align-items:center}
.ri{flex:none;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-right:24px;
 background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(66,146,150,.14) 52%,rgba(255,255,255,.42));
 box-shadow:inset 0 2px 0 rgba(255,255,255,.75),inset 0 0 0 2px rgba(255,255,255,.34),0 4px 12px rgba(66,146,150,.12);
 -webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
.lite .ri{background:#E3EEEC;box-shadow:inset 0 0 0 1px rgba(60,50,40,.08);-webkit-backdrop-filter:none;backdrop-filter:none}
.rm{flex:1;min-width:0}
.rt{font-size:30px;font-weight:500;line-height:48px;color:#25272A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rs{font-size:30px;font-weight:400;line-height:48px;color:#5F6368;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rk{flex:none;margin-left:16px;font-size:24px;line-height:48px;color:#5F6368;font-variant-numeric:tabular-nums;white-space:nowrap}
.chev{flex:none;width:14px;height:14px;border-right:3px solid #8A8F95;border-bottom:3px solid #8A8F95;transform:rotate(-45deg);margin:0 6px 0 16px}
.more{display:flex;align-items:center;height:96px;font-size:28px;color:#5F6368;margin-left:80px}
.more .chev{width:12px;height:12px;margin-left:12px}
.eyeb{width:88px;height:88px;display:flex;align-items:center;justify-content:center}
/* 我的数 */
.bigl{display:flex;align-items:center;justify-content:space-between;height:88px;margin-top:24px;font-size:28px;color:#5F6368}
.bign{font-size:56px;font-weight:600;line-height:72px;color:#25272A;font-variant-numeric:tabular-nums;margin-top:4px}
.bare{display:flex;padding:0 0 0 80px;height:144px;align-items:flex-start}
.bare .nc{flex:1}
.bare .nc+.nc{border-left:1px solid rgba(60,66,72,.16);padding-left:32px}
.nk{font-size:24px;color:#5F6368;line-height:32px}
.nv{font-size:30px;font-weight:500;line-height:48px;margin-top:4px;font-variant-numeric:tabular-nums;color:#25272A}
.star{color:#B58A3C;font-weight:400;margin-left:8px}
/* 问 AI 空态 */
.tools2{position:absolute;left:var(--m,48px);right:var(--m,48px);top:190px;height:72px;display:flex;justify-content:space-between;align-items:center}
.hero{position:absolute;left:0;right:0;top:276px;display:flex;flex-direction:column;align-items:center}
.av{width:144px;height:144px;border-radius:50%;background:radial-gradient(circle at 30% 26%,rgba(255,255,255,.95) 0 8%,rgba(255,255,255,0) 40%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6);box-shadow:inset -10px -14px 30px rgba(70,74,110,.22),inset 6px 8px 20px rgba(255,255,255,.8),0 12px 40px rgba(110,120,170,.30);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.mkr{position:relative;margin-bottom:0}.mkr img{position:absolute;left:0;top:0;display:block}
.av .fig0{width:100px;height:140px;border-radius:70px 70px 28px 28px;background:linear-gradient(180deg,#3F73D6,#2D58B4);margin-bottom:-6px;position:relative}
.av .fig::before{content:"";position:absolute;left:20px;top:-46px;width:60px;height:60px;border-radius:50%;background:#F2D9C2;box-shadow:0 -16px 0 3px #3F73D6}
.hello2{font-size:30px;font-weight:600;color:#25272A;margin-top:16px;height:48px;line-height:48px}
.sugs{position:absolute;left:var(--m,48px);right:var(--m,48px);top:580px}
.dock{position:absolute;left:var(--m,48px);right:var(--m,48px);top:1384px;display:flex;justify-content:space-between;height:88px;align-items:center}
.dock div{display:flex;align-items:center;gap:8px;font-size:24px;color:#4A4F55;white-space:nowrap}
.foot2{position:absolute;left:0;right:0;top:1500px;text-align:center;font-size:24px;color:#8A8F95}
.inp2{position:absolute;left:var(--m,48px);right:var(--m,48px);top:1224px;height:140px;border-radius:44px;display:flex;align-items:center;justify-content:space-between;padding:0 26px}
.inp2 .pb{width:88px;height:88px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none}
.inp2 .t{flex:1;padding-left:24px;font-size:30px;color:#8A8F95}
.inp2 .snd{background:linear-gradient(180deg,#9A9690,#807C76);box-shadow:inset 0 2px 0 rgba(255,255,255,.4)}
.inp2 .dn{display:flex;align-items:center;font-size:24px;font-weight:600;color:#5F6368;margin-right:16px}
.inp2 .dn i{width:14px;height:14px;border-radius:50%;background:#8A8F95;margin-right:10px}
.lite .inp2{background:#FAFAF8}
.a2{display:flex;align-items:center;height:88px;margin-top:8px}
.a2 span{display:flex;align-items:center;gap:8px;height:88px;padding:0 16px 0 0;margin-right:16px;font-size:24px;color:#5F6368;white-space:nowrap}
.a2 span.tl{color:#1F5A5C}
.a2 .gap2{flex:1}
.a2 b{width:88px;height:88px;display:flex;align-items:center;justify-content:center}
.lk{color:#1F5A5C!important}
.bat{font-size:24px!important}.u{font-size:30px!important}
/* 现状截图 */
.cur{width:750px;height:1624px;border-radius:72px;overflow:hidden;box-shadow:0 0 0 2px rgba(40,44,52,.14)}
.cur img{width:750px;display:block}
/* 左滑与半屏 */
.rowsw{position:relative;overflow:visible}
.swact{position:absolute;right:-32px;top:0;bottom:0;width:176px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600;color:#25272A;border-radius:0}
.dim{position:absolute;inset:0;background:rgba(40,44,52,.22);z-index:5}
.shp{position:absolute;left:0;right:0;bottom:0;z-index:6;border-radius:56px 56px 0 0;padding:16px var(--m,48px) 64px;
 background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(250,250,248,.80));-webkit-backdrop-filter:blur(40px) saturate(1.6);backdrop-filter:blur(40px) saturate(1.6);
 box-shadow:0 -1px 0 rgba(255,255,255,.95) inset,0 -12px 40px rgba(40,44,52,.14)}
.lite .shp{background:#FAFAF8;-webkit-backdrop-filter:none;backdrop-filter:none}
.grab{width:72px;height:8px;border-radius:4px;background:rgba(60,66,72,.22);margin:0 auto 16px}
.sht{display:flex;align-items:flex-start;gap:24px;padding:16px 0 24px}
.shn{display:flex;margin:8px 0 24px;border-top:1px solid rgba(60,66,72,.16);padding-top:24px}
.shn .nc{flex:1}
.shn .nc+.nc{border-left:1px solid rgba(60,66,72,.16);padding-left:24px}
.shn .nv{font-size:30px}
.go{height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600}
.dsh{margin-bottom:0}
'''

def _b64(p):
    return base64.b64encode(open(p,'rb').read()).decode('ascii')
RIG = u'/Users/machao/Desktop/小程序-新主体/miniprogram/images/ai-rig/'
def mascot(w):
    h = int(w * 4 / 3)
    return u'<div class=mkr style="width:%dpx;height:%dpx">%s</div>' % (w, h, u''.join(u'<img src="data:image/png;base64,%s" style="width:%dpx;height:%dpx">' % (_b64(RIG + n), w, h) for n in (u'ai-torso.png', u'ai-arm.png', u'ai-head.png')))
def lite_css(lite):
    return u''

def img_cur(name):
    p = os.path.join(REF, name)
    b64 = base64.b64encode(open(p, 'rb').read()).decode('ascii')
    return u'<div class=cur><img src="data:image/png;base64,%s"></div>' % b64

def G(d, c, w=36, sw=2):
    return ico(d, c, w, sw)

def shell(active, inner, lite=False, tools=u'', bottom=u'', absolute=u'', time_=u'09:25', m=48):
    sig = u'<div class=sig>' + u''.join(u'<i style="height:%dpx"></i>' % h for h in (8, 12, 17, 22)) + u'</div>'
    segs = []
    for k, t in ((u'today', u'今天先办'), (u'mine', u'我的数'), (u'ask', u'问 AI')):
        segs.append(u'<b class=teal>%s</b>' % t if k == active else u'<span>%s</span>' % t)
    top = u'''<div class=sb><span>%s</span><div class=r>%s<span style="font-size:24px">&#9679;</span><div class=bat>97</div></div></div>
<div class=nav><div class=bk>%s</div><div class=orb></div><div class="seg glassp">%s</div><div class=cap><span>&middot;&middot;&middot;</span><span>&#9678;</span></div></div>''' % (time_, sig, BACK, u''.join(segs))
    return u'<div class="ph%s" style="--m:%dpx">%s<div class=flow>%s</div>%s%s%s</div>' % (u' lite' if lite else u'', m, top, inner, tools, bottom, absolute)

def row(icon, title, sub, key=u'', chev=False, one=False, extra=u''):
    return (u'<div class="row%s"%s><div class=ri>%s</div><div class=rm><div class=rt>%s</div>%s</div>%s%s</div>' % (
        u' one' if one else u'', extra, icon, title, (u'<div class=rs>%s</div>' % sub) if sub else u'',
        (u'<div class=rk>%s</div>' % key) if key else u'', u'<i class=chev></i>' if chev else u''))

# 图标（状态色只在左侧小图标上）
IC_BILL = G(u'<path d="M7 3h8l4 4v14H7z"/><path d="M10 12h6M10 16h6"/>', u'#3F6FC0')
IC_LOST = G(u'<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>', u'#3F6FC0')
IC_DROP = G(u'<path d="M4 7l6 6 4-4 6 7"/><path d="M15 16h5v-5"/>', u'#B4574F')
IC_LIST = G(u'<path d="M9 7h10M9 12h10M9 17h10"/><circle cx="5" cy="7" r=".8"/><circle cx="5" cy="12" r=".8"/><circle cx="5" cy="17" r=".8"/>', u'#B4574F')
IC_PULSE = G(u'<path d="M3 12h4l2-6 4 12 2-6h6"/>', u'#B4574F')
IC_ASK = G(u'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.6-2.5 2-2.5 3.5M12 17v.2"/>', u'#B7803A')
IC_BELL = G(u'<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/>', u'#B7803A')
IC_ORB = u'<span style="width:40px;height:40px;border-radius:50%;display:block;background:radial-gradient(circle at 30% 26%,#fff 0 8%,rgba(255,255,255,0) 40%),conic-gradient(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6)"></span>'
IC_PLAN = G(u'<path d="M7 3h7l4 4v14H7z"/>', u'#6B63C9')
EYE = ico(u'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', u'#4A4F55', 44, 1.8)

def groups(t, n=None, r=None):
    return u'<div class=gh><span>%s</span>%s%s</div>' % (t, (u'<b>%s</b>' % n) if n is not None else u'', (u'<span class=r>%s</span>' % r) if r else u'')

# ---------- 1 今天先办 ----------
def today_rows():
    return u''.join([
        row(IC_BILL, u'已出库未开票 59 单', u'6,338,143.00 元', u'60 天'),
        row(IC_LOST, u'陕西华欣创建筑材料有限公司', u'45 天没下单了', u'45 天前'),
        row(IC_DROP, u'挂牌价已低于在库成本', u'在库 63.300 吨', u'633.00 元')])
def today_new(lite=False, swipe=False):
    rows = today_rows()
    if swipe:
        rs = [row(IC_BILL, u'已出库未开票 59 单', u'6,338,143.00 元', u'60 天'),
              u'<div class=rowsw>' + row(IC_LOST, u'陕西华欣创建筑材料有限公司', u'45 天没下单了', u'45 天前', extra=u' style="transform:translateX(-144px)"') +
              u'<div class="swact teal" style="right:calc(-1*var(--m));width:144px;border-radius:0;font-weight:500">关闭</div></div>',
              row(IC_DROP, u'挂牌价已低于在库成本', u'在库 63.300 吨', u'633.00 元')]
        rows = u''.join(rs)
    inner = (u'<p class=hi>上午好，马芸超。眼下 <b>3</b> 件要你办：<a>待批<i></i></a>、<a>库存<i></i></a></p>'
             + groups(u'为你精选', 3) + rows
             + u'<div class=more>另 2 条在周报<i class=chev></i></div>')
    return inner

# ---------- 2 我的数 ----------
def mine_new():
    inner = (u'<div class=bigl><span>额度（万元）</span><div class=eyeb>%s</div></div><div class=bign>795.000</div>' % EYE
        + groups(u'智能体', None, u'本周')
        + row(IC_LIST, u'智能体失败任务', u'', u'0 条', chev=True, one=True)
        + u'<div class=bare><div class=nc><div class=nk>盯任务成功（条）</div><div class=nv>0</div></div><div class=nc><div class=nk>盯任务失败（条）</div><div class=nv>0</div></div></div>'
        + groups(u'AI')
        + row(IC_ORB, u'AI 运行状态', u'', u'', chev=True, one=True)
        + row(IC_BELL, u'已出库未开票 59 单，6,338,143.00 元', u'', u'', chev=True, one=True))
    return inner

# ---------- 3 问 AI 空态 ----------
def ask_tools():
    clock = ico(u'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', u'#3C4046', 40, 1.8)
    ghost = ico(u'<path d="M6 20V10a6 6 0 0112 0v10l-3-2-3 2-3-2z"/><circle cx="10" cy="11" r=".8"/><circle cx="14" cy="11" r=".8"/>', u'#3C4046', 40, 1.8)
    return (u'<div class=tools2><div class="tb c glassp">%s</div><div style="display:flex;gap:16px"><div class="tb c glassp">%s</div><div class="tb glassp">详略 简洁</div></div></div>' % (clock, ghost))
def ask_bottom(down=False, lite=False):
    qi = [(ico(u'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>', u'#3E9484', 40, 1.8), u'今日库存'),
          (ico(u'<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', u'#3F7FBF', 40, 1.8), u'本周经营'),
          (ico(u'<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6"/>', u'#3F7FBF', 40, 1.8), u'本月经营'),
          (ico(u'<path d="M7 3h7l4 4v14H7z"/>', u'#6B63C9', 40, 1.8), u'我的计划')]
    mid = (u'<div class=dn><i></i>暂不可用</div>' if down else u'<div class="pb glassp" style="margin-right:16px;opacity:.55">%s</div>' % UNDO)
    return (u'<div class="inp2 glassp"><div class="pb glassp">%s</div><div class=t>发消息问我…</div>%s<div class="pb snd">%s</div></div>' % (PLUS, mid, UPA)
        + u'<div class=dock>%s</div><div class=foot2>内容由AI生成</div>' % u''.join(u'<div>%s%s</div>' % (i, t) for i, t in qi))
def ask_empty(lite=False, down=False):
    sugs = u''.join([
        row(IC_PULSE, u'AI 运行状态', u'', u'', chev=True, one=True),
        row(IC_LIST, u'智能体任务失败几条', u'', u'', chev=True, one=True),
        row(IC_ASK, u'今天问 AI 用量', u'', u'', chev=True, one=True),
        row(IC_ASK, u'《价差口径》怎么算', u'', u'', chev=True, one=True)])
    hero = u'<div class=hero><div class=av>%s</div><div class=hello2>早上好</div></div>' % mascot(84)
    sg = u'<div class=sugs>%s%s</div>' % (u'<div class=gh style="margin-top:0">常问<b>4</b></div>', sugs)
    return shell(u'ask', u'', lite, ask_tools(), ask_bottom(down, lite), hero + sg)

# ---------- 4 回答 ----------
Q = u'《价差口径》怎么算'
def user(t): return u'<div class="u teal">%s</div>' % t
def cl(t): return u'<div class=cl style="font-size:30px;font-weight:600">%s</div>' % t
def bp(t): return u'<div class=bp style="font-size:30px">%s</div>' % t
def nums(items, extra=u''):
    return u'<div class="gl"%s><div class=nums style="margin:0">%s</div></div>' % (extra, u''.join(u'<div class=nc><div class=nk>%s</div><div class=nv>%s</div></div>' % x for x in items))
def acts2():
    t = u''.join(u'<span>%s</span>' % x for x in (u'重新回答', u'改了再问', u'复制', u'去原页'))
    return u'<div class=a2>%s<i class=gap2></i><b>%s</b><b>%s</b></div>' % (t, UP, DOWN)
def mode2():
    return u'<div class=a2><span style="color:#25272A;font-weight:500">查数</span><span class=tl>%s换成研判</span><span class=tl>%s换成导出</span></div>' % (SWAP, SWAP)
def ans_tools():
    return (u'<div class=tools>' + u'<div class="tb c glassp">%s</div>' % ico(u'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', u'#3C4046', 40, 1.8)
        + u'<div class="tb teal" style="font-weight:500">记忆 开</div>'
        + u'<div class="tb c glassp">%s</div>' % ico(u'<path d="M6 20V10a6 6 0 0112 0v10l-3-2-3 2-3-2z"/><circle cx="10" cy="11" r=".8"/><circle cx="14" cy="11" r=".8"/>', u'#3C4046', 40, 1.8)
        + u'<div class="tb glassp">详略 简洁</div><div class="tb glassp">新对话</div></div>')
def ans_bottom():
    # 与问147 同：输入条居中，三钮同 88；快捷行去方块
    return ask_bottom()
def answer(kind, lite=False):
    if kind == 'plain':
        body = user(Q) + B.used(1) + cl(u'价差 103 ＝ 到太原运费 93 ＋ 让价 10。') + bp(u'指导价 − 103 就是采购价，直接用工具给的结果，别自己再减一遍。') + bp(u'下一步：报价前先对一下当天的指导价和采购价。') + acts2() + mode2()
    elif kind == 'nums':
        body = (user(u'今日库存') + B.used(3) + cl(u'今日库存已核完，盘螺占大头。')
                + bp(u'库存在领导审批完才核减，未来单不算在库。货值按先进先出算。')
                + nums([(u'在库（吨）', u'1,286.400'), (u'货值（万元）', u'482.376'), (u'规格数（个）', u'14')], u' style="margin-bottom:24px"')
                + u'<div class=lk>查看库存明细 ›</div>' + acts2() + mode2())
    else:
        kv = lambda k, v: u'<div class=kv style="display:flex;justify-content:space-between;height:64px;align-items:center;font-size:30px"><span class=nk>%s</span><span style="font-weight:600">%s</span></div>' % (k, v)
        draft = (u'<div class=gl style="padding:24px 24px 32px;margin-bottom:24px"><div style="display:flex;align-items:center;justify-content:space-between;height:56px"><span style="font-size:30px;font-weight:600">提货申请草稿</span><span class=teal style="height:40px;padding:0 16px;border-radius:20px;font-size:24px;display:flex;align-items:center">AI 建议</span></div>'
                 + kv(u'规格', u'HRB400E 盘螺 Φ8') + kv(u'提货仓', u'闻喜库')
                 + u'<div style="margin:8px -24px 0;border-top:1px solid rgba(60,66,72,.16)"></div><div class=nums style="margin:0 -24px">' + u''.join(u'<div class=nc style="padding:24px 8px 24px 24px;flex:%s"><div class=nk>%s</div><div class=nv style="font-size:30px">%s</div></div>' % ((f,)+x) for f,x in zip((0.8,0.95,1.35), [(u'提货量（吨）', u'48.000'), (u'单价（元）', u'3,486.00'), (u'金额（元）', u'167,328.00')])) + u'</div>'
                 + u'<div style="display:flex;gap:16px;margin-top:8px"><div class=teal style="flex:1;height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600">提交申请</div><div class=glassp style="width:208px;height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:30px;color:#3C4046">改一改</div></div></div>')
        body = user(u'起一份提货申请') + cl(u'提货申请已拟好，请核对后提交。') + draft + acts2() + mode2()
    return shell(u'ask', u'<div style="padding-top:88px">%s</div>' % body, lite, ans_tools(), ask_bottom(), u'')

# ---------- 6 半屏 ----------
def sheet_phone(which, lite=False):
    base = shell(u'today', today_new(), lite)
    if which == 0:
        ttl, sub, ic = u'已出库未开票 59 单', u'6,338,143.00 元，出处 出库单', IC_BILL
        ns = [(u'最久（天）', u'60'), (u'单数（单）', u'59')]; btn = u'去开票'
    elif which == 1:
        ttl, sub, ic = u'陕西华欣创建筑材料有限公司', u'45 天没下单了，出处 成交记录 SJTH-202609-021', IC_LOST
        ns = [(u'上次下单（天前）', u'45'), (u'往常间隔（天/单）', u'3'), (u'近 90 天毛利（元）', u'47,473.00')]; btn = u'看客户'
    else:
        ttl, sub, ic = u'挂牌价已低于在库成本', u'这批货浮亏 633.00 元，出处 在库两批', IC_DROP
        ns = [(u'每吨浮亏（元）', u'10.00'), (u'在库（吨）', u'63.300'), (u'合计（元）', u'633.00')]; btn = u'看测算'
    sh = (u'<div class=dim></div><div class="shp"><div class=grab></div><div class=sht><div class=ri style="margin:0">%s</div><div class=rm><div class=rt style="white-space:normal">%s</div><div class=rs style="white-space:normal">%s</div></div></div>'
          u'<div class=shn>%s</div><div class="go teal">%s</div></div>') % (ic, ttl, sub, u''.join(u'<div class=nc><div class=nk>%s</div><div class=nv>%s</div></div>' % x for x in ns), btn)
    return base.replace(u'</div></div><!--END-->', u'') if False else base[:-len(u'</div>')] + sh + u'</div>'

def page(cols, name):
    body = u'<div class=sheet>%s</div>' % u''.join(u'<div class=col><div class=no>%s</div>%s</div>' % (n, p) for n, p in cols)
    html = u'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>%s</title><style>%s</style></head><body>%s</body></html>' % (name, CSS, body)
    hp = os.path.join(OUT, name + u'.html')
    io.open(hp, 'w', encoding='utf-8').write(html)
    w = 96 + 750 * len(cols) + 72 * (len(cols) - 1)
    h = 48 + 56 + 1624 + 48
    subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(OUT, name + u'.png'), 'file://' + hp], capture_output=True, timeout=150)

if __name__ == '__main__':
    page([(u'问149-1 今天先办 现状', img_cur(u'现状-今天先办.png')), (u'问149-1a 新稿 页边 32rpx', shell(u'today', today_new(), m=32)), (u'问149-1b 新稿 页边 48rpx', shell(u'today', today_new(), m=48))], u'问149-1-今天先办-改前改后')
    page([(u'问149-2 我的数 现状', img_cur(u'现状-我的数.png')), (u'问149-2 我的数 新稿', shell(u'mine', mine_new()))], u'问149-2-我的数-改前改后')
    page([(u'问149-3 问AI空态 现状', img_cur(u'现状-问AI.png')), (u'问149-3 问AI空态 新稿', ask_empty())], u'问149-3-问AI空态-改前改后')
    page([(u'问149-4a 普通文字回答（不加卡）', answer('plain')), (u'问149-4b 数格回答（只包数格）', answer('nums')), (u'问149-4c 草稿回答（只包草稿）', answer('draft'))], u'问149-4-问AI回答-普通与数格')
    page([(u'问149-5a 问AI 暂不可用', ask_empty(down=True)), (u'问149-5b 降级 今天先办', shell(u'today', today_new(), True)), (u'问149-5c 降级 我的数', shell(u'mine', mine_new(), True)), (u'问149-5d 降级 问AI空态', ask_empty(lite=True))], u'问149-5-暂不可用与降级帧')
    page([(u'问149-6a 左滑出「关闭」', shell(u'today', today_new(swipe=True))), (u'问149-6b 点开半屏：未开票', sheet_phone(0)), (u'问149-6c 点开半屏：流失', sheet_phone(1)), (u'问149-6d 点开半屏：跌价', sheet_phone(2))], u'问149-6-精选行左滑与半屏')
