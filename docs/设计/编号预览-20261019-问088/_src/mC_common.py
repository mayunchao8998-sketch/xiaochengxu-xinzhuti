# -*- coding: utf-8 -*-
# 代号 C 公共函数：额度小标、选择器、文稿页、半屏、胶囊等
from lcommon import *
import io, subprocess

CSSC = '''
.cqo{margin:8px 16px 0;padding:8px 12px;border-radius:14px;font-size:12px;line-height:1.6;color:#7A5518;background:rgba(150,96,31,.12);box-shadow:inset 0 0 0 .5px rgba(150,96,31,.18)}
.ctg{position:absolute;right:16px;bottom:196px;min-width:96px;padding:6px 12px;border-radius:16px;text-align:center;background:linear-gradient(158deg,rgba(214,170,90,.34),rgba(214,170,90,.16) 52%,rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(176,136,58,.34),0 4px 10px rgba(150,110,40,.16);backdrop-filter:blur(14px) saturate(1.2);z-index:3}
.ctg .k{font-size:11px;color:#6A4F1A;white-space:nowrap}.ctg .v{font-size:18px;font-weight:700;color:#5A4010;margin-top:2px}
.lite .ctg{background:#F4E8CC;box-shadow:inset 0 0 0 1px rgba(150,110,40,.4);backdrop-filter:none}
.cam{margin:12px 16px 0;padding:16px;border-radius:20px;background:linear-gradient(158deg,rgba(214,170,90,.28),rgba(214,170,90,.12) 52%,rgba(255,255,255,.46));box-shadow:inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(176,136,58,.30),0 8px 20px rgba(150,110,40,.12);backdrop-filter:blur(20px) saturate(1.2)}
.cam .tt{font-size:15px;font-weight:700;color:#5A4010}
.cam .cells2{margin-top:8px}.cam .cells2 .k{color:#6A4F1A}.cam .cells2 .v{color:#4A3408}
.lite .cam{background:#F8EFD8;box-shadow:inset 0 0 0 1px rgba(150,110,40,.36);backdrop-filter:none}
.cpl,.cwh,.cdg{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;padding:0 20px;border-radius:22px;font-size:14px;font-weight:600;white-space:nowrap;position:relative}
.cpl{color:#1F5A5C;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(31,90,92,.2),inset 0 0 0 1px rgba(66,146,150,.42),0 8px 18px rgba(48,120,124,.22);backdrop-filter:blur(14px)}
.cwh{color:#3E5A4A;background:linear-gradient(180deg,rgba(255,255,255,.84),rgba(244,244,241,.70));box-shadow:inset 0 3px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(60,76,68,.18),inset 0 0 0 1px rgba(255,255,255,.7),0 8px 18px rgba(30,36,40,.10);backdrop-filter:blur(14px)}
.cdg{color:#7A2E26;background:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(184,86,72,.38) 0%,rgba(184,86,72,.18) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(120,40,30,.2),inset 0 0 0 1px rgba(168,70,56,.42),0 8px 18px rgba(150,60,48,.20);backdrop-filter:blur(14px)}
.cpl.sm,.cwh.sm,.cdg.sm{height:32px;padding:0 14px;font-size:12px;border-radius:16px}
.cpl.sm:after,.cwh.sm:after,.cdg.sm:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .cpl{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42);backdrop-filter:none}
.lite .cwh{background:#F6F6F4;box-shadow:inset 0 0 0 1px #D2D4D2;backdrop-filter:none}
.lite .cdg{background:#F2D8D3;box-shadow:inset 0 0 0 1px rgba(168,70,56,.42);backdrop-filter:none}
.crow{display:flex;gap:12px}.crow>*{flex:1}
.cpk{position:absolute;left:16px;right:16px;bottom:196px;border-radius:22px;padding:8px;background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(250,250,248,.74));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 12px 30px rgba(60,66,90,.18);backdrop-filter:blur(28px);z-index:4}
.cpk .ptb{display:flex;gap:8px;padding:0 0 8px}
.cpk .pbn{flex:1;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:13px;color:#43464A;background:rgba(70,76,82,.07)}
.cpk .pbn.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.cpk .pit{display:flex;align-items:center;gap:12px;height:48px;padding:0 12px;border-radius:14px;font-size:14px;color:#25272A}
.cpk .pit .t{flex:1;white-space:nowrap}.cpk .pit .u{font-size:12px;color:#5F6368;white-space:nowrap}
.cpk .pit.hl{background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(255,255,255,.40));box-shadow:inset 0 0 0 1px rgba(66,146,150,.30)}
.cpk .pit .ico{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.10);flex-shrink:0}
.lite .cpk{background:#FDFBF7;backdrop-filter:none;box-shadow:0 0 0 .5px #D9D5CC}
.lite .cpk .pbn{background:#EFEFEC}.lite .cpk .pbn.on{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(24,88,92,.32)}
.lite .cpk .pit.hl{background:#E1F0EF;box-shadow:none}.lite .cpk .pit .ico{background:#fff;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.cch{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;border-radius:14px;font-size:13px;font-weight:600;color:#1F5A5C;white-space:nowrap;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.lite .cch{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.cin{color:#25272A;display:flex;align-items:center;gap:6px;white-space:nowrap}
.cin i{display:inline-block;width:1.5px;height:20px;background:#1F5A5C}
.um .cch{margin-right:4px}
.hd3 .rt{margin-left:auto;display:flex;align-items:center;gap:8px}
.hd3 .xx{width:44px;height:44px;display:flex;align-items:center;justify-content:center;margin-right:-12px}
.dsub{height:28px;margin:0 16px;display:flex;align-items:center;gap:8px;font-size:12px;color:#5F6368}
.dth{height:36px;margin:0 16px;display:flex;align-items:center;font-size:12px;color:#5F6368;border-bottom:.5px solid rgba(60,66,72,.14)}
.dth .a,.dr3 .a{flex:1;white-space:nowrap}.dth .n,.dr3 .n{width:74px;text-align:right;white-space:nowrap}
.dr3{height:52px;margin:0 16px;display:flex;align-items:center;font-size:13.5px;color:#25272A;border-bottom:.5px solid rgba(60,66,72,.12);position:relative}
.dr3 .mk{width:28px;flex-shrink:0;display:flex;align-items:center}
.dr3 .mk i{width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:700;color:#7A5518;background:linear-gradient(158deg,rgba(214,170,90,.5),rgba(255,255,255,.6));box-shadow:inset 0 0 0 1px rgba(176,136,58,.5)}
.dr3.sel,.dr3 .sel{background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(255,255,255,.34));box-shadow:inset 0 0 0 1px rgba(66,146,150,.34);border-radius:12px;margin-left:8px;margin-right:8px;padding:0 8px}
.dr3 .chg{color:#7A5518;font-weight:700;background:linear-gradient(158deg,rgba(214,170,90,.34),rgba(255,255,255,.4));border-radius:8px;padding:2px 4px;margin:0;width:74px;box-sizing:border-box}
.dr3.lk .a,.dr3.lk .n{color:#6B6F74}
.dtot{margin:8px 16px 0}.dtot .cells2{margin-top:0}.dtot .cells2 .v{font-size:20px}
.dpara{margin:16px 16px 0}.dpara .h{font-size:13px;color:#5F6368;margin-bottom:8px}
.dpara .tx{font-size:15px;line-height:1.7;color:#25272A;padding:8px 12px;border-radius:12px}
.dpara .tx.sel{background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(255,255,255,.34));box-shadow:inset 0 0 0 1px rgba(66,146,150,.34);position:relative}
.dpara .tx.sel:before,.dpara .tx.sel:after{content:'';position:absolute;width:10px;height:10px;border-radius:50%;background:#2F8A8C;box-shadow:0 0 0 2px #fff}
.dpara .tx.sel:before{left:-5px;top:-5px}.dpara .tx.sel:after{right:-5px;bottom:-5px}
.dpara .tx.chg{background:linear-gradient(158deg,rgba(214,170,90,.30),rgba(255,255,255,.4));box-shadow:inset 0 0 0 1px rgba(176,136,58,.34)}
.lite .dr3.sel,.lite .dpara .tx.sel{background:#E1F0EF;box-shadow:inset 0 0 0 1px rgba(66,146,150,.34)}
.lite .dr3 .chg,.lite .dpara .tx.chg{background:#F8EFD8;box-shadow:none}
.cfl{position:absolute;left:16px;display:flex;gap:4px;padding:4px;border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(250,250,248,.80));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 10px 26px rgba(60,66,90,.20);backdrop-filter:blur(24px);z-index:4}
.cfl span{height:44px;padding:0 16px;display:flex;align-items:center;font-size:14px;font-weight:600;border-radius:22px;color:#25272A;white-space:nowrap}
.cfl span.m{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.lite .cfl{background:#FDFBF7;box-shadow:0 0 0 .5px #D9D5CC;backdrop-filter:none}.lite .cfl span.m{background:#CDE5E4;box-shadow:none}
.cbar{position:absolute;left:16px;right:16px;bottom:34px;display:flex;gap:12px;align-items:center}
.cbar>*{flex:1;height:48px;border-radius:24px}
.cbar .cpl,.cbar .cwh,.cbar .cdg{height:48px;border-radius:24px;font-size:15px}
.cbar .fx1{flex:0 0 auto}
.cmp{position:absolute;left:16px;right:16px;bottom:34px;min-height:56px;border-radius:28px;display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;background:linear-gradient(180deg,rgba(255,255,255,.90),rgba(255,255,255,.68));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 8px 22px rgba(60,66,90,.14);backdrop-filter:blur(24px);font-size:14px}
.cmp .ph2{flex:1;color:#25272A;white-space:nowrap;overflow:hidden}
.cmp .go3{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.55),inset 0 0 0 1px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.2)}
.lite .cmp{background:#fff;box-shadow:0 0 0 .5px rgba(60,66,72,.22);backdrop-filter:none}.lite .cmp .go3{background:#CDE5E4;box-shadow:none}
.ctag{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;white-space:nowrap;color:#6A4F1A;background:linear-gradient(158deg,rgba(214,170,90,.34),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(176,136,58,.36)}
.ctag.g{color:#1F5A5C;background:linear-gradient(158deg,rgba(92,170,172,.30),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.ctag.r{color:#7A2E26;background:linear-gradient(158deg,rgba(184,86,72,.30),rgba(255,255,255,.42));box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(168,70,56,.38)}
.lite .ctag{background:#F4E8CC;box-shadow:none}.lite .ctag.g{background:#CDE5E4}.lite .ctag.r{background:#F2D8D3}
.dr .sht2{font-size:16px;font-weight:700;margin-bottom:8px;display:flex;align-items:center;gap:8px}
.dr .cells2{margin:8px 0 0}.dr .cells2 .v{font-size:22px}
.dr .lrow{display:flex;align-items:center;min-height:52px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}
.dr .lrow:first-of-type{border:0}.dr .lrow .a{flex:1}.dr .lrow .n{width:84px;text-align:right}
.dr .lrow .a small{display:block;font-size:11px;color:#5F6368;margin-top:2px}
.dr .btnrow{display:flex;gap:12px;margin-top:16px}.dr .btnrow>*{flex:1}
.dr .btnrow .cpl,.dr .btnrow .cwh,.dr .btnrow .cdg{height:48px;border-radius:24px;font-size:15px}
.seg3{display:flex;padding:4px;border-radius:22px;background:rgba(70,76,82,.08);box-shadow:inset 0 1px 2px rgba(60,66,72,.10)}
.seg3 div{flex:1;height:44px;border-radius:20px;display:flex;align-items:center;justify-content:center;font-size:13px;color:#43464A;white-space:nowrap}
.seg3 div.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.55) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 0 0 1px rgba(66,146,150,.42),0 3px 8px rgba(48,120,124,.16)}
.seg3 div.off{font-size:12px;color:#9A9EA3;background:rgba(70,76,82,.06)}
.lite .seg3{background:#EFEFEC;box-shadow:none}.lite .seg3 div.on{background:#CDE5E4;box-shadow:inset 0 0 0 1px rgba(66,146,150,.42)}
.cmenu{position:absolute;left:56px;width:220px;padding:6px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(250,250,248,.80));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 12px 30px rgba(60,66,90,.22);backdrop-filter:blur(28px);z-index:5}
.cmenu .mi{display:flex;align-items:center;gap:12px;height:44px;padding:0 12px;border-radius:14px;font-size:14px;color:#25272A}
.cmenu .mi.hl{background:linear-gradient(158deg,rgba(92,170,172,.22),rgba(255,255,255,.40));box-shadow:inset 0 0 0 1px rgba(66,146,150,.30);color:#1F5A5C;font-weight:600}
.lite .cmenu{background:#FDFBF7;backdrop-filter:none;box-shadow:0 0 0 .5px #D9D5CC}.lite .cmenu .mi.hl{background:#E1F0EF;box-shadow:none}
.chr{display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:.5px solid rgba(60,66,72,.12);position:relative}
.chr:first-child{border:0}
.chr .tx{flex:1;min-width:0}.chr .q{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chr .tm{font-size:12px;color:#80848A;margin-top:4px;display:flex;gap:8px;align-items:center}
.chr .st{width:44px;height:44px;margin-right:-12px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.chr.hlr{background:linear-gradient(158deg,rgba(92,170,172,.14),rgba(255,255,255,.30))}
.cfil{display:flex;gap:8px;margin:8px 16px 0;overflow:hidden}
.cfil span{position:relative;height:36px;padding:0 14px;border-radius:18px;display:flex;align-items:center;font-size:13px;color:#43464A;white-space:nowrap;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 0 #fff,0 2px 8px rgba(60,66,90,.07)}
.cfil span.on{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.cfil span:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .cfil span{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .cfil span.on{background:#CDE5E4;border-color:rgba(66,146,150,.42)}
.cdr{height:60px;margin:0 16px;display:flex;align-items:center;gap:12px;font-size:14px;border-bottom:.5px solid rgba(60,66,72,.12)}
.cdr .k{flex:1}.cdr .u{color:#5F6368;font-size:12px}
.cprog{height:4px;border-radius:2px;background:rgba(168,70,56,.2);overflow:hidden;position:absolute;left:20px;right:20px;bottom:5px}.cprog i{display:block;height:100%;background:rgba(168,70,56,.75)}
.cdg.arm{flex-direction:column;gap:0;position:relative;overflow:hidden}
.clk{display:inline-flex;vertical-align:middle}
.cglass{margin:12px 16px 0;padding:16px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.44));border:1px solid rgba(255,255,255,.8);backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 #fff,0 8px 24px rgba(60,66,90,.10)}
.lite .cglass{background:#fff;backdrop-filter:none;box-shadow:none;border:.5px solid rgba(60,66,72,.16)}
.cglass .fr{display:flex;align-items:center;min-height:44px;font-size:14px;border-top:.5px solid rgba(60,66,72,.12)}
.cglass .fr:first-of-type{border:0}.cglass .fr .k{width:72px;color:#5F6368;font-size:13px}.cglass .fr .v{flex:1;text-align:right;font-weight:600}
.cfu{display:flex;gap:8px;margin:8px 16px 0 56px;flex-wrap:wrap}
.cfu .sg{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 16px 0 12px;border-radius:18px;font-size:13px;font-weight:600;color:#25272A;position:relative;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.58));box-shadow:inset 0 1px 0 #fff,0 0 0 .5px rgba(60,50,40,.10),0 3px 10px rgba(60,66,90,.10);backdrop-filter:blur(14px)}
.cfu .sg:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.lite .cfu .sg{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22);backdrop-filter:none}
.ar3{display:flex;flex-wrap:wrap;gap:8px;margin:8px 16px 0 56px;align-items:center}
.ar3 .pl3{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px 0 10px;border-radius:16px;font-size:12px;color:#3E4348;white-space:nowrap;position:relative;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.52));box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 0 0 .5px rgba(60,50,40,.08)}
.ar3 .pl3:after{content:'';position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}
.ar3 .pl3.k{color:#1F5A5C;font-weight:600;background:linear-gradient(158deg,rgba(92,170,172,.30) 0%,rgba(66,146,150,.15) 52%,rgba(255,255,255,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(66,146,150,.40)}
.lite .ar3 .pl3{background:#FAFAF8;box-shadow:none;border:.5px solid rgba(60,66,72,.22)}.lite .ar3 .pl3.k{background:#CDE5E4}
'''
gen.CSS += CSSC

