import cv2, numpy as np
from PIL import Image
im=cv2.cvtColor(cv2.imread('去水印.png'),cv2.COLOR_BGR2RGB)
X0,Y0,X1,Y1=150,150,1130,1050
cr=im[Y0:Y1,X0:X1]; h,w=cr.shape[:2]
def ss(t): t=np.clip(t,0,1); return t*t*(3-2*t)
yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
a=ss(xx/(w*.10))*ss((w-1-xx)/(w*.10))*ss(yy/(h*.20))*ss((h-1-yy)/(h*.12))
rgba=np.dstack([cr,(a*255).astype(np.uint8)])
img=Image.fromarray(rgba,'RGBA').resize((750,int(round(750*h/w))),Image.LANCZOS)
print(img.size)
for q in (72,80):
    img.save('qj-q%d.webp'%q,quality=q,method=6)
img.save('乔家大院-首屏.webp',quality=78,method=6)
import os
for f in ('qj-q72.webp','qj-q80.webp','乔家大院-首屏.webp'): print(f,os.path.getsize(f))
# 轮廓（原图坐标，裁切后减偏移）
Y=300
main=[(258,243),(300,195),(318,182),(322,140),(356,100),(488,100),(490,92),(535,44),(545,38),(778,38),(790,50),(836,98),(968,98),(985,110),(1000,150),(1000,175),(1010,185),(1062,240),(1030,260),(1000,290),(1000,300),(365,300),(300,262)]
gate=[(40,392),(172,392),(172,300),(185,288),(340,284),(360,298),(360,392),(490,392),(490,600),(40,600)]
pf=[(842,322),(872,322),(872,355),(1048,352),(1078,366),(1084,316),(1114,316),(1114,372),(1165,374),(1170,395),(1195,432),(1135,440),(1135,520),(1092,520),(1092,442),(890,442),(890,603),(838,603),(838,442),(770,440),(765,430),(838,420)]
d=''
for poly in (main,gate,pf):
    pts=[(x-X0,y+Y-Y0) for x,y in poly]
    d+='M'+'L'.join('%d,%d'%p for p in pts)+'Z'
open('outline.txt','w').write('%d %d\n%s\n'%(w,h,d))
print(w,h,len(d))
