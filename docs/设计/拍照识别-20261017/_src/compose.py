# -*- coding: utf-8 -*-
# 问044 第三次退补：把 _img/ 里 改前 N_b.png（真渲染）与 改后 N_a.png 拼成同一页两栏，写 问044-N.html/.png
import io, os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import render
from PIL import Image
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(OUT, '_img')
W = 880
INFO = {
 '1': ('入库登记页 pages/add', '入口按钮', '改后只多一块入口（拍照识别、相册），其余字段、标签、顺序与提交按钮同改前', False, 375),
 '2': ('出库详情页 pages/detail 出库单卡', '拍照后识别中', '改后：「拍照或选图 · 自动识别」行染青瓷，行下加识别状态条（青瓷图标块）；单据编号、实发吨数骨架占位，其余同改前。改前为示意：原生 wx.showLoading「识别中」转圈层（渲染器不含），按其外观示意，其余为真页面渲染', True, 375),
 '3': ('出库详情页 pages/detail ＋ 核对弹层 components/ai-confirm', '识别结果回填待核对', '改后：状态条（已识别 1、待核对 1，照片缩略图）；识别值只在单据编号旁标小「识别」，不整格染色；实发吨数待核对，整格染琥珀。弹层对应行同样处理，卡内字段与按钮留白不少于 24rpx', False, 375),
 '4': ('出库详情页 pages/detail 出库单卡', '识别失败或看不清', '改后：失败状态条（琥珀图标块）；单据编号、实发吨数清空，格子只描灰框并标「看不清」「未识别」，实发合计显示「—」；按钮文字左右留白不少于 24rpx，文案不变', False, 375),
 '5': ('入库登记页 pages/add', '人改了某个数后', '同一份数据：识别 12.480，人改 12.840，改前无标记；改后该格染靛并标「识别 12.480」；识别值只标小「识别」，待核对格整格染琥珀', False, 375),
 '6': ('出库详情页 pages/detail 出库单卡', '出库盖章单入口行', '改后只把「拍照或选图 · 自动识别」行染青瓷渐变，文案照原文；按钮文字左右留白不少于 24rpx，其余同改前', False, 375),
 '7': ('进项发票半屏 components/invoice-sheet', '进项发票核销', '改后：上传卡下加入口按钮（拍照识别、相册）与状态条；含税合计格与发票金额标「待核对」整格染琥珀，首张发票号只标小「识别」，其余同改前', False, 375),
 '8': ('出库详情页 ＋ 核对弹层（窄屏压力测试）', '窄屏核对（问044-3 的窄版）', '压力测试：640 宽渲染、框宽 320，比 320pt（750rpx）更窄，rpx 在真 320pt 机上与 750 宽排版相同；改动同问044-3', False, 320),
 '9': ('入库登记页 pages/add', '拍照后识别中', '改后：识别状态条（青瓷图标块）；车牌号、建龙发货单号、两项件数与理论重量骨架占位，其余字段同改前', False, 375),
 '10': ('入库登记页 pages/add', '识别结果回填待核对', '改后：状态条（已识别 5、待核对 4，照片缩略图）；车牌号、建龙发货单号、供货单位、两项规格只标小「识别」，不整格染色；两项件数与理论重量整格染琥珀标「待核对」，其余照改前', False, 375),
 '11': ('入库登记页 pages/add', '识别失败或看不清（只认出车牌）', '改后：失败状态条（琥珀图标块；重拍、手工填写）；车牌号只标小「识别」；建龙发货单号标「看不清」，件数、理论重量标「未识别」，空格用页面原有的浅灰占位字，吨数合计显示「—」，其余同改前', False, 375),
}
CSS = '''<style>*{box-sizing:border-box;margin:0;padding:0}body{background:#E9E6E1;color:#25272A;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;padding:36px 40px 44px;width:%dpx}
h1{font-size:24px;font-weight:700;line-height:1.4}h2{font-size:15px;font-weight:600;color:#43464A;margin-top:4px;line-height:1.5}
.cap{font-size:14px;color:#43464A;line-height:1.6;margin-top:10px}
.row{display:flex;gap:48px;margin-top:22px;align-items:flex-start}.col{flex:none}
.cl{font-size:15px;font-weight:600;margin-bottom:10px;color:#25272A}
.ph{position:relative;overflow:hidden;border-radius:26px;background:#E2DED7;box-shadow:0 8px 30px rgba(60,66,72,.14)}
.ph img{display:block;width:100%%;height:auto}
.toast{position:absolute;left:50%%;top:42%%;transform:translateX(-50%%);width:112px;padding:18px 0 16px;border-radius:12px;background:rgba(17,17,17,.7);color:#fff;font-size:15px;text-align:center}
.toast i{display:block;width:30px;height:30px;margin:0 auto 12px;border-radius:50%%;border:3px solid rgba(255,255,255,.3);border-top-color:#fff}
</style>''' % W
def build(no):
    page, name, note, toast, fw = INFO[no]
    bi = Image.open(IMG + '/%s_b.png' % no); ai = Image.open(IMG + '/%s_a.png' % no)
    sc = fw / bi.width
    fh = int(round(max(bi.height, ai.height) * sc))
    t = '<div class="toast"><i></i>识别中</div>' if toast else ''
    h = ('<!doctype html><html><head><meta charset="utf-8">' + CSS + '</head><body>'
         '<h1>问044-%s　%s</h1><h2>%s</h2><div class="cap">%s</div>'
         '<div class="row"><div class="col"><div class="cl">改前%s</div><div class="ph" style="width:%dpx;height:%dpx"><img src="_img/%s_b.png">%s</div></div>'
         '<div class="col"><div class="cl">改后</div><div class="ph" style="width:%dpx;height:%dpx"><img src="_img/%s_a.png"></div></div></div></body></html>'
         % (no, name, page, note, '（部分为示意）' if toast else '（真页面渲染）', fw, fh, no, t, fw, fh, no))
    fn = os.path.join(OUT, '问044-%s.html' % no)
    io.open(fn, 'w', encoding='utf-8').write(h)
    return fn
if __name__ == '__main__':
    res = {}
    for no in INFO:
        fn = build(no)
        i = render(fn, os.path.join(OUT, '问044-%s.png' % no), W, 600, maxh=4000)
        res[no] = {'sw': i['sw'], 'cw': i['cw'], 'ov': i['ov'], 'ovl': i['ovl'], 'H': i['H']}
        print(no, res[no])
    json.dump(res, io.open('/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/aft/compose_chk.json', 'w'), ensure_ascii=False)