def sv(path, col='#43464A', sz=16, sw=1.9, fill='none'):
    return '<svg width=%d height=%d viewBox="0 0 24 24" fill=%s stroke="%s" stroke-width=%s stroke-linecap=round stroke-linejoin=round><path d="%s"/></svg>' % (sz, sz, fill, col, sw, path)
P_STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'
P_LOCK = 'M7 11V8a5 5 0 0110 0v3M5 11h14v9H5z'
P_DL = 'M12 4v11M7 11l5 5 5-5M5 20h14'
P_COPY = 'M8 8h10v12H8zM6 16V4h10'
P_BELL = 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4'
P_TASK = 'M5 4h14v16H5zM9 9h6M9 13h4'
P_PEN = 'M4 20l4-1 10-10-3-3L5 16z'
P_UNDO = 'M9 7L4 12l5 5M4 12h10a6 6 0 010 8'
P_X = 'M6 6l12 12M18 6L6 18'
P_BACK = 'M15 5l-7 7 7 7'
P_SEND = 'M12 19V6M6 11l6-6 6 6'
P_SPARK = 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'
P_FOLDER = 'M3 7h6l2 2h10v10H3z'
P_BOX = 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'
P_CHAT = 'M4 5h16v11H9l-5 4z'
P_CHART = 'M4 20V10M10 20V4M16 20v-8M22 20H2'
P_LIST = 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1'
P_YEN = 'M7 4l5 7 5-7M12 11v9M8 14h8M8 17h8'
P_ASK = 'M9 9a3 3 0 116 0c0 2-3 2-3 4M12 17h.1'
P_PLAN = 'M5 4h14v16H5zM9 9h6M9 13h4'
TEAL = '#1F5A5C'

