# -*- coding: utf-8 -*-
import sys, os, json, glob, csv
from sheets2 import *
from PIL import Image, ImageDraw, ImageFont
MAP = [('1-01','9-01','毛利','合并保留'),('1-02','9-02','毛利率','保留'),('1-03','9-03','出库吨','保留'),('1-04','9-04','销售额','保留'),
('X01','9-05','毛利为什么变','并入'),('X03','9-05','毛利为什么变','并入'),('X04','9-05','毛利为什么变','并入'),
('1-06','9-06','待核','并入'),('1-08a','9-06','待核','并入'),('X02','9-06','待核','并入'),
('1-05','9-07','两本账','并入（两本账合一，资金成本不重复扣）'),
('X06','9-08','按规格','并入'),('X07','9-08','按规格','并入'),('X08','9-09','谁卖的','保留'),
('1-10a','9-10','在库','并入'),('1-10c','9-10','在库','并入'),('1-10d','9-10','在库','并入'),
('1-10b','9-11','钱压在哪','并入'),('1-10e','9-11','钱压在哪','并入（62.10 改 62.11）'),
('1-09','9-12','8周走势','保留'),
('1-07','9-13','卡在哪','并入'),('1-08b','9-13','卡在哪','并入'),('1-08c','9-13','卡在哪','并入'),
('1-11a','9-14','亏损风险','并入'),('1-11b','9-14','亏损风险','并入'),('1-11c','9-14','亏损风险','并入'),('1-11d','9-14','亏损风险','并入（滞销）'),
('X14','9-15','待我确认','保留（5,561.99 改 5,562.00）'),
('X09','9-16','实时提醒','并入'),('X10','9-16','实时提醒','并入'),('X11','9-16','实时提醒','并入'),('X12','9-16','实时提醒','并入'),('X13','9-16','实时提醒','并入'),
('X05','9-17','该定的三件事','保留（新增独立半屏，见偏离说明）')]
with io.open(os.path.join(OUT2,'新旧编号对照.csv'),'w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f); w.writerow(['旧编号(v1 问094-1/2)','新编号(问094-9)','半屏名','处理']); [w.writerow(r) for r in MAP]
hs={}
for fn in glob.glob(os.path.join(OUT2,'_src','html','h_*.json')): hs.update(json.load(io.open(fn,encoding='utf-8')))
with io.open(os.path.join(OUT2,'清单.csv'),'w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f); w.writerow(['编号','半屏','帧','文件','半屏高度(pt)','失败帧显示的文字','AI句(正常帧)','主操作'])
    for S in all_sheets():
        for tag in ['正常','lite','失败','额度用尽','展开']:
            b='%s-%s-%s'%(S['id'],S['name'],tag)
            w.writerow([S['id'],S['name'],tag,b+'.png',hs.get(b,''),S['prog'] if tag in('失败','额度用尽') else '',S['ai'] if tag=='正常' else '',S['main']])
FONT='/System/Library/Fonts/Hiragino Sans GB.ttc'
ft=ImageFont.truetype(FONT,26); fs=ImageFont.truetype(FONT,20)
sh=all_sheets(); cols=6; tw=300
th=[]
for S in sh:
    im=Image.open(os.path.join(OUT2,'%s-%s-正常.png'%(S['id'],S['name']))).convert('RGB')
    im=im.crop((0,780,im.size[0],im.size[1])); im=im.resize((tw,int(im.size[1]*tw/im.size[0]))); th.append((S,im))
ch=max(i.size[1] for _,i in th)+56; rows=(len(th)+cols-1)//cols
cv=Image.new('RGB',(cols*(tw+20)+20,rows*ch+90),(236,233,227)); d=ImageDraw.Draw(cv)
d.text((20,20),'问094-9 第二版总览：17 个半屏（正常帧，半屏部分）。编号只在图外',font=ft,fill=(37,39,42))
for i,(S,im) in enumerate(th):
    x=20+(i%cols)*(tw+20); y=80+(i//cols)*ch
    cv.paste(im,(x,y+40)); d.text((x,y+6),'%s %s'%(S['id'],S['name']),font=fs,fill=(37,39,42))
cv.save(os.path.join(OUT2,'00-总览.png')); print('ok',cv.size)
