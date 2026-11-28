# -*- coding: utf-8 -*-
import math
def s2l(c):
    c/=255.0
    return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def l2s(c):
    c=max(0,min(1,c))
    return 12.92*c if c<=0.0031308 else 1.055*c**(1/2.4)-0.055
def hex2rgb(h):
    h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def rgb2ok(rgb):
    r,g,b=[s2l(x) for x in rgb]
    l=0.4122214708*r+0.5363325363*g+0.0514459929*b
    m=0.2119034982*r+0.6806995451*g+0.1073969566*b
    s=0.0883024619*r+0.2817188376*g+0.6299787005*b
    l,m,s=[x**(1/3) for x in (l,m,s)]
    L=0.2104542553*l+0.7936177850*m-0.0040720468*s
    a=1.9779984951*l-2.4285922050*m+0.4505937099*s
    b2=0.0259040371*l+0.7827717662*m-0.8086757660*s
    return L,math.hypot(a,b2),math.degrees(math.atan2(b2,a))%360
def ok2rgb(L,C,H):
    a=C*math.cos(math.radians(H)); b=C*math.sin(math.radians(H))
    l=(L+0.3963377774*a+0.2158037573*b)**3
    m=(L-0.1055613458*a-0.0638541728*b)**3
    s=(L-0.0894841775*a-1.2914855480*b)**3
    r=4.0767416621*l-3.3077115913*m+0.2309699292*s
    g=-1.2684380046*l+2.6097574011*m-0.3413193965*s
    bb=-0.0041960863*l-0.7034186147*m+1.7076147010*s
    return [r,g,bb]
def tohex(rgb):
    return '#%02X%02X%02X'%tuple(round(l2s(x)*255) for x in rgb)
def ingamut(rgb): return all(-1e-4<=x<=1+1e-4 for x in rgb)
TEAL=['#fafefd','#f3fbf9','#e0f8f3','#ccf3ea','#b8eae0','#a1ded2','#83cdc1','#53b9ab','#12a594','#0d9b8a','#008573','#0d3d38']
ANCH={8:'#5CAAAC',9:'#429296',11:'#1F5A5C'}
def build():
    t=[rgb2ok(hex2rgb(h)) for h in TEAL]
    an={k:rgb2ok(hex2rgb(v)) for k,v in ANCH.items()}
    hue=sum(v[2] for v in an.values())/3.0
    out={}
    for k in range(1,13):
        if k in ANCH: out[k]=ANCH[k]; continue
        if k<=7:
            # 明度照 teal；饱和按 8 阶锚点与 teal8 的比例收；色相用青瓷
            ratio=an[8][1]/t[7][1]
            L=t[k-1][0]; C=t[k-1][1]*ratio
        elif k==10:
            L=(an[9][0]*0.5+an[11][0]*0.5); C=(an[9][1]+an[11][1])/2
        else: # 12
            L=t[11][0]*0.97; C=t[11][1]*(an[11][1]/t[10][1])
        for _ in range(40):
            rgb=ok2rgb(L,C,hue)
            if ingamut(rgb): break
            C*=0.96
        out[k]=tohex(rgb)
    return out,hue
if __name__=='__main__':
    o,h=build(); print('hue',h)
    for k in range(1,13): 
        L,C,H=rgb2ok(hex2rgb(o[k])); print(k,o[k],round(L,3),round(C,3),round(H,1),'teal L',round(rgb2ok(hex2rgb(TEAL[k-1]))[0],3))