def circ(path, col='#43464A', sz=32, ins=16):
    return '<span class=ico style="width:%dpx;height:%dpx;border-radius:50%%;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,.85);box-shadow:inset 0 1px 0 #fff,0 2px 6px rgba(60,66,90,.10);flex-shrink:0">%s</span>' % (sz, sz, sv(path, col, ins))

def hello(role='业务经理'):
    return '<div class=hi>%s<div class=bubA>%s</div></div>' % (orb(84), HELLO[role])

def ibx(mid=None, role='业务经理', quick=True, foot=True, tail=''):
    """输入区：mid 为 None 用占位；否则为已输入内容（深色）"""
    h = inputb('snap')
    if mid is not None:
        h = h.replace('发消息或按住说话…', '<span class=cin>%s</span>' % mid)
    out = h
    if quick: out += q4(QA[role])
    if foot: out += '<div class=foot>内容由AI生成</div>'
    return out + tail

def hd(title, right='', back=True):
    return '<div class=hd3>%s<b>%s</b>%s</div>' % ('<span class=bk>‹</span>' if back else '<span style="width:12px"></span>', title, ('<span class=rt>%s</span>' % right) if right else '')
XBTN = ''

def cellsK(*pairs):
    """数格：[(标签, 值), ...]"""
    return '<div class=cells2>%s</div>' % ''.join('<div><div class=k>%s</div><div class=v>%s</div></div>' % p for p in pairs)

