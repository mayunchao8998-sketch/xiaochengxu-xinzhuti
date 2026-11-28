# e5c5：网格式设计图逐帧并排。用法：python3 lab/render_out/e5c5_compose.py P119
import os,sys,glob
import numpy as np
from PIL import Image,ImageDraw,ImageFont
W='/tmp/wce5b_mine/w5c/'; D=os.path.join(os.path.expanduser('~/Desktop'),[n for n in os.listdir(os.path.expanduser('~/Desktop')) if n.endswith('-新主体')][0],'docs/设计/')
F=ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc',20)
P5=D+'五页预览-20261005/'
CFG={'P089':(D+'开屏-大白塔-20261004/欢迎印章abc.png',3,1),'P109':(P5+'exportsign-现在改后.png',4,1),
'P115':(P5+'搜索-1入口.png',2,1),'P117':(P5+'流水-录入时间与最近录入.png',2,1),'P119':(P5+'运维乙档-2修计划状态.png',3,3),
'P120':(P5+'运维乙档-3客户名合并.png',3,2),'P121':(P5+'运维乙档-4转交归属.png',3,2),'P122':(P5+'运维乙档-5我的最近操作.png',3,1),
'P123':(P5+'运维乙档-6手机号重新验证.png',3,1),'P125':(P5+'通知-2入口角标.png',3,1),'P128':(D+'运维代录选业务经理-20261004/图3-弹层与摘要.png',3,1)}
def trim(im,maxh=1700):
    a=np.asarray(im.convert('L'),dtype=float); r=np.where(a.std(axis=1)>2.5)[0]
    return im.crop((0,0,im.width,min(im.height,(r.max()+30) if len(r) else 300,maxh)))
def run(p):
    img,c,r=CFG[p]; im=Image.open(img).convert('RGB'); cw,ch=im.width/c,im.height/r; TW=330; pairs=[]
    for k in range(c*r):
        x,y=k%c,k//c; L=im.crop((int(x*cw),int(y*ch),int((x+1)*cw),int((y+1)*ch))); L=L.resize((TW,int(L.height*TW/L.width)))
        fs=sorted(glob.glob(W+'%s-%d.png'%(p,k+1))+glob.glob(W+'%s-%d[a-z].png'%(p,k+1))+(glob.glob(W+'%s-x*.png'%p) if k==0 else []))
        rs=[]
        for q in fs:
            t=trim(Image.open(q).convert('RGB')); rs.append(t.resize((TW,int(t.height*TW/t.width))))
        H=max([L.height]+[t.height for t in rs]); n=1+max(1,len(rs))
        C=Image.new('RGB',(TW*n+10*n,H+30),'white'); d=ImageDraw.Draw(C); C.paste(L,(0,30)); d.text((4,3),'%s 帧%d 设计'%(p,k+1),fill='black',font=F)
        for j,t in enumerate(rs): C.paste(t,((TW+10)*(j+1),30)); d.text(((TW+10)*(j+1)+4,3),'渲染 '+os.path.basename(fs[j])[:-4],fill=(200,0,0),font=F)
        if not rs: d.text((TW+14,3),'无渲染',fill=(200,0,0),font=F)
        pairs.append(C)
        # 每帧单独存一份
    cols=3; rows=[pairs[i:i+cols] for i in range(0,len(pairs),cols)]
    Wd=max(sum(x.width for x in rw) for rw in rows); Ht=sum(max(x.height for x in rw) for rw in rows)
    O=Image.new('RGB',(Wd,Ht),'white'); y=0
    for rw in rows:
        x=0
        for q in rw: O.paste(q,(x,y)); x+=q.width
        y+=max(q.height for q in rw)
    O.save('lab/render_out/f1x/%s.png'%p); print(p,O.size)
for a in sys.argv[1:]: run(a)
