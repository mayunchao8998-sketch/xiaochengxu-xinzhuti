# -*- coding: utf-8 -*-
"""问117 我的页工具精简预览生成器（设计出图用，不碰小程序代码）。
各岗入口集合按 pages/mine/index.wxml 业务工具段 wx:if ＋ index.js roleFlags 推；尺寸 rpx 按 375 宽（1rpx=0.5px）换算。
渲染：headless Chrome，dsf=2。"""
import io, os, re, base64, subprocess

CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(SRC, '..'))
MP = os.path.abspath(os.path.join(OUT, '..', '..', '..', 'miniprogram'))

wxss = io.open(MP + '/pages/mine/index.wxss', encoding='utf-8').read()
IC = {}
for m in re.finditer(r'\.mic\.g(\w+)\{background-image:url\("(data:image/svg\+xml;base64,[^"]+)"\)', wxss):
    IC[m.group(1)] = m.group(2)
AI = 'data:image/png;base64,' + base64.b64encode(open(MP + '/images/ai-rig/ai-head-ico.png', 'rb').read()).decode()


def R(css):
    return re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%g' % (float(m.group(1)) / 2.0)) + 'px', css)

# key: (名称, 图标类)
T = {
    'appr': ('我的申请', 'appr'), 'price': ('指导价', 'price'), 'quote': ('出库定价', 'quote'), 'settle': ('结算', 'settle'),
    'bill': ('开销售结算单', 'bill'), 'ai': ('山晋智能体建议', 'ai'), 'aiset': ('建议设置', 'aiset'), 'qc': ('AI 质检', 'aiset'),
    'aimem': ('AI 记住的', 'appr'), 'pref': ('偏好', 'aiset'), 'gate': ('AI 记忆开关', 'aiset'), 'remind': ('提醒设置', 'aiset'),
    'perm': ('AI 权限', 'aiset'), 'grant': ('AI 授权', 'agrant'), 'recap': ('月度回顾', 'recap'), 'remcfg': ('提醒门槛', 'appr'),
    'climit': ('预付额度', 'climit'), 'trial': ('月末试结', 'rpt'), 'extadm': ('外部寄存', 'rpt'), 'rpt': ('经营报告', 'rpt'),
    'sfc': ('收发存报表', 'sfc'), 'binder': ('装订清单', 'binder'), 'more': ('更多工具', 'more'), 'aiset2': ('AI 与提醒设置', 'aiset'),
}
IC['more'] = 'data:image/svg+xml;base64,' + base64.b64encode(
    b"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#6E8CA0' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><rect x='3.5' y='3.5' width='7' height='7' rx='2'/><rect x='13.5' y='3.5' width='7' height='7' rx='2'/><rect x='3.5' y='13.5' width='7' height='7' rx='2'/><rect x='13.5' y='13.5' width='7' height='7' rx='2'/></svg>").decode()

# 各岗：改前格、改后格、更多工具里的、「AI 与提醒设置」页里的
ROLES = [
    dict(id='boss', name='公司领导', note='boss ＋ 单位为全', before=['appr', 'ai', 'aiset', 'aimem', 'remind', 'grant', 'recap', 'remcfg', 'climit', 'trial', 'extadm', 'rpt'],
         after=['appr', 'ai', 'rpt', 'climit', 'recap', 'more'], more=['trial', 'extadm'], ai=['aiset', 'aimem', 'grant'], rem=['remind', 'remcfg'], ops=[]),
    dict(id='branch', name='贸易分公司领导', note='boss ＋ 其他单位，无额度类三项', before=['appr', 'ai', 'aiset', 'aimem', 'remind', 'grant', 'recap', 'extadm', 'rpt'],
         after=['appr', 'ai', 'rpt', 'recap', 'extadm'], more=[], ai=['aiset', 'aimem', 'grant'], rem=['remind'], ops=[]),
    dict(id='keeper', name='库管', note='', before=['appr', 'ai', 'aiset', 'aimem', 'pref', 'remind', 'grant', 'sfc', 'binder'],
         after=['appr', 'ai', 'sfc', 'binder'], more=[], ai=['aiset', 'aimem', 'grant', 'pref'], rem=['remind'], ops=[]),
    dict(id='purchase', name='物采', note='', before=['appr', 'price', 'ai', 'aiset', 'aimem', 'remind', 'grant'],
         after=['appr', 'price', 'ai'], more=[], ai=['aiset', 'aimem', 'grant'], rem=['remind'], ops=[]),
    dict(id='sales', name='业务经理', note='', before=['appr', 'quote', 'settle', 'bill', 'ai', 'aimem', 'pref', 'remind', 'grant', 'recap', 'extadm'],
         after=['appr', 'quote', 'settle', 'bill', 'ai', 'more'], more=['recap', 'extadm'], ai=['aimem', 'grant', 'pref'], rem=['remind'], ops=[]),
    dict(id='adminboss', name='运维 · 预览公司领导视角（即截图）', note='isAdmin 不跟视角变',
         before=['appr', 'ai', 'aiset', 'qc', 'aimem', 'gate', 'remind', 'perm', 'grant', 'recap', 'remcfg', 'climit', 'trial', 'extadm', 'rpt'],
         after=['appr', 'ai', 'rpt', 'climit', 'recap', 'more'], more=['trial', 'extadm'], ai=['aiset', 'aimem', 'grant'], rem=['remind', 'remcfg'], ops=['qc', 'gate', 'perm']),
]

