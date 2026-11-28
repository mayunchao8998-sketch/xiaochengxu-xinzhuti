# 改前真渲染 → 合成手机屏大小的图（只拼接/加遮罩，不画任何界面元素）
from PIL import Image
R='/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/real/'; O='/Users/machao/Desktop/小程序-新主体/docs/设计/拍照识别-20261017/改前渲染/'
def ext(im,h):
    c=Image.new('RGB',(750,h)); c.paste(im.convert('RGB'),(0,0))
    if im.height<h:
        last=im.convert('RGB').crop((0,im.height-1,750,im.height)).resize((750,h-im.height)); c.paste(last,(0,im.height))
    return c
def crop(n,h=1520): return Image.open(R+n+'.png').convert('RGB').crop((0,0,750,h))
crop('addf_a').save(O+'b_addf.png')
ext(Image.open(R+'detail.png'),1520).save(O+'b6_detail.png')
ext(Image.open(R+'detailtip.png'),1520).save(O+'b4_detailtip.png')
crop('addf_b').save(O+'b5_add.png')
Image.open(R+'inv.png').convert('RGB').save(O+'b7_inv.png')
# 2：详情卡底 + 原生「识别中」层（渲染器不含 wx.showLoading，层由 gen.py 叠加，为示意）
ext(Image.open(R+'detail.png'),1520).save(O+'b2_detail.png')
# 3：详情卡底 + 真 ai-confirm 组件（暗遮罩 rgba(40,34,28,.28) 取自组件 wxss）
bg=ext(Image.open(R+'detail.png'),1520).convert('RGBA')
ov=Image.new('RGBA',bg.size,(40,34,28,int(.28*255))); bg=Image.alpha_composite(bg,ov)
cf=Image.open(R+'cf.png').convert('RGB').crop((0,626,750,1200)); bg.paste(cf,(0,1520-cf.height))
bg.convert('RGB').save(O+'b3_confirm.png')
print('ok')