def msg_card(title, inner, ico_glyph=None):
    """AI 回答气泡（不带 scope 行）"""
    return '<div class=hi style="align-items:flex-start;gap:8px">%s<div style="flex:1;min-width:0"><div class=g style="padding:16px;border-radius:20px 20px 20px 6px"><div class=tx style="font-size:14px;font-weight:600">%s</div>%s</div></div></div>' % (orb(32), title, inner)

def sheet(inner, lite=False):
    return '<div class=scrim3></div><div class=dr><div class=grab></div>%s</div>' % inner

# 文稿页 ----------------------------------------------------------------
ROWS = [('三级螺纹 25', '20.000', '4,050.00', '81,000.00'), ('三级螺纹 32', '12.500', '4,120.00', '51,500.00'), ('盘螺 8', '6.000', '4,300.00', '25,800.00')]
PARA = '三级螺纹 25 出得比上期多，盘螺 8 这期没有出库。'
def docrow(i, r=None, cls='', slot=None, chg=None):
    r = (r or ROWS)[i]
    ns = ''
    for j in range(1, 4):
        c = ' chg' if chg and j in chg else ''
        v = chg[j] if chg and j in chg else r[j]
        ns += '<span class="n%s">%s</span>' % (c, v)
    mk = '<span class=mk>%s</span>' % slot if slot is not None else ''
    return '<div class="dr3 %s">%s<span class=a>%s</span>%s</div>' % (cls, mk, r[0], ns)
