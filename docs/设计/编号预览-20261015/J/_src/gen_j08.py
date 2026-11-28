# -*- coding: utf-8 -*-
# J08 两个新按钮的预览图：现在（真渲染）｜加按钮后｜点了以后问 AI。只新建 J08-*.html/png，不改公共文件。
import subprocess, base64, os, sys, glob
from common import *
HERE=os.path.dirname(os.path.abspath(__file__))
ROOT='/Users/machao/Desktop/小程序-新主体'
TMP=sys.argv[1]            # 草稿目录（scratchpad），放中间 html/png
OUT=os.path.abspath(os.path.join(HERE,'..'))
R=os.path.join(TMP,'r'); os.makedirs(R,exist_ok=True)
for f in glob.glob(R+'/*'): os.remove(f)
subprocess.run(['perl','-e','alarm 180; exec @ARGV','node',os.path.join(HERE,'j08_render.js'),R],check=True)
HH={'plan':1900,'ask_draft':1900,'inv':1400,'ask_rec':1400}   # 提计划那张整页取高，草稿表在悬浮条上方完整可见
for h in sorted(glob.glob(R+'/*.html')):
    k=os.path.basename(h).split('_')[0] if not os.path.basename(h).startswith('ask') else '_'.join(os.path.basename(h)[:-5].split('_')[:2])
    env=dict(os.environ,E5C_H=str(HH.get(k,1400)),E5C_MAX=str(HH.get(k,1400)))
    subprocess.run(['perl','-e','alarm 120; exec @ARGV','node',ROOT+'/lab/e5b_cdp.js',h,h[:-5]+'.png'],check=True,env=env)
def img(n,hh):
    b=base64.b64encode(open(os.path.join(R,n+'.png'),'rb').read()).decode()
    return '<img src="data:image/png;base64,%s" style="display:block;width:375px;height:%dpx">'%(b,hh)
def fr(label,n,hh=700):
    return cell(label,'<div class=dev><div class=ph style="height:%dpx">%s</div></div>'%(hh,img(n,hh)))
def row(pre,l):
    s='_lite' if l else ''
    hh=950 if pre=='plan' else 700
    return [fr('① 现在',pre+'_now'+s,hh),fr('② 加按钮后',pre+'_new'+s,hh),fr('③ 点了以后',('ask_draft' if pre=='plan' else 'ask_rec')+s,hh)]
gen.OUT=OUT
def sheet(name,title,meta,pre):
    rows=[row(pre,False),row(pre,True)]
    shot(page(title,meta,''.join(G(*r) for r in rows)),name,3*391+2*28+80,2*(1050 if pre=='plan' else 800)+130)
sheet('J08-提计划草稿入口','J08 提计划草稿：入口卡加一颗「问 AI 整理成草稿」','上排正常，下排 .lite。落在：提计划页入口卡（单车／多车下方）；业务经理、客户、运维可见。',  'plan')
sheet('J08-对账入口','J08 对账：结论条下加一颗「问 AI 差在哪」','上排正常，下排 .lite。落在：发票对账页结论条下方，仅「存在差异」时出；物采、领导同页可见。','inv')
print('J08 done')
