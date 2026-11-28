# -*- coding: utf-8 -*-
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nB_pg import *
gen.CSS += '''
.pickx{margin:12px 16px 0;padding:16px}.pickx .pn{font-size:15px;font-weight:600;color:#25272A}
.pickx .row{display:flex;align-items:center;gap:12px;margin-top:12px}
.pickx .plink{flex:1;display:flex;align-items:center;justify-content:center;height:44px;border-radius:22px;font-size:14px;color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(246,246,244,.7));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,66,72,.14)}
.toastc{position:absolute;left:50%;top:46%;transform:translateX(-50%);padding:12px 20px;border-radius:14px;background:rgba(40,44,50,.82);color:#fff;font-size:15px;z-index:9}
.errx{margin:12px 16px 0;padding:12px 16px;border-radius:16px;background:linear-gradient(158deg,rgba(214,120,110,.30),rgba(214,120,110,.14) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(168,72,60,.32)}
.errx .t{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#7A2F28}
.errx .cells2{background:none;box-shadow:none;border-radius:0;margin-top:12px}
'''
def page(extra='', toast=''):
    pick = '<div class="g pickx"><div class=pn>选择文件：发货表 / 每日报价 / 结算单</div><div class=row><div class=cbtn style="flex:1">选择文件</div><div class=plink>拍照识别报价单</div></div></div>'
    return HD('导入') + pick + extra + toast
def err(kind):
    if kind == 'file': t, c = '文件超过上限', CE(('本次文件（MB）', '32.6'), ('上限（MB）', '20.0'), big=20, amber=(0,))
    else: t, c = '图片超过上限', CE(('本次图片（MB）', '9.2'), ('上限（MB）', '7.0'), big=20, amber=(0,))
    return '<div class=errx><div class=t>%s</div>%s</div>' % (t, c)
TOASTC = '<div class=toastc>文件太大</div>'
a = [FR('L348 改前　选了超大文件：一句「文件太大」，不说多大、限多大', page('', TOASTC)),
     FR('L348-1 改后　超限当场报数：本次文件几 MB、上限几 MB', page(err('file')))]
b = [FR('L348 改前　拍照识别选了大图：同样只说太大', page('', TOASTC)),
     FR('L348-2 改后　大图超限：本次图片几 MB、上限几 MB', page(err('img')))]
c = [FR('L348-1 .lite　文件超限', page(err('file')), True), FR('L348-2 .lite　图片超限', page(err('img')), True)]
bld('L348-超限报具体数字', 'L348 导入超限立即报具体数字', '落点：入库／报价导入页（pages/import）。数字只涉及文件大小与上限，不涉及额度金额，各岗位一致。第三排为 .lite 降级。', [a, b, c])