def dochead_cols(slot=False):
    return '<div class=dth>%s<span class=a>品种</span><span class=n>吨数（吨）</span><span class=n>单价（元）</span><span class=n>金额（元）</span></div>' % ('<span style="width:28px"></span>' if slot else '')
def doc(title='某某钢构 出账稿', right=XBTN, sub='<span>数据截至 09:41</span>', rows=None, slot=None, para=PARA, parac='', tot=('38.500', '158,300.00'), extra=''):
    h = hd(title, right) + '<div class=dsub>%s</div>' % sub + dochead_cols(slot is not None)
    h += ''.join(rows if rows else [docrow(i, slot=(slot[i] if slot else None)) for i in range(3)])
    h += '<div class=dtot>%s</div>' % cellsK(('合计（吨）', tot[0]), ('合计（元）', tot[1]))
    if para is not None:
        h += '<div class=dpara><div class=h>说明</div><div class="tx %s">%s</div></div>' % (parac, para)
    return h + extra
BAR0 = '<div class=cbar><span class=cwh>复制</span><span class=cpl>导出</span></div>'
def DOCFR(lab, inner, lite=False, extra=''):
    return FR(lab, inner, lite, extra, 'docbg')
gen.CSS += '.ph.docbg{background:linear-gradient(180deg,#FBFBF9,#F3F2EF)!important}\n.dev .ph.docbg.lite{background:#FAFAF8!important}\n'

def cap2(tag, t): return '%s　%s' % (tag, t)

def save(name, title, meta, rows, n=2, rh=890):
    gen.OUT = OUT
    try:
        SHEET(name, title, meta, rows, n, OUT, h=len(rows) * rh + 130)
    except subprocess.CalledProcessError:
        pass
    print(name, 'done')

def listmd(rows, code):
    import io as _io
    p = os.path.join(LHERE, '清单片段-%s.md' % code)
    with _io.open(p, 'a', encoding='utf-8') as f:
        for r in rows: f.write('｜'.join(r).join(['', '']) + '\n')