CSS = R('''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;background:#DDD9D1;color:#25272A;padding:32rpx;width:max-content}
h1{font-size:36rpx;font-weight:600;margin-bottom:8rpx}
.sub{font-size:24rpx;color:#5F6368;margin-bottom:32rpx}
.rh{font-size:28rpx;font-weight:600;margin:48rpx 0 8rpx;display:flex;gap:24rpx;align-items:baseline}
.rh i{font-style:normal;font-size:24rpx;font-weight:400;color:#5F6368}
.row{display:flex;gap:48rpx;align-items:flex-start}
.col>.cl{font-size:24rpx;color:#3F4448;margin:8rpx 0 12rpx;font-weight:600}
.ph{width:750rpx;padding:16rpx 32rpx 40rpx;background:linear-gradient(180deg,#ECE9E3,#E3DFD7);border-radius:48rpx;box-shadow:0 0 0 1rpx rgba(60,50,40,.14)}
.glabel{font-size:24rpx;color:#6B6F74;padding:0 8rpx 16rpx;margin-top:16rpx}
.card{border-radius:32rpx;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.56));box-shadow:inset 0 2rpx 0 #fff,inset 0 0 0 2rpx rgba(255,255,255,.78),0 0 0 1rpx rgba(120,108,92,.16),0 20rpx 60rpx -12rpx rgba(60,50,40,.10)}
.tg{display:flex;flex-wrap:wrap}
.c{width:50%;min-height:124rpx;display:flex;align-items:center;padding:24rpx 24rpx 24rpx 32rpx;position:relative}
.c:nth-child(odd){border-right:1rpx solid rgba(60,66,72,.11)}
.c:nth-child(n+3){border-top:1rpx solid rgba(60,66,72,.11)}
.c.e{background:repeating-linear-gradient(135deg,rgba(60,66,72,0) 0 14rpx,rgba(60,66,72,.025) 14rpx 15rpx)}
.mic{width:60rpx;height:60rpx;border-radius:16rpx;margin-right:24rpx;flex-shrink:0;background-size:36rpx 36rpx;background-repeat:no-repeat;background-position:center;background-color:rgba(70,76,82,.075);position:relative;box-shadow:inset 0 2rpx 1rpx #fff8,inset 0 -8rpx 12rpx rgba(60,66,72,.2)}
.mic:not(.gai)::after{content:"";position:absolute;left:0;top:0;right:0;height:52%;border-radius:16rpx 16rpx 44rpx 44rpx/16rpx 16rpx 16rpx 16rpx;background:linear-gradient(#fff6,#fff0)}
.mic.gai{background-color:transparent;box-shadow:none;border-radius:0;background-size:contain}
.mic.gai::after{display:none}
.t{flex:1;min-width:0;font-size:28rpx;line-height:36rpx;font-weight:500;word-break:break-all}
.t.l{font-weight:400}
.arr{font-size:32rpx;color:#A3A6AA;margin-left:8rpx}
.dot{position:absolute;right:24rpx;top:24rpx;width:16rpx;height:16rpx;border-radius:50%;background:#C8553D}
.cnt{display:inline-block;margin:0 0 0 12rpx}
.cnt{font-size:22rpx}
.pg{width:750rpx;min-height:900rpx;padding:0 32rpx 40rpx;background:linear-gradient(180deg,#ECE9E3,#E3DFD7);border-radius:48rpx;box-shadow:0 0 0 1rpx rgba(60,50,40,.14)}
.nav{height:96rpx;display:flex;align-items:center;justify-content:center;font-size:32rpx;font-weight:600;position:relative;margin-bottom:8rpx}
.nav b{position:absolute;left:8rpx;font-weight:400;font-size:44rpx;color:#3F4448}
.ss{padding:24rpx 8rpx 12rpx;font-size:24rpx;color:#6B6F74}
.lr{display:flex;align-items:center;min-height:112rpx;padding:0 32rpx;border-top:1rpx solid rgba(60,66,72,.11)}
.lr:first-child{border-top:none}
.lr .mic{margin-right:24rpx}
.stat{font-size:22rpx;color:#3F4448;background:#fff8;border-radius:12rpx;padding:2rpx 12rpx;margin-left:16rpx}
''')


