# -*- coding: utf-8 -*-
import subprocess, os
CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT=os.path.abspath('..')
CSS='''
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,"PingFang SC",sans-serif;background:#ECE9E3;color:#25272A;padding:30px 40px}
h1{font-size:18px;font-weight:600;margin-bottom:6px}.meta{font-size:12px;color:#5F6368;margin-bottom:22px}
.grid{display:flex;gap:28px;align-items:flex-start;margin-bottom:34px}
.cw .cp{font-size:12px;color:#5F6368;margin-bottom:8px}
.ph{width:375px;height:560px;border-radius:22px;overflow:hidden;position:relative;background:linear-gradient(165deg,#F2F0EC,#EAE7E2 58%,#E3DFD8);box-shadow:0 8px 30px rgba(60,66,72,.14)}
.hd{padding:16px 16px 6px;font-size:13px;font-weight:600}
.glass{margin:8px 12px 0;padding:6px 14px 12px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.46),rgba(255,255,255,.26));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 6px 18px rgba(60,66,72,.08)}
.sec{font-size:12px;color:#5F6368;padding:10px 0 2px}
.f{display:flex;align-items:center;min-height:44px;border-bottom:.5px solid rgba(60,66,72,.12);font-size:13px}
.f:last-child{border:0}.f .k{width:74px;color:#5F6368;flex-shrink:0}.f .v{flex:1;text-align:right;color:#25272A}.f .v.ph2{color:#80848A}
/* 归属行 */
.own{display:flex;align-items:center;min-height:52px;margin:8px -6px 4px;padding:0 10px 0 12px;border-radius:14px;background:rgba(255,255,255,.72);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 2px 8px rgba(60,66,72,.07);font-size:13px}
.own .k{width:68px;color:#5F6368}.own .r{flex:1;display:flex;align-items:center;justify-content:flex-end;gap:8px}
.av{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:#fff;background:linear-gradient(160deg,rgba(92,100,107,.88),rgba(92,100,107,.62));box-shadow:inset 0 1px 0 rgba(255,255,255,.45)}
.nm{font-weight:600}.arr{color:#80848A;margin-left:2px}
.tag{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:12px;color:#7A6540;background:rgba(122,101,64,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.tag i{width:6px;height:6px;border-radius:50%;border:1.5px solid #7A6540}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px 68px}
.c{padding:6px 14px;border-radius:12px;font-size:12px;color:#43464A;background:rgba(70,76,82,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.c.on{background:rgba(255,255,255,.88);color:#25272A;font-weight:600;box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,72,.10)}
.ro{opacity:1}
.sheetw{position:absolute;inset:0;background:rgba(37,39,42,.42)}
.sheet{position:absolute;left:0;right:0;bottom:0;padding:10px 14px 18px;border-radius:24px 24px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.80),rgba(246,246,244,.72));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.grab{width:36px;height:4px;border-radius:2px;background:rgba(60,66,72,.25);margin:0 auto 12px}
.st{display:flex;align-items:center;font-size:15px;font-weight:600;margin-bottom:10px}.st .x{margin-left:auto;font-weight:400;color:#5F6368}
.li{display:flex;align-items:center;gap:12px;height:56px;padding:0 12px;border-radius:14px;margin-bottom:6px;font-size:14px;background:rgba(255,255,255,.34)}
.li .u{margin-left:auto;font-size:12px;color:#5F6368}
.li.on{background:rgba(255,255,255,.94);box-shadow:inset 0 1px 0 #fff,0 3px 10px rgba(60,66,72,.10)}
.li.on .u{color:#3E5A4A;font-weight:600}
.li.none .av{background:rgba(70,76,82,.14);color:#5F6368}
.btn{margin:12px 12px 0;height:46px;border-radius:14px;background:linear-gradient(#5A7064,#46594E);color:#fff;font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.sum{display:flex;justify-content:space-between;font-size:13px;padding:11px 0;border-bottom:.5px solid rgba(60,66,72,.12)}.sum .k{color:#5F6368}
.big{font-size:12px;color:#5F6368}
'''
def page(title, meta, body): return '<!doctype html><meta charset=utf-8><style>%s</style><h1>%s</h1><div class=meta>%s</div>%s'%(CSS,title,meta,body)
def shot(html,name,w,h):
    p=os.path.join(OUT,name+'.html'); open(p,'w',encoding='utf-8').write(html)
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=%d,%d'%(w,h),'--screenshot='+os.path.join(OUT,name+'.png'),'file://'+p],check=True,capture_output=True)
