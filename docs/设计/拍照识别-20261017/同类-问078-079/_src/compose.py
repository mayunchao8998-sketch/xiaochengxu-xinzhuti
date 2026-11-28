# -*- coding: utf-8 -*-
# 拼页：左改前、右改后，各截卡片区；标题栏在屏幕之外，屏幕内容不带编号
import io, os, sys, json, hashlib
sys.path.insert(0, '/Users/machao/Desktop/小程序-新主体/docs/设计/拍照识别-20261017/_src'); sys.path.insert(0, '.')
from render import render
from PIL import Image
SP = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/t78/'
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SC = 0.64; CW = int(750 * SC)
W = CW * 2 + 48 + 80
# (输出名, 源 c 号, 栏左名, 栏右名, 标题, 位置行, 说明行)
CASES = [
 ('问079-同类-1', 1, '改前（主仓真渲染）', '改后（集成克隆已落地，真渲染）', '入库登记页　单据照片缩略图', 'pages/add、pages/add-tool', '图未到时的占位块：灰底改青瓷染色玻璃加线性文件图标；示意照片为纸面示意图，真机为实拍'),
 ('问078-079-同类-2', 2, '改前（主仓真渲染）', '改后（青瓷加深、失败改琥珀只写失败，拟改）', '业务经理待确认　银行流水小图', 'pages/plan、components/pg-plan', '加载中青瓷加图标，加载失败琥珀，两块不同色；失败二字不折行'),
 ('问079-同类-3', 3, '改前（主仓真渲染）', '改后（真渲染加拟改样式）', '客户提计划　银行流水上传小图', 'pages/plan、components/pg-plan', '加载中青瓷加图标，加载失败琥珀、字缩为加载失败不折行；「＋」添加块不动'),
 ('问079-同类-4', 4, '改前（主仓真渲染）', '改后（真渲染加拟改样式）', '旧版登记待核弹层　单据照片', 'components/inbound-hold-sheet', '第三张图仍在加载：近乎看不见的灰底改青瓷染色玻璃加线性文件图标；需在图外套一层视图放图标'),
 ('问079-同类-5', 5, '改前（主仓真渲染）', '改后（真渲染加拟改样式）', '出库详情　车辆照片、物流轨迹', 'pages/detail', '已传槽位与轨迹截图加载中青瓷加图标，加载失败琥珀、字缩为加载失败不折行；空位「＋」与「上传截图」不动'),
]
CSS = '''<style>*{box-sizing:border-box;margin:0;padding:0}body{background:#E9E6E1;color:#25272A;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;padding:36px 40px 44px;width:%dpx}
h1{font-size:24px;font-weight:700;line-height:1.4}h2{font-size:15px;font-weight:600;color:#43464A;margin-top:4px;line-height:1.5}
.cap{font-size:14px;color:#43464A;line-height:1.6;margin-top:10px}
.row{display:flex;gap:48px;margin-top:22px;align-items:flex-start}.col{flex:none}
.cl{font-size:15px;font-weight:600;margin-bottom:10px}
.ph{overflow:hidden;border-radius:26px;background:#E2DED7;box-shadow:0 8px 30px rgba(60,66,72,.14)}.ph img{display:block;width:100%%;height:auto}
</style>''' % W
res = {}
for name, n, lb, la, t, loc, cap in CASES:
    bi = SP + 'c%d_b.png' % n; ai = SP + 'c%d_a.png' % n
    h = ('<!doctype html><html><head><meta charset="utf-8">' + CSS.replace('%','%%') + '</head><body><h1>%s　%s</h1><h2>%s</h2><div class="cap">%s</div>'
         '<div class="row"><div class="col"><div class="cl">%s</div><div class="ph" style="width:%dpx"><img src="file://%s"></div></div>'
         '<div class="col"><div class="cl">%s</div><div class="ph" style="width:%dpx"><img src="file://%s"></div></div></div></body></html>') % (name, t, loc, cap, lb, CW, bi, la, CW, ai)
    fn = os.path.join(SP, name + '.html'); io.open(fn, 'w', encoding='utf-8').write(h)
    i = render(fn, os.path.join(OUT, name + '.png'), W, 600, maxh=4000)
    res[name] = {'H': i['H'], 'keys': [k for k in i if k not in ('txt','lab')],
                 'md5b': hashlib.md5(open(bi,'rb').read()).hexdigest()[:8], 'md5a': hashlib.md5(open(ai,'rb').read()).hexdigest()[:8]}
    print(name, res[name])