def ic(k):
    if k == 'ai':
        return '<div class="mic gai" style="background-image:url(%s)"></div>' % AI
    return '<div class="mic" style="background-image:url(%s)"></div>' % IC[k if k in IC else 'aiset']


def cell(k, dot=False):
    n, i = T[k]
    return '<div class="c">%s<div class="t">%s</div>%s</div>' % (ic(i), n, '<div class="dot"></div>' if dot else '')


def grid(keys):
    cs = [cell(k, dot=(k == 'ai')) for k in keys]
    if len(keys) % 2: cs.append('<div class="c e"></div>')
    return '<div class="card"><div class="tg">%s</div></div>' % ''.join(cs)


def setcard(newrow):
    rows = [('设置', 'gnotice', False), ('清理本机缓存', 'gnotice', True), ('我的最近操作', 'recent', True)]
    if newrow: rows.insert(1, ('AI 与提醒设置', 'aiset', True))
    cs = []
    for n, i, arr in rows:
        cs.append('<div class="c">%s<div class="t l">%s</div>%s</div>' % (ic(i if i in IC else 'recap'), n, '<span class="arr">›</span>' if arr else ''))
    if len(rows) % 2: cs.append('<div class="c e"></div>')
    return '<div class="card" style="margin-top:8rpx"><div class="tg">%s</div></div>' % ''.join(cs)


def phone(keys, newrow):
    return '<div class="ph"><div class="glabel">业务工具</div>%s%s</div>' % (grid(keys), setcard(newrow))


def listpage(title, secs):
    h = '<div class="pg"><div class="nav"><b>‹</b>%s</div>' % title
    for st, keys in secs:
        if not keys: continue
        h += '<div class="ss">%s</div><div class="card">%s</div>' % (st, ''.join(
            '<div class="lr">%s<div class="t l">%s</div><span class="arr">›</span></div>' % (ic(T[k][1]), T[k][0]) for k in keys))
    return h + '</div>'


def morepage(keys):
    cs = [cell(k) for k in keys]
    if len(keys) % 2: cs.append('<div class="c e"></div>')
    return '<div class="pg"><div class="nav"><b>‹</b>更多工具</div><div class="card"><div class="tg">%s</div></div></div>' % ''.join(cs)


def page(title, sub, body):
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body><h1>%s</h1><div class="sub">%s</div>%s</body></html>' % (title, CSS, title, sub, body)


def render(name, html, w, h):
    hp = os.path.join(OUT, name + '.html'); png = os.path.join(OUT, name + '.png')
    io.open(hp, 'w', encoding='utf-8').write(html)
    subprocess.run(['perl', '-e', 'alarm 120; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
                    '--window-size=%d,%d' % (w, h), '--screenshot=' + png, '--virtual-time-budget=3000', 'file://' + hp], capture_output=True)
    assert os.path.getsize(png) > 10000, png


def main():
    b1 = ''
    for r in ROLES:
        b1 += '<div class="rh">%s<i>改前 %d 格　改后 %d 格</i></div><div class="row"><div class="col"><div class="cl">改前</div>%s</div><div class="col"><div class="cl">改后</div>%s</div></div>' % (
            r['name'], len(r['before']), len(r['after']), phone(r['before'], False), phone(r['after'], True))
    render('问117-P1-各岗改前改后', page('问117 我的页工具精简 · 各岗改前改后', '宽 375pt / 750rpx；仅画「业务工具」面板与「设置」面板，其余首屏不变', b1), 880, 3900)
    b2 = '<div class="rh">更多工具</div><div class="row">%s%s</div>' % (
        '<div class="col"><div class="cl">公司领导 / 运维预览领导</div>%s</div>' % morepage(ROLES[0]['more']),
        '<div class="col"><div class="cl">业务经理</div>%s</div>' % morepage(ROLES[4]['more']))
    b2 += '<div class="rh">AI 与提醒设置</div><div class="row">'
    for r in ROLES:
        b2 += '<div class="col"><div class="cl">%s</div>%s</div>' % (r['name'], listpage('AI 与提醒设置', [('AI', r['ai']), ('提醒', r['rem']), ('运维', r['ops'])]))
    b2 += '</div>'
    render('问117-P2-二级页', page('问117 二级页 · 更多工具 / AI 与提醒设置', '宽 375pt / 750rpx；行的显隐沿用原 wx:if，只显示该岗本来看得到的', b2), 2480, 1320)


main()
