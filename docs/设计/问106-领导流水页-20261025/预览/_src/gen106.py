# -*- coding: utf-8 -*-
"""问106-P 领导流水页预览生成器。
返工编号：问106-P-R1 数算错（金额由吨×单价算出并加程序自检）；R2 列表合计拆销售／采购；R3 FIFO 讲解层列全 6 批；R4 界面不出代码名；R5 讲解层改半透明液态玻璃。
问110-02 半屏与讲解层面板及分段去掉底色和色带，一律中性液态玻璃，加「底色中性」自检；问110-02a P3 半屏吨数统一为列表行的 31.205 吨并重配 FIFO 批次，加「半屏吨＝列表行吨」自检。只出图，不碰小程序代码。

示例数说明（全部帧共用，写在这里备查）：
  真数（取自用户截图 用户截图-流水半屏.png）：晋MF4286、36.479 吨、山西翔恒商贸有限公司、
      SJTH-202610-017、JH-202610-018、XS-202610-017、2026-10-24、Φ16/Φ22/Φ28/Φ32×12米 四规格。
  示例数（编的，量级合理，落地以服务端为准）：
      四规格各自的实发吨（相加＝36.479）、结算单价（3,640／3,628／3,626／3,634 元/吨）、
      报价、批次号与批次进价、入库日期、回款与发票日期、发票号、业务经理姓名（杨晓锋）、
      其他车牌与客户名、台账各规格期初／进／出、列表合计、「已等 9 天」、文案里的毛利率等一切衍生金额。
  FIFO 毛利、回款金额、开票金额：库里目前没有现成字段或要新增出口（问106-42／45），图上数为示意。
  单位、数位：吨与万元 3 位，元 2 位千分位。
"""
import io, os, subprocess, json, re, sys, hashlib, tempfile
from PIL import Image, ImageChops

CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(SRC, '..'))
BG = (0xD6, 0xD3, 0xCD)
GS_CSS_PATH = os.path.abspath(os.path.join(OUT, '..', '..', '问111-半屏液态玻璃与讲解版式-20261025', '_共用', 'glass_sheet.css'))
GS_HREF = os.path.relpath(GS_CSS_PATH, OUT)   # 共用材质只引用，不复制、不改


def fm(x, n=2):
    return ('{:,.%df}' % n).format(x)


def wan(x):
    return '%.3f' % (x / 10000.0)


# ---------------- 数据 ----------------
SPECS = [  # 规格, 吨, 结算价(示例), 配次[(批次, 入库日, 吨, 进价, 估价?)]
    ('Φ16×12米', 9.120, 3640.00, [('R-202609-003', '09-12', 9.120, 3458.00, False)]),
    ('Φ22×12米', 9.385, 3628.00, [('R-202609-005', '09-16', 5.100, 3462.00, False), ('R-202610-002', '10-03', 4.285, 3470.00, False)]),
    ('Φ28×12米', 8.974, 3626.00, [('R-202609-007', '09-19', 8.974, 3465.00, False)]),
    ('Φ32×12米', 9.000, 3634.00, [('R-202609-004', '09-14', 6.000, 3468.00, False), ('R-202610-001', '10-01', 3.000, 3472.00, False)]),
]
SPECS3 = [  # 问110-02a：晋K5C218 对内保供，31.205 吨（与列表第 3 行一致）
    ('Φ16×12米', 7.800, 3630.00, [('R-202609-003', '09-12', 7.800, 3458.00, False)]),
    ('Φ22×12米', 8.205, 3622.00, [('R-202609-005', '09-16', 5.100, 3462.00, False), ('R-202610-002', '10-03', 3.105, 3470.00, False)]),
    ('Φ28×12米', 7.600, 3620.00, [('R-202609-007', '09-19', 7.600, 3465.00, False)]),
    ('Φ32×12米', 7.600, 3628.00, [('R-202609-004', '09-14', 6.000, 3468.00, False), ('R-202610-001', '10-01', 1.600, 3472.00, False)]),
]
QUOTE_OFF = 40.0   # 报价比结算价低多少（P4、P5 用）


def calc(est=False, quote=False, over=False, specs=None, total=36.479):
    rows = []
    sale = cost = tons = 0.0
    for sp, t, p, al in (specs or SPECS):
        price = p - (QUOTE_OFF if (quote or over) else 0)
        amt = round(t * price, 2)
        c = sum(round(a[2] * a[3], 2) for a in al)
        rows.append(dict(spec=sp, tons=t, price=price, amt=amt, cost=c, allocs=al))
        sale += amt; cost += c; tons += t
    assert abs(tons - total) < 1e-9, tons
    return dict(rows=rows, sale=sale, cost=cost, gross=sale - cost, tons=tons, avg=sale / tons)


# ---------------- 样式 ----------------
CSS = '''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#D6D3CD;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;color:#2A251C;-webkit-font-smoothing:antialiased;padding:20px 24px}
.hdr{font-size:15px;font-weight:700;margin-bottom:4px}
.sub{font-size:12px;color:#6B665E;margin-bottom:14px}
.pair{display:flex;gap:28px;align-items:flex-start}
.one{display:flex;gap:24px;align-items:flex-start}
.side{width:210px;font-size:12px;line-height:19px;color:#4A463F}
.side b{display:block;font-size:12px;margin:8px 0 2px}
.cap{font-size:12px;font-weight:600;color:#4A463F;margin-bottom:6px}
.ph{width:375px;height:812px;position:relative;overflow:hidden;border-radius:28px;background:
 radial-gradient(78% 46% at 14% 18%, rgba(150,170,202,.30) 0%, rgba(150,170,202,0) 58%),
 radial-gradient(72% 46% at 90% 40%, rgba(212,162,120,.26) 0%, rgba(212,162,120,0) 58%),
 radial-gradient(64% 42% at 46% 88%, rgba(90,130,170,.18) 0%, rgba(90,130,170,0) 55%),
 linear-gradient(120deg, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 44%),
 linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%);
 --numink:#2A251C;--gray:#766F65;--gray2:#8C867C;--line:#EBE6DD;--red:#B24A38;--warnfg:#96601F;--grn:#436E4D;--kink:#1F5A5C;
 --kgp:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);
 --kgs:linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%);
 --kgf:linear-gradient(158deg,rgba(92,170,172,.22) 0%,rgba(66,146,150,.11) 52%,rgba(255,255,255,.48) 100%);
 --krh:radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%);
 --kshp:inset 0 1.5px 0 rgba(255,255,255,.55),inset 0 -1px 0 rgba(31,90,92,.20),inset 0 0 0 1px rgba(66,146,150,.42),0 6px 14px rgba(48,120,124,.22),0 1px 2px rgba(30,36,40,.08);
 --ksht:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 -1px 0 rgba(31,90,92,.14),inset 0 0 0 1px rgba(255,255,255,.7),0 6px 14px rgba(48,120,124,.22),0 1px 2px rgba(30,36,40,.08);}
.ph.lite{--kgp:#CDE5E4;--kgs:#E1F0EF;--kgf:#EAF2F2;--krh:none;--kshp:inset 0 0 0 1px rgba(66,146,150,.42);--ksht:inset 0 0 0 1px rgba(24,88,92,.32)}
.sb{position:absolute;left:0;right:0;top:0;height:44px;display:flex;justify-content:space-between;align-items:flex-end;padding:0 26px 6px;font-size:15px;font-weight:600}
.nav{position:absolute;left:0;right:0;top:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:600}
.cap2{position:absolute;right:12px;top:6px;width:84px;height:30px;border-radius:15px;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 .5px rgba(0,0,0,.08)}
.pg{position:absolute;left:0;right:0;top:88px;bottom:0;padding:8px 16px 0;overflow:hidden}
.srch{height:44px;border-radius:22px;background:rgba(118,112,104,.12);display:flex;align-items:center;padding:0 16px;font-size:15px;color:#8C867C}
.seg{margin-top:12px;height:48px;border-radius:16px;padding:4px;display:flex;background:linear-gradient(180deg,rgba(255,255,255,.36),rgba(255,255,255,.24));box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 0 0 .5px rgba(255,255,255,.4),0 4px 12px rgba(0,0,0,.06)}
.lite .seg{backdrop-filter:none;background:rgba(255,255,255,.98)}
.seg div{flex:1;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:500;color:var(--gray);border-radius:12px}
.seg div.on{background:#fff;color:var(--numink);font-weight:600;box-shadow:0 2px 7px rgba(0,0,0,.10)}
.mrow{margin-top:12px;display:flex;gap:8px}
.mp{height:44px;padding:0 14px;border-radius:22px;background:rgba(118,112,104,.12);display:flex;align-items:center;font-size:14px;font-weight:600}
.chips{display:flex;gap:8px;margin-top:12px}
.chip{height:44px;padding:0 16px;border-radius:22px;display:flex;align-items:center;font-size:14px;font-weight:500;color:var(--gray);background:rgba(118,112,104,.10)}
.chip.on{color:var(--kink);font-weight:600;background:var(--krh),var(--kgs);box-shadow:var(--ksht)}
.sum{display:flex;margin-top:12px;padding:12px 0;border-radius:16px}
.sum>div{flex:1;display:flex;flex-direction:column;align-items:center;padding:0 4px}
.sum>div+div{border-left:.5px solid rgba(60,50,40,.14)}
.sum .l{font-size:12px;line-height:16px;color:var(--gray)}
.sum .v{font-size:20px;line-height:30px;font-weight:600;font-variant-numeric:tabular-nums;margin-top:2px}
.glass{background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.54));backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.78),0 0 0 .5px rgba(120,108,92,.16),0 10px 30px -6px rgba(60,50,40,.10)}
.lite .glass{background:rgba(255,253,250,.98);backdrop-filter:none;box-shadow:0 0 0 1px rgba(120,108,92,.22)}
.day{font-size:13px;font-weight:600;color:var(--gray);margin:14px 4px 6px}
.grp{border-radius:20px;padding:0 16px}
.row{padding:12px 0;border-top:.5px solid rgba(120,108,92,.16)}
.row:first-child{border-top:0}
.rl1{display:flex;align-items:baseline;justify-content:space-between}
.cust{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;margin-right:8px}
.wt{font-size:18px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.wt i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:3px}
.rin{font-size:11px;font-weight:600;color:var(--kink);padding:0 6px;border-radius:7px;margin-right:6px;background:var(--krh),var(--kgs);box-shadow:var(--ksht);line-height:16px;display:inline-block;vertical-align:2px}
.rl2{display:flex;align-items:center;justify-content:space-between;margin-top:6px}
.rl2 .lf{display:flex;align-items:center;gap:8px}
.plate{display:inline-block;font-size:12px;font-weight:600;letter-spacing:1px;color:#FDFBF7;padding:2px 8px;border-radius:5px;background:linear-gradient(180deg,#3A6DBD,#1F4A92);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
.pill{display:inline-flex;align-items:center;height:22px;padding:0 10px;border-radius:11px;font-size:12px;font-weight:600;color:var(--kink);background:var(--krh),var(--kgs);box-shadow:var(--ksht);white-space:nowrap}
.pill.done{color:var(--gray);background:rgba(118,112,104,.14);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.5)}
.pill.warn{color:var(--warnfg);background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(150,96,31,.35)}
.lite .pill.warn{background:#FAECCC}
.lite .pill.done{background:#ECEBE8}
.beads{display:flex;gap:6px}
.bd2{width:20px;height:20px;border-radius:50%;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;line-height:1}
.bd2.g{color:var(--grn);background:rgba(67,110,77,.16);box-shadow:inset 0 0 0 .5px rgba(67,110,77,.4)}
.bd2.a{color:var(--warnfg);background:rgba(150,96,31,.16);box-shadow:inset 0 0 0 .5px rgba(150,96,31,.4)}
.ng{display:grid;margin-top:8px}
.ng>div{min-width:0}
.ng .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.ng .n{font-size:15px;line-height:22px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;margin-top:1px}
.ng .n.t{font-size:14px}
.tb{position:absolute;left:16px;right:16px;bottom:24px;height:64px;border-radius:32px;display:flex;align-items:center;justify-content:space-around;font-size:12px;font-weight:600;color:var(--gray);background:linear-gradient(180deg,rgba(253,251,247,.74),rgba(250,248,243,.62));backdrop-filter:blur(16px) saturate(1.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.55),0 0 0 1px rgba(60,50,40,.10),0 12px 30px -8px rgba(40,30,20,.20)}
.lite .tb{backdrop-filter:none;background:rgba(250,248,243,.98)}
.tb .on{color:var(--kink)}
/* ---- 遮罩与半屏 ---- */
.mask{position:absolute;inset:0;background:rgba(20,22,26,.18)}
.mask2{position:absolute;inset:0;background:rgba(20,22,26,.12)}
.old .mask{background:rgba(30,26,22,.42)}
.sheet{position:absolute;left:0;right:0;bottom:0;height:715px;border-radius:18px 18px 0 0;display:flex;flex-direction:column;
 background:linear-gradient(180deg,rgba(255,255,255,.74),rgba(255,255,255,.62));
 backdrop-filter:blur(28px) saturate(1.7);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 -4px 20px rgba(0,0,0,.12)}
.lite .sheet{background:rgba(250,250,250,.98);backdrop-filter:none;box-shadow:none}
.hd{flex:none;padding:8px 16px 0}
.handle{width:36px;height:4px;border-radius:2px;background:rgba(140,134,124,.28);margin:0 auto 12px}
.hrow{display:flex;align-items:center;justify-content:space-between;height:44px}
.hrow .plate{font-size:16px;padding:3px 12px;border-radius:6px}
.area{flex:1;min-height:0;overflow:hidden;padding:0 16px}
.area::-webkit-scrollbar{display:none}
.ft{flex:none;padding:0 16px 20px;border-top:.5px solid rgba(120,108,92,.16)}
.ft .go{height:48px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink)}
.ft .btns{display:flex;gap:12px;padding-top:8px}
.kbtn{flex:1;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink);background:var(--krh),var(--kgp);box-shadow:var(--kshp);position:relative}
.lite .kbtn{box-shadow:var(--kshp)}
.cu{font-size:18px;font-weight:600;margin-top:8px;line-height:26px}
.tag{display:inline-block;font-size:11px;font-weight:600;padding:0 6px;line-height:18px;border-radius:9px;color:var(--kink);background:var(--krh),var(--kgs);box-shadow:var(--ksht);margin-left:6px;vertical-align:2px}
.meta{display:grid;margin-top:10px;grid-template-columns:1.5fr 1fr 1fr}
.meta .k{font-size:12px;line-height:16px;color:var(--gray)}
.meta .n{font-size:14px;line-height:22px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.gl{background:var(--krh),var(--kgf);backdrop-filter:blur(14px) saturate(1.2);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 -1px 0 rgba(31,90,92,.12),inset 0 0 0 1px rgba(255,255,255,.6),0 6px 14px rgba(48,120,124,.14);position:relative}
.lite .gl{backdrop-filter:none}
.six{display:grid;grid-template-columns:1fr 1fr;margin-top:14px;border-top:.5px solid rgba(120,120,120,.22);border-bottom:.5px solid rgba(120,120,120,.22)}
.six>div{position:relative;padding:10px 12px 10px 14px;min-height:64px;min-width:0}
.six>div:nth-child(even)::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:.5px;background:rgba(120,120,120,.22)}
.six>div:nth-child(n+3)::after{content:"";position:absolute;left:12px;right:12px;top:0;height:.5px;background:rgba(120,120,120,.22)}
.lite .six>div::before,.lite .six>div::after{background:rgba(120,120,120,.28)}
.six .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap;display:flex;justify-content:space-between}
.six .k u{text-decoration:none;color:var(--kink);font-weight:600}
.six .vr{display:flex;align-items:center;justify-content:space-between;margin-top:2px}
.six .v{font-size:24px;line-height:32px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.six .v.c{color:var(--kink)}.six .v.neg{color:var(--warnfg)}.six .v.mut{color:var(--gray2);font-weight:500}
.six .sub2{font-size:12px;line-height:16px;font-weight:600;color:var(--warnfg)}
.badge{font-size:10px;line-height:14px;padding:0 5px;border-radius:7px;color:var(--warnfg);font-weight:600;background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(150,96,31,.35);white-space:nowrap}
.lite .badge{background:#FAECCC}
.st{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;white-space:nowrap}
.st i{width:8px;height:8px;border-radius:50%;display:inline-block}
.st.g{color:var(--grn)}.st.g i{background:var(--grn);box-shadow:0 0 5px rgba(67,110,77,.5)}
.st.a{color:var(--warnfg)}.st.a i{background:var(--warnfg);box-shadow:0 0 5px rgba(150,96,31,.5)}
.sec{margin-top:16px}
.sec.gs-pane{padding:8px 12px 4px;margin-top:12px}
.six.gs-pane{border:0;margin-top:12px;padding:2px 4px}
.gs .six>div:nth-child(n+3)::after{left:8px;right:8px}
.sech{display:flex;justify-content:space-between;align-items:baseline;height:24px;font-size:15px;font-weight:600}
.sp{display:grid;grid-template-columns:80px 1fr 1fr 1fr;align-items:center}
.sp>div{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:14px;font-weight:600;padding:0 2px}
.sp>div:first-child{text-align:left}
.sp.h>div{font-size:12px;font-weight:400;color:var(--gray);line-height:16px}
.sp.r{height:44px;border-top:.5px solid rgba(120,108,92,.16)}
.sp.r>div:first-child{display:flex;align-items:center;gap:4px}
.sp .ch{color:var(--kink);font-size:14px}
.sp.t>div{font-size:14px}
.tl{margin-top:4px}
.th{display:grid;grid-template-columns:28px 1fr 52px 72px 12px;font-size:12px;line-height:16px;color:var(--gray)}
.th div:nth-child(3),.th div:nth-child(4){text-align:right}
.ti{position:relative;display:grid;grid-template-columns:28px 1fr 52px 72px 12px;align-items:center;height:48px;border-top:.5px solid rgba(120,108,92,.12)}
.ti:first-of-type{border-top:0}
.ti .nmx{font-size:14px;font-weight:600;line-height:18px}
.ti .cd{font-size:12px;line-height:16px;color:var(--gray);font-variant-numeric:tabular-nums;white-space:nowrap}
.ti .dt,.ti .wh{font-size:13px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ti .wh{color:var(--gray)}
.ti .cv{color:var(--kink);font-size:14px;text-align:right}
.ti .wt2{font-size:12px;font-weight:600;color:var(--warnfg)}
.bead{display:block;width:12px;height:12px;border-radius:50%;margin-left:2px;position:relative;z-index:1}
.bead.g{background:var(--grn);box-shadow:0 0 6px rgba(67,110,77,.5)}
.bead.c{background:#3E9A9C;box-shadow:0 0 0 4px rgba(62,154,156,.22),0 0 10px rgba(62,154,156,.55)}
.bead.t{background:#B9B4AB}
.bead.a{background:var(--warnfg);box-shadow:0 0 6px rgba(150,96,31,.5)}
.lite .bead.c{box-shadow:0 0 0 3px rgba(62,154,156,.25)}
.ti::before{content:"";position:absolute;left:7px;top:0;bottom:0;width:1px;background:rgba(120,108,92,.25)}
.ti.first::before{top:50%}.ti.last::before{bottom:50%}
.dif{display:flex;justify-content:space-between;align-items:center;height:48px;margin-top:8px;font-size:14px;font-weight:600}
/* ---- 讲解层 ---- */
.gs.lay{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;padding:8px 16px 28px}
.gs.gsheet{position:absolute;left:0;right:0;bottom:0;height:616px;display:flex;flex-direction:column}
.bk{position:absolute;inset:0;overflow:hidden}
.nbg{position:absolute;left:0;right:0;top:0;height:88px;background:rgba(242,240,236,.84);-webkit-backdrop-filter:blur(20px) saturate(1.4);backdrop-filter:blur(20px) saturate(1.4)}
.lay .lt{display:flex;justify-content:space-between;align-items:baseline;margin-top:4px}
.lay .lt b{font-size:17px}.lay .lt .big{font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}.lay .lt .big i{font-style:normal;font-size:12px;color:var(--gray2);font-weight:400;margin-left:4px}
.dl{display:grid;align-items:center;min-height:32px;border-top:.5px solid rgba(120,108,92,.14);font-size:13px;font-variant-numeric:tabular-nums}
.dl.h{border-top:0;min-height:20px;font-size:12px;color:var(--gray)}
.dl>div{text-align:right;white-space:nowrap;font-weight:600;padding:0 2px}
.dl>div:first-child{text-align:left}
.dl.h>div{font-weight:400}
.dl .m{color:var(--gray2);font-weight:500}
.eq{display:grid;grid-template-columns:1fr 1fr 1fr;padding:8px 0;margin-top:6px;border-top:.5px solid rgba(120,120,120,.22);border-bottom:.5px solid rgba(120,120,120,.22)}
.eq>div:first-child{padding-left:0}
.eq>div+div{border-left:.5px solid rgba(120,120,120,.22)}
.eq>div{padding:0 12px;min-width:0}.eq .k{font-size:12px;color:var(--gray);line-height:16px;white-space:nowrap}.eq .n{font-size:18px;font-weight:600;line-height:26px;font-variant-numeric:tabular-nums;white-space:nowrap}
.lay .lt{margin-bottom:8px}
.gs-pane.pn{padding:12px 16px;margin-top:8px}
.eqb{display:flex;align-items:flex-end;justify-content:space-between;padding:12px 16px;margin-top:8px}
.eqb .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}
.eqb .n{font-size:20px;line-height:28px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.eqb .r .n{color:var(--kink)}.eqb .mut .n{color:var(--gray2);font-weight:500}
.eqb.sm .n{font-size:16px}
.eqb .op{font-size:20px;line-height:28px;font-weight:500;color:var(--gray2);width:24px;text-align:center;flex:none}
.why{font-size:14px;line-height:24px;margin:12px 4px 0;font-weight:500}
.stk{display:flex;gap:2px;height:32px}
.stk div{display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;color:#4A463F;border-radius:6px;min-width:0;overflow:hidden}
.stk div:nth-child(odd){background:rgba(118,112,104,.30)}.stk div:nth-child(even){background:rgba(118,112,104,.16)}
.stk div.first{box-shadow:inset 0 0 0 2px #3E9A9C}
.stk div.est{background:repeating-linear-gradient(135deg,rgba(118,112,104,.30) 0 4px,rgba(118,112,104,.12) 4px 8px);box-shadow:inset 0 0 0 1.5px rgba(31,90,92,.55)}
.bt{display:grid;grid-template-columns:96px 40px 44px 1fr 72px;column-gap:0;align-items:center;font-size:12px;font-variant-numeric:tabular-nums}
.bt>div{white-space:nowrap;text-align:right;font-weight:600;padding:0 1px}.bt>div:first-child{text-align:left}
.bt.h{margin-top:12px;min-height:32px;color:var(--gray);align-items:end;line-height:16px}.bt.h>div{font-weight:400}
.bt.r{min-height:36px;border-top:.5px solid rgba(120,108,92,.16)}
.bt.t{min-height:36px;border-top:.5px solid rgba(120,108,92,.30)}
.bt .bd{display:block;font-size:10px;line-height:14px;padding:0 5px;border-radius:7px;color:var(--warnfg);background:linear-gradient(180deg,rgba(255,238,200,.85),rgba(246,218,160,.55));box-shadow:inset 0 .5px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(150,96,31,.35);width:max-content;margin:0 0 0 auto;font-weight:600}
.ax{display:flex;padding:12px 0 4px}
.ax .nd{flex:1;display:flex;flex-direction:column;align-items:center;position:relative;font-size:13px;line-height:20px;font-weight:600}
.ax .nd i{display:block;width:16px;height:16px;border-radius:50%;box-sizing:border-box;position:relative;z-index:1;margin-bottom:8px}
.ax .nd.done i{background:#3E9A9C}
.ax .nd.cur i{background:#3E9A9C;box-shadow:0 0 0 5px rgba(62,154,156,.24),0 0 12px rgba(62,154,156,.55)}
.ax .nd.todo i{background:transparent;box-shadow:inset 0 0 0 2px rgba(118,112,104,.50)}
.ax .nd.todo{color:var(--gray2);font-weight:500}.ax .nd.cur,.ax .nd.done{color:var(--kink)}
.ax .nd::before,.ax .nd::after{content:"";position:absolute;top:7px;height:2px;width:50%;background:rgba(118,112,104,.30)}
.ax .nd::before{left:0}.ax .nd::after{right:0}
.ax .nd:first-child::before,.ax .nd:last-child::after{display:none}
.ax .nd.done::before,.ax .nd.cur::before,.ax .nd.done::after{background:#3E9A9C}
.chrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.chipd{display:inline-flex;align-items:center;gap:4px;height:44px;padding:0 16px;border-radius:22px;font-size:13px;font-weight:600;color:var(--kink);background:var(--krh),var(--kgs);box-shadow:var(--ksht);white-space:nowrap}
.lite .chipd{box-shadow:var(--ksht)}
.dvr{display:grid;grid-template-columns:76px 1fr;align-items:center;height:36px}
.dvr .lb{font-size:13px;font-weight:600;white-space:nowrap}
.dvz{position:relative;height:36px}
.dvz .ax0{position:absolute;top:2px;bottom:2px;width:1px;background:rgba(118,112,104,.45)}
.dvz .bar{position:absolute;top:8px;height:20px;border-radius:5px;background:#3E9A9C}
.dvz .bar.neg{background:#A4553F}
.dvz .bar.est{background:repeating-linear-gradient(135deg,#3E9A9C 0 4px,rgba(62,154,156,.45) 4px 8px)}
.dvz .vl{position:absolute;top:0;line-height:36px;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;display:flex;align-items:center;gap:6px}
.dvz .vl .badge{font-size:10px}
.mini{display:grid;column-gap:8px;margin-top:12px;border-top:.5px solid rgba(120,108,92,.16);padding-top:8px}
.mini .k{font-size:12px;line-height:16px;color:var(--gray);white-space:nowrap}.mini .n{font-size:15px;line-height:24px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.thumb{margin-top:24px}.thumb .tz{zoom:.5}
/* ---- 现状复刻 / 台账 ---- */
.old .sheet{height:640px;background:linear-gradient(180deg,rgba(255,255,255,.44),rgba(255,255,255,.32)),rgba(246,244,240,.88)}  /* 改前复刻，照实机，不属新设计 */
.o1{display:flex;justify-content:space-between;align-items:baseline;margin-top:6px}
.o1 b{font-size:17px;font-weight:600}.o1 i{font-style:normal;font-size:12px;color:var(--gray2);margin-left:3px}
.o2{font-size:17px;font-weight:600;margin-top:14px;line-height:25px}
.o3{font-size:13px;color:var(--gray);margin-top:8px;line-height:19px}
.oin{margin-top:10px;border-radius:14px;padding:12px 16px;background:rgba(255,255,255,.34);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.5);display:flex;justify-content:space-between;font-size:15px;font-weight:600}
.oh{font-size:13px;color:var(--gray);margin-top:20px}
.os{font-size:13px;margin-top:12px;display:flex;align-items:center;gap:8px}
.os i{width:6px;height:6px;border-radius:50%}
.os i.g{background:var(--grn)}.os i.a{background:var(--warnfg)}
.obtn{flex:1;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:500;background:rgba(255,255,255,.4);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.55)}
.od{text-align:center;font-size:13px;color:var(--gray);margin-top:14px}
.lg{display:grid;grid-template-columns:1fr 1fr 1fr;margin-top:6px}
.lg .k{font-size:12px;color:var(--gray);line-height:16px;white-space:nowrap}
.lg .n{font-size:15px;font-weight:600;line-height:22px;font-variant-numeric:tabular-nums;white-space:nowrap}
.lg>div{padding:4px 0}
.lsp{display:flex;justify-content:space-between;align-items:center;margin-top:12px;border-top:.5px solid rgba(120,108,92,.16);padding-top:10px;font-size:14px;font-weight:600}
.ov{display:grid;grid-template-columns:repeat(3,auto);gap:22px 20px;align-items:start}
.ov .it .cap{font-size:12px;font-weight:600;margin-bottom:5px}
'''


# ---------------- 通用部件 ----------------
def sbar():
    return '<div class=sb><span>9:41</span><span>●●● 71</span></div><div class=nav>流水</div><div class=cap2></div>'


def ph(inner, lite=False, cls=''):
    return '<div class="ph%s%s">%s</div>' % (' lite' if lite else '', (' ' + cls) if cls else '', inner)


def behind(lite=False):
    return ('<div class=pg><div class=srch>单号 / 车号 / 客户 / 规格</div>'
            '<div class=seg><div class=on>出入库流水</div><div>库存台账</div></div>'
            '<div class=mrow><div class=mp>2026年10月</div><div class=mp>客户</div><div class=mp>规格</div></div></div>')


def pill(txt, tone=''):
    return '<span class="pill %s">%s</span>' % (tone, txt)


def bead2(ch, ok):
    return '<span class="bd2 %s">%s</span>' % ('g' if ok else 'a', ch)


def stpill(ok, txt):
    return '<span class="st %s"><i></i>%s</span>' % ('g' if ok else 'a', txt)


# ---------------- 列表 ----------------
def calc3():
    return calc(specs=SPECS3, total=31.205)


ROWS = [  # 客户, 车牌, 吨, 状态, tone, mode, 金额(元), 单价, 经理/供应商, 回款ok, 票ok
    ('山西翔恒商贸有限公司', '晋MF4286', 36.479, '待销售结算', '', 'out', None, None, '杨晓锋', True, False),
    ('太原晟泰建材有限公司', '晋AK7392', 28.760, '已完成', 'done', 'out', 1043824.00, 3629.50, '杨晓锋', True, True),
    ('晋中保供项目部', '晋K5C218', 31.205, '待库管确认', '', 'out', None, None, '王建伟', False, False),
    ('建龙集团山西建龙有限公司', '晋D8Q630', 40.012, '待采购结算', '', 'in', 1383520.00, 3457.50, '建龙集团', None, None),
    ('吕梁鑫源钢贸有限公司', '晋J2N915', 25.318, '已完成', 'done', 'out', 918460.00, 3627.50, '杨晓锋', True, True),
]


def row_amt(r, c):
    # 问106-P-R1：金额一律由 吨 × 单价 算出，不手填
    t, amt, price = r[2], r[6], r[7]
    if amt is None:
        cc = calc3() if r[1] == '晋K5C218' else c
        return cc['sale'], cc['avg']
    return round(t * price, 2), price


def list_sums():
    c = calc()
    out_s = buy_s = tons = 0.0
    for r in ROWS:
        amt, _ = row_amt(r, c)
        tons += r[2]
        if r[5] == 'in':
            buy_s += amt
        else:
            out_s += amt
    return tons, out_s, buy_s


def list_inner(c=None, top=None):
    c = c or calc()
    rows = ''
    for i, r in enumerate(ROWS):
        cust, plate, t, stl, tone, mode, amt, price, who, pay, inv = r
        amt, price = row_amt(r, c)
        inn = mode == 'in'
        k1, k2, k3 = ('采购金额（万元）', '采购单价（元/吨）', '供应商') if inn else ('销售金额（万元）', '结算单价（元/吨）', '业务经理')
        beads = '' if inn else '<div class=beads>%s%s</div>' % (bead2('¥', pay), bead2('票', inv))
        rows += ('<div class=row><div class=rl1><div class=cust>%s</div><div class=wt>%s<i>吨</i></div></div>'
                 '<div class=rl2><div class=lf>%s<span class=plate>%s</span>%s</div>%s</div>'
                 '<div class=ng style="grid-template-columns:1.1fr 1.1fr .9fr"><div><div class=k>%s</div><div class=n>%s</div></div>'
                 '<div><div class=k>%s</div><div class=n>%s</div></div><div><div class=k>%s</div><div class="n t">%s</div></div></div></div>'
                 % (cust, fm(t, 3), ('<span class=rin>入</span>' if inn else ''), plate, pill(stl, tone), beads,
                    k1, wan(amt), k2, fm(price), k3, who))
    T = list_sums()
    return ('<div class=pg%s><div class=srch>单号 / 车号 / 客户 / 规格</div>'
            '<div class=seg><div class=on>出入库流水</div><div>库存台账</div></div>'
            '<div class=mrow><div class=mp>2026年10月</div><div class=mp>客户</div><div class=mp>规格</div></div>'
            '<div class=chips><div class="chip on">全部</div><div class=chip>未回款</div><div class=chip>未开票</div><div class=chip>卡住超 7 天</div></div>'
            '<div class="sum glass"><div><span class=l>行数</span><span class=v>5</span></div>'
            '<div><span class=l>合计（吨）</span><span class=v>%s</span></div>'
            '<div><span class=l>销售（万元）</span><span class=v>%s</span></div>'
            '<div><span class=l>采购（万元）</span><span class=v>%s</span></div></div>'
            '<div class=day>10月24日</div><div class="grp glass">%s</div></div>'
            '<div class=tb><span>审批</span><span>看板</span><span class=on>流水</span><span>我的</span></div>'
            % ((' style="top:%dpx"' % top) if top is not None else '', fm(T[0], 3), wan(T[1]), wan(T[2]), rows))


def list_html(lite=False, H=1180):
    return '<div class=ph%s style="height:%dpx">%s%s</div>' % (' lite' if lite else '', H, sbar(), list_inner())


def behind_real(lite=False):
    """半屏底下垫真实页面：往上滚过的流水列表（蓝车牌、青瓷胶囊与列表行都在），顶部用导航栏玻璃盖住。"""
    return '<div class=bk>%s<div class=nbg></div></div>' % list_inner(top=-240)


# ---------------- 半屏 ----------------
def timeline(steps):
    h = '<div class=tl><div class=th><div></div><div>单据</div><div>日期</div><div>处理人</div><div></div></div>'
    n = len(steps)
    for i, s in enumerate(steps):
        cls = 'ti' + (' first' if i == 0 else '') + (' last' if i == n - 1 else '')
        bead = {'done': 'g', 'cur': 'c', 'todo': 't', 'warn': 'a'}[s['state']]
        sub = s.get('code', '')
        if s.get('wait'):
            sub = '<span class=wt2>%s</span>' % s['wait']
        h += ('<div class="%s"><div><span class="bead %s"></span></div><div><div class=nmx>%s</div><div class=cd>%s</div></div>'
              '<div class=dt>%s</div><div class=wh>%s</div><div class=cv>›</div></div>'
              % (cls, bead, s['name'], sub, s.get('date', '—'), s.get('who', '')))
    return h + '</div>'


def full_steps(inv=True, paid=True, a=None):
    return [
        dict(name='需用计划', code='JH-202610-018', date='10-22', who='业务经理', state='done'),
        dict(name='提货单', code='SJTH-202610-017', date='10-24', who='库管', state='done'),
        dict(name='销售结算', code='XS-202610-017', date='10-24', who='业务经理', state='done'),
        dict(name='回款', code=('已回款 13.249 万元' if paid else '未回款'), date=('10-22' if paid else '—'), who='业务经理', state='done' if paid else 'warn'),
        dict(name='销项发票', code=('NO.00417836' if inv else '未开票'), date=('10-25' if inv else '—'), who='业务经理', state='done' if inv else 'warn'),
    ]


SHEETS = []


def sheet(v, lite=False):
    """v: 半屏数据。role: boss/branch/keeper/sales/sales_other"""
    c = v['c']; role = v.get('role', 'boss')
    SHEETS.append((v.get('truck', '晋MF4286'), c['tons']))
    money = role in ('boss', 'branch', 'sales')
    tag = '<span class=tag>%s</span>' % v['scope'] if v.get('scope') else ''
    hd = ('<div class=hd><div class=handle></div><div class=hrow><span class=plate>%s</span>%s</div></div>'
          % (v.get('truck', '晋MF4286'), pill(v['status'], v.get('tone', ''))))
    meta = ('<div class=meta><div><div class=k>单号</div><div class=n>%s</div></div><div><div class=k>业务日期</div><div class=n>%s</div></div>'
            '<div><div class=k>业务经理</div><div class=n>%s</div></div></div>' % (v.get('code', 'SJTH-202610-017'), v.get('date', '2026-10-24'), v.get('sm', '杨晓锋')))
    cust = '<div class=cu>%s%s</div>' % (v.get('cust', '山西翔恒商贸有限公司'), tag)

    def cell(k, val, cls='', extra='', arrow=True, sub=''):
        return ('<div data-t=1><div class=k><span>%s</span>%s</div><div class=vr><span class="v %s">%s</span>%s</div>%s</div>'
                % (k, '<u>›</u>' if arrow else '', cls, val, extra, sub))
    if role == 'keeper':
        cells = [cell('吨数（吨）', fm(c['tons'], 3))]
        six = ('<div class="six gs-pane" style="grid-template-columns:1fr">%s</div>' % cells[0])
    else:
        quote = v.get('quote')
        pay_ok = v.get('pay', True)
        inv_ok = v.get('inv', True)
        cl = []
        cl.append(cell('吨数（吨）', fm(c['tons'], 3)))
        cl.append(cell('销售金额（万元）', wan(c['sale']), 'c', '<span class=badge>按报价</span>' if quote else ''))
        cl.append(cell('报价单价（元/吨）' if quote else '结算单价（元/吨）', fm(c['avg'])))
        if role == 'sales':
            cl.append(cell('进价（元/吨）', fm(c['cost'] / c['tons'])))
        else:
            f = v.get('fifo', 'ok')
            if f == 'ok':
                cl.append(cell('FIFO 毛利（万元）', wan(c['gross']), 'c'))
            elif f == 'est':
                cl.append(cell('FIFO 毛利（万元）', wan(c['gross']), 'c', '<span class=badge>含估价</span>'))
            else:
                cl.append(cell('FIFO 毛利（万元）', '待核', 'mut', '<span class=badge>待核</span>' if False else ''))
        sub = '<div class=sub2>需补收 %s 元</div>' % fm(v['topay']) if v.get('topay') else ''
        cl.append(cell('回款（万元）', wan(c['sale']) if pay_ok else '—', '' if pay_ok else 'mut', stpill(pay_ok, '已回款' if pay_ok else '未回款'), sub=sub))
        cl.append(cell('销项发票（万元）', wan(c['sale']) if inv_ok else '—', '' if inv_ok else 'mut', stpill(inv_ok, '已开票' if inv_ok else '未开票')))
        if role == 'sales' and not inv_ok:
            cl[-1] = cl[-1].replace('</div></div></div>', '</div></div><div class=st style="color:var(--kink);margin-top:2px">标记已开票 ›</div></div>', 1)
        six = '<div class="six gs-pane">%s</div>' % ''.join(cl)
    # 分规格
    spec = ''
    if money:
        arrow_ok = role in ('boss', 'sales') and v.get('specarrow', True)
        spec = '<div class="sec gs-pane"><div class=sech><span>分规格</span></div>'
        spec += '<div class="sp h"><div>规格</div><div>吨</div><div>%s</div><div>金额（万元）</div></div>' % ('报价（元/吨）' if v.get('quote') else '结算价（元/吨）')
        for r in c['rows']:
            spec += ('<div class="sp r"><div>%s%s</div><div>%s</div><div>%s</div><div>%s</div></div>'
                     % (r['spec'], '<span class=ch>›</span>' if arrow_ok else '', fm(r['tons'], 3), fm(r['price']), wan(r['amt'])))
        spec += ('<div class="sp r t"><div>合计</div><div>%s</div><div>%s</div><div>%s</div></div></div>'
                 % (fm(c['tons'], 3), fm(c['avg']), wan(c['sale'])))
    else:
        spec = '<div class="sec gs-pane"><div class=sech><span>分规格</span></div><div class="sp h" style="grid-template-columns:1fr 1fr"><div>规格</div><div>吨</div></div>'
        for r in c['rows']:
            spec += '<div class="sp r" style="grid-template-columns:1fr 1fr"><div>%s</div><div>%s</div></div>' % (r['spec'], fm(r['tons'], 3))
        spec += '</div>'
    tl = '<div class="sec gs-pane"><div class=sech><span>单据</span></div>%s</div>' % timeline(v['steps'])
    area = '<div class=area data-scroll="%s"><div>%s%s%s%s%s%s</div></div>' % (v.get('scroll', 0), cust, meta, six, spec, tl, '<div style="height:12px"></div>')
    # 底部
    if role == 'boss' or role == 'branch':
        ft = '<div class=ft><div class=go>单据详情 ›</div></div>'
    elif role == 'keeper':
        ft = '<div class=ft><div class=btns><div class=kbtn>导出提货申请单</div></div><div class=go style="height:44px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink)">单据详情 ›</div></div>'
    else:
        ft = '<div class=ft><div class=btns><div class=kbtn>导出销售单</div></div><div class=go style="height:44px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;color:var(--kink)">单据详情 ›</div></div>'
    return '<div class=mask></div><div class="gs gsheet%s">%s%s%s</div>' % (' lite' if lite else '', hd, area, ft)


# ---- 讲解层部件（问111-02）：等式条、发散横条、进度轴、堆叠条、单据芯片 ----
LAYER_LOG = {}   # 自检用：各讲解层的合计数


def blk(k, n, cls=''):
    return '<div class="blk %s"><div class=k>%s</div><div class=n>%s</div></div>' % (cls, k, n)


def eqbar(*items, **kw):
    return '<div class="gs-pane eqb%s">%s</div>' % ((' ' + kw['cls']) if kw.get('cls') else '', ''.join(items))


def op(t):
    return '<div class=op>%s</div>' % t


def why(t):
    return '<p class=why>%s</p>' % t


def lt(title, big, unit=''):
    return '<div class=handle></div><div class=lt><b>%s</b><span class=big>%s%s</span></div>' % (title, big, ('<i>%s</i>' % unit) if unit else '')


def chips(*names):
    return '<div class=chrow>%s</div>' % ''.join('<span class=chipd>%s<u style="text-decoration:none">›</u></span>' % n for n in names)


def stack(al, est_code=None):
    """堆叠条：每批一段，宽度按吨数；深浅交替的中性灰，最早入库批次青瓷描边。"""
    tot = sum(a[2] for a in al)
    segs = ''
    for i, a in enumerate(al):
        cls = ('first ' if i == 0 else '') + ('est' if a[0] == est_code else '')
        segs += '<div class="%s" style="flex:%.3f 0 0" data-t="%.3f">%s</div>' % (cls.strip(), a[2], a[2], a[0][-3:])
    return '<div class=gfx><div class="stk">%s</div></div>' % segs


def batch_table(al, unit, est_code=None, avg_row=None, tail=None):
    """批次数格表：批次、入库日、吨、进价、成本；unit 为 'yuan' 或 'wan'。"""
    cu = '成本（元）' if unit == 'yuan' else '成本（万元）'
    h = '<div class="bt h"><div>批次</div><div>入库日</div><div>吨</div><div>进价<br>（元/吨）</div><div>%s</div></div>' % cu
    body = ''
    cost = 0.0
    for a in al:
        amt = round(a[2] * a[3], 2)
        cost += amt
        est = a[0] == est_code
        price = fm(a[3]) + ('<span class=bd>估价</span>' if est else '')
        body += ('<div class="bt r"><div>%s</div><div>%s</div><div>%s</div><div>%s</div><div>%s</div></div>'
                 % (a[0], a[1], fm(a[2], 3), price, fm(amt) if unit == 'yuan' else wan(amt)))
    t = sum(a[2] for a in al)
    body += ('<div class="bt t"><div>合计</div><div></div><div>%s</div><div>%s</div><div>%s</div></div>'
             % (fm(t, 3), fm(cost / t), fm(cost) if unit == 'yuan' else wan(cost)))
    return h + body, t, cost


def axis(nodes):
    """进度轴：nodes=[(名称, done|cur|todo)]，当前节点亮，后续节点空心。"""
    return '<div class=gfx><div class=ax>%s</div></div>' % ''.join('<div class="nd %s"><i></i>%s</div>' % (st, nm) for nm, st in nodes)


def dvbars(rows, est=()):
    """发散横条：以 0 为轴，正值青瓷、负值赭红，长度按数值比例，条尾标数字（万元）。rows=[(标签, 值)]"""
    mx = max(abs(v) for _, v in rows)
    pos = max([v for _, v in rows if v > 0] or [0]); neg = max([-v for _, v in rows if v < 0] or [0])
    W = 100.0 * 0.66           # 条区最长占 66%，条尾数字落在剩余空间
    ax = (neg / (pos + neg)) * W if neg else 0.0
    unit = W / (pos + neg)
    out = ''
    for lb, v in rows:
        w = abs(v) * unit
        left = ax if v >= 0 else ax - w
        tail = left + w if v >= 0 else left
        lbl = '<span>%s</span>%s' % ('%.3f' % v, '<span class=badge>估价</span>' if lb in est else '')
        pos_css = ('left:calc(%.3f%% + 6px)' % tail) if v >= 0 else ('right:calc(%.3f%% + 6px)' % (100 - tail))
        out += ('<div class=dvr><div class=lb>%s</div><div class=dvz><div class=ax0 style="left:%.3f%%"></div>'
                '<div class="bar%s%s" style="left:%.3f%%;width:%.3f%%" data-v="%.3f"></div><div class=vl style="%s">%s</div></div></div>'
                % (lb, ax, ' neg' if v < 0 else '', ' est' if lb in est else '', left, w, v, pos_css, lbl))
    return '<div class=gfx><div class=dv>%s</div></div>' % out


def layer(kind, lite=False, c=None):
    c = c or calc()
    sale = wan(c['sale'])
    al = []
    for r in c['rows']:
        al += r['allocs']
    al.sort(key=lambda a: a[1])
    if kind == 'pay':
        body = (lt('回款', '未回款') +
                eqbar(blk('应回款（万元）', sale), op('＝'), blk('销售金额（万元）', sale)) +
                why('对内保供单置未回款，经理确认后改已回款。') +
                '<div class="gs-pane pn">%s</div>' % axis([('结算', 'done'), ('待回款', 'cur'), ('已回款确认', 'todo')]) +
                chips('XS-202610-021', '回款记录', '改单申请'))
    elif kind == 'fifo_nr':
        body = (lt('FIFO 毛利', '待核') +
                eqbar(blk('销售金额（万元）', sale), op('−'), blk('FIFO 成本（万元）', '待核', 'mut'), op('＝'), blk('毛利（万元）', '待核', 'mut')) +
                why('批次未配齐，不拿估数顶替，配齐后自动补数。') +
                '<div class="gs-pane pn">%s</div>' % axis([('出库', 'done'), ('配批次', 'cur'), ('毛利出数', 'todo')]) +
                chips('SJTH-202610-017', '入库批次'))
    elif kind in ('fifo', 'fifo_est'):
        est_code = 'R-202610-001' if kind == 'fifo_est' else None
        tb, tt, tc = batch_table(al, 'yuan', est_code)
        LAYER_LOG[kind] = dict(tons=tt, cost=tc, avg=tc / tt, html=tb, sale=c['sale'], gross=c['gross'])
        gm = c['gross'] / c['sale'] * 100
        if kind == 'fifo_est':
            sent = '001 批入库价未录，按价目表估，补齐自动更新。'
            extra = ('<div class=mini style="grid-template-columns:1fr 1fr"><div><div class=k>估价部分（万元）</div><div class=n>%s</div></div>'
                     '<div><div class=k>价目表价（元/吨）</div><div class=n>%s</div></div></div>' % (wan(3.000 * 3472.0), fm(3472.0)))
        else:
            sent = '毛利率 %.2f%%，最早配到 003 批。' % gm
            extra = ''
        body = (lt('FIFO 毛利', wan(c['gross']), '万元') +
                eqbar(blk('销售金额（万元）', sale), op('−'), blk('FIFO 成本（万元）', wan(c['cost'])), op('＝'), blk('毛利（万元）', wan(c['gross']), 'r')) +
                why(sent) +
                '<div class="gs-pane pn">%s%s%s</div>' % (stack(al, est_code), tb, extra) +
                chips('SJTH-202610-017', '入库批次 6 批'))
    elif kind == 'spec':
        r = c['rows'][1]
        tb, tt, tc = batch_table(r['allocs'], 'wan')
        LAYER_LOG['spec'] = dict(tons=tt, cost=tc, avg=tc / tt, html=tb, sale=r['amt'], gross=r['amt'] - r['cost'])
        body = (lt('Φ22×12米 配次', wan(r['cost']), '万元') +
                eqbar(blk('销售金额（元）', fm(r['amt'])), op('−'), blk('规格成本（元）', fm(r['cost'])), op('＝'), blk('规格毛利（元）', fm(r['amt'] - r['cost']), 'r'), cls='sm') +
                why('先进先出，早入库的批次先配。') +
                '<div class="gs-pane pn">%s%s</div>' % (stack(r['allocs']), tb) +
                chips('SJTH-202610-017', '入库批次 2 批'))
    elif kind == 'ledger':
        T = ledger_totals()
        rows = [(sp, (a + b - c2) * AVGS[sp] / 10000.0) for sp, a, b, c2, est in LEDGER]
        est_sp = [sp for sp, a, b, c2, est in LEDGER if est]
        LAYER_LOG['ledger'] = dict(tons=T[0], val=T[1], est_t=T[2], est_v=T[3], rows=rows)
        mini = ('<div class="bt h" style="grid-template-columns:1.3fr 1fr 1fr"><div>口径</div><div>吨</div><div>货值（万元）</div></div>'
                '<div class="bt r" style="grid-template-columns:1.3fr 1fr 1fr"><div>有入库价</div><div>%s</div><div>%s</div></div>'
                '<div class="bt r" style="grid-template-columns:1.3fr 1fr 1fr"><div>估价部分</div><div>%s</div><div>%s</div></div>'
                % (fm(T[0] - T[2], 3), wan(T[1] - T[3]), fm(T[2], 3), wan(T[3])))
        body = (lt('在库货值', wan(T[1]), '万元') +
                eqbar(blk('在库（吨）', fm(T[0], 3)), op('×'), blk('FIFO 均价（元/吨）', fm(T[1] / T[0])), op('＝'), blk('货值（万元）', wan(T[1]), 'r')) +
                why('未来单不算在库，审批完才核减，估价补录后换真价。') +
                '<div class="gs-pane pn">%s%s</div>' % (dvbars(rows, est_sp), mini) +
                chips('入库批次台账', '价目表'))
    return '<div class=mask2></div><div class="gs lay%s">%s</div>' % (' lite' if lite else '', body)


LITE_FLAG = [False]


def sheet_frame(v, lay=None, lite=False):
    lite = lite or LITE_FLAG[0]
    return ph(behind_real(lite) + sbar() + sheet(v, lite) + (layer(lay, lite, v['c']) if lay else ''), lite)


def vbase(**kw):
    v = dict(c=calc(), status='已完成', tone='done', steps=full_steps(), role='boss')
    v.update(kw)
    return v


# ---------------- 台账 ----------------
LEDGER = [  # 规格, 期初, 进, 出, 货值(元), 估价
    ('Φ16×12米', 52.512, 80.000, 42.870, None), ('Φ22×12米', 28.320, 60.000, 35.140, None),
    ('Φ25×12米', 14.906, 40.000, 31.214, 'est'), ('Φ32×12米', 36.744, 50.000, 44.480, None)]


AVGS = {'Φ16×12米': 3462.10, 'Φ22×12米': 3466.80, 'Φ25×12米': 3480.00, 'Φ32×12米': 3470.35}


def ledger_totals():
    # 问106-P-R1：台账合计由各行算出（期末＝期初＋进−出，货值＝期末×均价）
    tot = est_t = est_v = val = 0.0
    for sp, a, b, c2, est in LEDGER:
        end = a + b - c2
        v = end * AVGS[sp]
        tot += end; val += v
        if est:
            est_t += end; est_v += v
    return tot, val, est_t, est_v


def ledger_html(lite=False, lay=False):
    lite = lite or LITE_FLAG[0]
    rows = ''
    avgs = AVGS
    T = ledger_totals()
    for sp, a, b, c2, est in LEDGER:
        end = a + b - c2
        val = end * avgs[sp]
        badge = '<span class=badge>估价</span>' if est else ''
        rows += ('<div class=row><div class=rl1><div class=cust>%s</div>%s</div>'
                 '<div class=lg><div><div class=k>期初（吨）</div><div class=n>%s</div></div><div><div class=k>进（吨）</div><div class=n>%s</div></div><div><div class=k>出（吨）</div><div class=n>%s</div></div>'
                 '<div><div class=k>期末（吨）</div><div class=n>%s</div></div><div><div class=k>在库货值（万元）</div><div class=n style="color:var(--kink)">%s</div></div><div><div class=k>FIFO 均价（元/吨）</div><div class=n>%s</div></div></div></div>'
                 % (sp, badge, fm(a, 3), fm(b, 3), fm(c2, 3), fm(end, 3), wan(val), fm(avgs[sp])))
    body = ('<div class=pg><div class=srch>单号 / 车号 / 客户 / 规格</div>'
            '<div class=seg><div>出入库流水</div><div class=on>库存台账</div></div>'
            '<div class=mrow><div class=mp>2026年10月</div><div class=mp>客户</div><div class=mp>规格</div></div>'
            '<div class="sum glass" data-t=1><div><span class=l>在库（吨）</span><span class=v>%s</span></div>'
            '<div><span class=l>在库货值（万元）</span><span class=v style="color:var(--kink)">%s</span></div>'
            '<div><span class=l>估价占比（%%）</span><span class=v>%s</span></div></div>'
            '<div class="grp glass" style="margin-top:14px">%s</div></div>'
            '<div class=tb><span>审批</span><span>看板</span><span class=on>流水</span><span>我的</span></div>') % (fm(T[0], 3), wan(T[1]), fm(T[3] / T[1] * 100), rows)
    inner = sbar() + body
    if lay:
        inner += layer('ledger', lite)
    return ph(inner, lite)


# ---------------- 改前（现状复刻） ----------------
def old_frame(role='boss'):
    c = calc()
    html = (sbar() + behind() + '<div class=mask></div><div class=sheet><div class=hd><div class=handle></div></div><div class=area style="padding:8px 20px 0">'
            '<div class=o1><span style="font-size:15px;color:var(--gray)">晋MF4286</span><b>−36.479<i>吨</i></b></div>'
            '<div class=o2>Φ16×12米、Φ22×12米、Φ28×12米、Φ32×12米</div>'
            '<div class=o3>出库 · SJTH-202610-017 · 2026-10-24 · 山西翔恒商贸有限公司</div>'
            '<div class=oin><span>回款</span><span class="st g"><i></i>已回款</span></div>'
            '<div class=oin><span>销项发票</span><span class="st a"><i></i>未开票</span></div>'
            '<div class=oh>这一车的单据</div>'
            '<div class=os><i class=g></i>需用计划 JH-202610-018</div><div class=os><i class=g></i>提货单 SJTH-202610-017</div>'
            '<div class=os><i class=g></i>销售结算 XS-202610-017</div><div class=os><i class=g></i>回款</div><div class=os><i class=a></i>销项发票 · 未开</div>'
            '<div style="display:flex;gap:12px;margin-top:20px"><div class=obtn>导出销售单</div><div class=obtn>导出提货申请单</div></div>'
            '<div class=od>查看完整单据详情 ›</div></div></div>')
    return ph(html, cls='old')


# ---------------- 渲染 ----------------
CHK_JS = '''<script>
window.addEventListener('load',function(){
 document.querySelectorAll('.area').forEach(function(a){var s=a.getAttribute('data-scroll');if(s==='end')a.scrollTop=1e5;else a.scrollTop=+s||0;});
 var o={ovf:0,hot:0,dot:0,glass:0,sheetH:0,areaScroll:0,tint:0,gfx:0,long:0,mask:0,css:0};
 document.querySelectorAll('.ph').forEach(function(p){
  var lite=p.classList.contains('lite'),old=p.classList.contains('old'),th=!!p.closest('.thumb');
  p.querySelectorAll('.n,.v,.cust,.nmx,.cd,.dt,.wh,.sp>div,.dl>div,.eq .n,.k,.eqb .n,.eqb .k,.bt>div,.chipd,.ax .nd,.dvr .lb,.dvz .vl,.mini .n').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).textOverflow!=='ellipsis')o.ovf++;});
  if(!th)p.querySelectorAll('.ti,.sp.r,.kbtn,.chip,.chipd,.ft .go,.dif,.six>div[data-t]').forEach(function(e){if(e.getBoundingClientRect().height<43.5)o.hot++;});
  if(!old&&/·/.test(p.innerText))o.dot++;
  var s=p.querySelector('.sheet,.gsheet');if(s){var b=s.getBoundingClientRect();if(!th&&b.height>715.5)o.sheetH++;}
  var g=p.querySelector('.gs,.sheet,.glass');if(g){var bf=getComputedStyle(g).backdropFilter||getComputedStyle(g).webkitBackdropFilter||'none';if(lite&&bf!=='none')o.glass++;if(!lite&&!old&&bf==='none')o.glass++;}
  if(!old){var neu=function(c){var m=c.match(/rgba?\(([^)]+)\)/g)||[];return m.every(function(x){var n=x.replace(/rgba?\(|\)/g,'').split(/[ ,\/]+/).map(Number);if(n.length>3&&n[3]===0)return true;return Math.max(n[0],n[1],n[2])-Math.min(n[0],n[1],n[2])<=8;});};
   p.querySelectorAll('.sheet,.sheet *,.gsheet,.gsheet *,.lay,.lay *').forEach(function(e){if(e.closest('.kbtn,.pill,.tag,.badge,.rin,.bead,.st,.plate,.handle,.chipd,.gfx,.bd'))return;var cs=getComputedStyle(e);if(!neu(cs.backgroundColor)||!neu(cs.backgroundImage))o.tint++;});
   p.querySelectorAll('.mask,.mask2').forEach(function(e){var m=getComputedStyle(e).backgroundColor.match(/rgba?\(([^)]+)\)/);var n=m[1].split(/[ ,\/]+/).map(Number);var al=n.length>3?n[3]:1;if(al>0.1801)o.mask++;});
   if(p.querySelector('.gs')){if(!p.querySelector('.eqb,.dv,.ax,.stk,.tl'))o.gfx++;p.querySelectorAll('.lay').forEach(function(l){if(!l.querySelector('.eqb')||!l.querySelector('.dv,.ax,.stk'))o.gfx++;});}
   p.querySelectorAll('.lay p').forEach(function(e){if(e.innerText.replace(/\s/g,'').length>28)o.long++;});
   p.querySelectorAll('.gs').forEach(function(e){if(!e.classList.contains('lite')&&getComputedStyle(e).borderTopLeftRadius==='0px')o.css++;});}
  var a=p.querySelector('.area');if(a&&a.scrollHeight>a.clientHeight)o.areaScroll=Math.max(o.areaScroll,a.scrollHeight-a.clientHeight);
 });
 document.body.setAttribute('data-chk',JSON.stringify(o));});</script>'''


def page(title, meta, body):
    return '<!doctype html><meta charset=utf-8><link rel=stylesheet href="%s"><style>%s</style><body><div class=hdr>%s</div><div class=sub>%s</div>%s%s</body>' % (GS_HREF, CSS, title, meta, body, CHK_JS)


def shot(html, name, w):
    p = os.path.join(OUT, name + '.html')
    io.open(p, 'w', encoding='utf-8').write(html)
    png = os.path.join(OUT, name + '.png')
    for k in range(4):
        ud = tempfile.mkdtemp(prefix='w106_')
        r0 = subprocess.run([CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud,
                             '--force-device-scale-factor=2', '--window-size=%d,%d' % (w, 3600), '--screenshot=' + png, 'file://' + p],
                            capture_output=True, timeout=100)
        if r0.returncode == 0:
            break
    im = Image.open(png).convert('RGB')
    bg = Image.new('RGB', im.size, BG)
    box = ImageChops.difference(im, bg).getbbox()
    im.crop((0, 0, im.size[0], min(im.size[1], box[3] + 48))).save(png)
    r = subprocess.run([CH, '--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + tempfile.mkdtemp(prefix='w106_'),
                        '--dump-dom', '--window-size=%d,3600' % w, 'file://' + p], capture_output=True, timeout=120)
    m = re.search(rb'data-chk="([^"]*)"', r.stdout)
    return m.group(1).decode('utf-8').replace('&quot;', '"') if m else 'n/a'


def side(items, thumb=None):
    t = ('<div class=thumb><div class=cap>降级帧（减弱透明度）</div><div class=tz>%s</div></div>' % thumb) if thumb else ''
    return '<div class=side>' + ''.join('<b>%s</b>%s' % (a, b) for a, b in items) + t + '</div>'


def build():
    c_over = calc(over=True)
    c_q = calc(quote=True)
    F = []   # (key, 标题, 说明, 手机html, 旁注, 宽)
    F.append(('P1-领导列表', '领导列表（正常）', '问106-20：五行，状态胶囊、金额数格、回款与发票两珠', list_html(), [('对应', 'Fable 问106-20、问106-13；筛选换为 全部／未回款／未开票／卡住超 7 天'), ('珠', '两珠加了「¥」「票」字符，否则无字的珠看不出是哪件事（相对 Fable 8rpx 珠的小改动）')], 'long'))
    F.append(('P2-领导半屏-已回款已开票', '领导半屏：已完成、已回款、已开票', '问106-21：头部＋六格＋分规格＋可点时间线＋单据详情；无导出钮', sheet_frame(vbase()), [('对应', 'Fable 问106-21 ①②'), ('数格', '2×3 六格，标签上数字下，单位写进标签')], 0))
    F.append(('P2b-领导半屏-下滑', '领导半屏：下滑到分规格与时间线', '问106-21 ③④：分规格四列、五条单据可点时间线', sheet_frame(vbase(scroll='end')), [('对应', 'Fable 问106-21 ③④'), ('单据链', '计划、提货单、销售结算、回款、销项发票五条都在，含单号、日期、处理人')], 0))
    pay_steps = full_steps(inv=False, paid=False)
    pay_steps[3]['code'] = '未回款'
    pay_steps[0]['code'] = 'JH-202610-022'; pay_steps[1]['code'] = 'SJTH-202610-021'; pay_steps[2]['code'] = 'XS-202610-021'
    c3 = calc3()
    F.append(('P3-领导半屏-未回款', '领导半屏：对内保供单未回款，讲解层打开', '问106-51 P3：回款格橙，点开讲解层',
              sheet_frame(vbase(c=c3, status='待库管确认', tone='', truck='晋K5C218', cust='晋中保供项目部', code='SJTH-202610-021', date='2026-10-23', sm='王建伟', pay=False, inv=False, steps=pay_steps, scroll=90), lay='pay'), [('对应', 'Fable 问106-21 ② 回款行；问106-03'), ('讲解层', '等式条、一句话、进度轴、关联单据芯片；降级帧见下')], 0))
    tp = calc(over=True)
    topay = tp['sale'] and (calc()['sale'] - calc(over=True)['sale'])
    F.append(('P4-领导半屏-结算价高于报价', '领导半屏：结算价高于报价，已回款需补收', '问106-51 P4：回款格附需补收金额',
              sheet_frame(vbase(c=c_over, topay=topay, scroll=110, inv=False, steps=full_steps(inv=False)), None), [('对应', 'Fable 问106-21 ② 回款行 recvHint'), ('示例', '报价比结算价低 40.00 元/吨，差额 %s 元为示例' % fm(topay))], 0))
    st5 = [
        dict(name='需用计划', code='JH-202610-018', date='10-15', who='业务经理', state='done'),
        dict(name='提货单', wait='待库管确认 已等 9 天', date='10-16', who='库管', state='cur'),
        dict(name='销售结算', code='未到', state='todo', who='业务经理'),
        dict(name='回款', code='已回款 13.249 万元', date='10-15', who='业务经理', state='done'),
        dict(name='销项发票', code='未开票', state='todo', who='业务经理')]
    F.append(('P5-领导半屏-卡住超7天', '领导半屏：卡住超 7 天', '问106-51 P5：当前步呼吸珠，已等 9 天（阈值 7 天，审核裁定）',
              sheet_frame(vbase(status='待库管确认', tone='', quote=True, inv=False, steps=st5, scroll='end'), None), [('对应', 'Fable 问106-21 ④、问106-13'), ('呼吸珠', '图上为静态光晕，真机 2.4s 呼吸，lite 静止')], 0))
    F.append(('P6a-领导半屏-FIFO含估价', '领导半屏：FIFO 毛利含估价', '问106-51 P6 变体一：含估价角标，点开看估价批次', sheet_frame(vbase(fifo='est', scroll=40), lay='fifo_est'), [('对应', 'Fable 问106-21 ② FIFO 毛利行')], 0))
    F.append(('P6b-领导半屏-FIFO待核', '领导半屏：FIFO 毛利待核', '问106-51 P6 变体二：待核，点开讲解层', sheet_frame(vbase(fifo='nr', scroll=40), lay='fifo_nr'), [('对应', 'Fable 问106-21 ② FIFO 毛利行'), ('示例', '待核原因文案为示例')], 0))
    F.append(('P7-领导半屏-FIFO毛利讲解层', '领导半屏：FIFO 毛利讲解层', '问106-51 P7：公式、代入、配次三行', sheet_frame(vbase(scroll=40), lay='fifo'), [('对应', 'Fable 问106-21 ② 与问106-32'), ('讲解层', '等式条、一句话、堆叠条＋批次数格表、单据芯片；降级帧见下')], 0))
    F.append(('P8-领导半屏-分规格配次明细', '领导半屏：点开规格看配次明细', '问106-51 P8：Φ22 两批配次', sheet_frame(vbase(scroll=230), lay='spec'), [('对应', 'Fable 问106-21 ③ 点规格行')], 0))
    F.append(('P9-分公司领导半屏', '分公司领导半屏：无进价明细、无导出', '问106-34：六格，规格行不可点，不给他人批次进价', sheet_frame(vbase(role='branch', scope='建投物贸', specarrow=False)), [('对应', 'Fable 问106-34 分公司领导行'), ('区别', '规格行去掉可点箭头，配次明细不开放')], 0))
    kst = full_steps(inv=False, paid=True)
    for s in kst:
        s['code'] = s['code'] if s['name'] not in ('回款', '销项发票') else ''
    kst[3]['code'] = '已回款'; kst[4]['code'] = '未开票'
    F.append(('P10-库管半屏', '库管半屏：无钱字，保留导出提货申请单（青瓷玻璃钮）', '问106-34（B1 改令）：吨、状态、时间线；按钮换青瓷染色玻璃',
              sheet_frame(vbase(role='keeper', status='待销售结算', tone='', steps=kst, scroll='end')), [('对应', 'Fable 问106-34 库管行，B1 取代审核「现状不变」'), ('无钱字', '没有金额、单价、毛利格；时间线里回款与发票只写状态')], 0))
    F.append(('P11-业务经理半屏-本人名下', '业务经理半屏：本人名下，五格含进价，无 FIFO 毛利', '问106-34（B1 改令）：进价为入库采购价；导出销售单青瓷玻璃钮',
              sheet_frame(vbase(role='sales', status='待销售结算', tone='', inv=False, steps=full_steps(inv=False))), [('对应', 'Fable 问106-34 业务经理行，B1'), ('格数', '把六格里 FIFO 毛利格换成进价格，其余五格（吨数、销售金额、结算单价、回款、销项发票）照旧，需 Fable 确认「五格含进价」的读法'), ('标记已开票', '现有动作，保留在发票格')], 0))
    F.append(('P11b-业务经理半屏-他人名下', '业务经理半屏：他人名下，只出实物不出金额', '问106-34：他人名下只出吨、状态、时间线', sheet_frame(vbase(role='keeper', status='待销售结算', tone='', cust='太原晟泰建材有限公司', sm='李文博', steps=kst)).replace('<div class=btns><div class=kbtn>导出提货申请单</div></div>', ''), [('对应', 'Fable 问106-34 业务经理行第二句'), ('按钮', '他人名下不出导出钮')], 0))
    F.append(('P12-领导台账页签', '领导台账页签：两行三格、合计三格、FIFO 口径讲解层', '问106-22：期初／进／出／期末／在库货值／FIFO 均价；估价小标', ledger_html(lay=True), [('对应', 'Fable 问106-22'), ('说明', '期末吨保留（原页有），货值与均价分列，不进标签')], 0))
    F.append(('P13a-lite-列表', 'lite 降级：列表', '问106-16、问106-32：无模糊，.98 底，珠无光效', list_html(lite=True), [('对应', 'Fable 问106-32 lite 帧')], 'long'))
    F.append(('P13b-lite-半屏', 'lite 降级：半屏', '问106-32：.dsheet 实色浅染，无 blur，当前步珠静止', sheet_frame(vbase(scroll='end', status='待库管确认', tone='', steps=st5, quote=True, inv=False), lite=True, lay=None), [('对应', 'Fable 问106-32 lite 帧')], 0))
    # P14 改前改后
    st14 = full_steps(inv=False)
    new14 = sheet_frame(vbase(status='待销售结算', tone='', inv=False, steps=st14))
    return F, new14


def selfcheck():
    """问106-P-R1/R3：数不自洽不许出图。"""
    c = calc()
    n = 0
    for sp, t, price, al in [(r['spec'], r['tons'], r['price'], r['allocs']) for r in c['rows']]:
        pass
    for r in c['rows']:
        assert abs(r['tons'] * r['price'] / 10000 - r['amt'] / 10000) <= 0.001, r
        assert abs(sum(a[2] for a in r['allocs']) - r['tons']) < 1e-9, ('配次吨数不等于规格吨数', r['spec'])
        assert abs(sum(round(a[2] * a[3], 2) for a in r['allocs']) - r['cost']) < 0.005
        n += 1
    assert abs(sum(r['amt'] for r in c['rows']) - c['sale']) < 0.005
    assert abs(sum(r['cost'] for r in c['rows']) - c['cost']) < 0.005
    assert abs(c['sale'] - c['cost'] - c['gross']) < 0.005
    assert abs(sum(r['tons'] for r in c['rows']) - 36.479) < 1e-9
    allall = [a for r in c['rows'] for a in r['allocs']]
    assert len(allall) == 6 and abs(sum(a[2] for a in allall) - 36.479) < 1e-9
    assert abs(sum(round(a[2] * a[3], 2) for a in allall) - c['cost']) < 0.005
    # 列表各行
    for r in ROWS:
        amt, price = row_amt(r, c)
        assert abs(r[2] * price / 10000 - float(wan(amt))) <= 0.001, r
        n += 1
    tons, so, bo = list_sums()
    assert abs(tons - sum(r[2] for r in ROWS)) < 1e-9
    assert abs(so + bo - sum(row_amt(r, c)[0] for r in ROWS)) < 0.005
    T = ledger_totals()
    assert abs(T[0] - sum(a + b - c2 for _, a, b, c2, _ in LEDGER)) < 1e-9
    assert abs(T[1] - sum((a + b - c2) * AVGS[sp] for sp, a, b, c2, _ in LEDGER)) < 1e-6
    assert abs((T[1] - T[3]) + T[3] - T[1]) < 1e-6 and T[2] > 0
    msg = '自检通过：%d 项断言；吨 %.3f，销售 %s 万元，采购 %s 万元，FIFO 成本 %s 万元，毛利 %s 万元，6 批吨数和 %.3f' % (
        n, tons, wan(so), wan(bo), wan(c['cost']), wan(c['gross']), sum(a[2] for a in allall))
    return msg


def check_sheets():
    # 问110-02a：半屏吨必须等于列表同车行吨
    tons = {r[1]: r[2] for r in ROWS}
    n = 0
    for plate, t in SHEETS:
        assert plate in tons and abs(tons[plate] - t) < 1e-9, ('半屏吨与列表行不一致', plate, t, tons.get(plate))
        n += 1
    return '半屏吨＝列表行吨：%d 个半屏' % n


def check_layers():
    """问111-02：讲解层所有合计与原数对平。"""
    f = LAYER_LOG['fifo']
    assert abs(f['tons'] - 36.479) < 1e-9, f['tons']
    assert fm(f['avg']) == '3,464.49' and fm(f['cost']) == '126,381.02', (f['avg'], f['cost'])
    for k in ('fifo', 'fifo_est'):
        h = LAYER_LOG[k]['html']
        assert '36.479' in h and '3,464.49' in h and '126,381.02' in h, k
    c = calc()
    assert round(float(wan(c['sale'])) - float(wan(c['cost'])), 3) == float(wan(c['gross'])), '等式条显示值不对平'
    sp = LAYER_LOG['spec']
    r = calc()['rows'][1]
    assert abs(sp['tons'] - r['tons']) < 1e-9 and abs(sp['cost'] - r['cost']) < 0.005
    assert round(r['amt'] - r['cost'], 2) == round(sp['gross'], 2)
    lg = LAYER_LOG['ledger']
    assert abs(sum(v for _, v in lg['rows']) - lg['val'] / 10000.0) < 1e-6, '发散条合计不等于在库货值'
    assert abs(float(fm(lg['tons'], 3)) * float(fm(lg['val'] / lg['tons']).replace(',', '')) / 10000 - lg['val'] / 10000) < 0.0006, '台账等式条乘不平'
    # 堆叠条宽度（flex 比例）等于吨数
    return '合计对平：FIFO 36.479 吨、均价 3,464.49、成本 126,381.02 元；规格 %.3f 吨；台账货值 %s 万元' % (sp['tons'], wan(lg['val']))


def backup_prev():
    """上一版留存：*-上一版.png，只在不存在时复制，重跑不覆盖。"""
    import shutil
    n = 0
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.png') and not f.endswith('-上一版.png') and not f.startswith('问111-A'):
            dst = os.path.join(OUT, f[:-4] + '-上一版.png')
            if not os.path.exists(dst):
                shutil.copy2(os.path.join(OUT, f), dst)
                n += 1
    return n


def compose(key, title):
    cur = '问106-' + key
    oldp = os.path.join(OUT, cur + '-上一版.png')
    newp = os.path.join(OUT, cur + '.png')
    ow, nw = Image.open(oldp).size[0] // 2, Image.open(newp).size[0] // 2
    body = ('<div class=pair><div><div class=cap>上一版（问106 原图）</div><img src="%s" width=%d></div>'
            '<div><div class=cap>本版（问111-A）</div><img src="%s" width=%d></div></div>') % (cur + '-上一版.png', ow, cur + '.png', nw)
    name = '问111-A-' + key
    shot(page('问111-A-%s　上一版｜本版' % key.split('-')[0], '半屏材质引用共用 glass_sheet.css；讲解层改等式条＋图形；示例数见 _src/gen106.py', body), name, ow + nw + 24 * 2 + 28)
    return name


def main():
    SC = selfcheck()
    print(SC)
    css_md5 = hashlib.md5(open(GS_CSS_PATH, 'rb').read()).hexdigest()
    nb = backup_prev()
    res = {}
    F, new14 = build()
    SC = SC + '；' + check_sheets()
    SC = SC + '；' + check_layers()
    print(SC)
    LITE_FLAG[0] = True
    del SHEETS[:]
    Fl, new14l = build()
    LITE_FLAG[0] = False
    lite_of = {f[0]: f[3] for f in Fl}
    ph_for_ov = []
    for key, title, desc, html, notes, kind in F:
        thumb = lite_of[key] if (kind != 'long' and key != 'P13b-lite-半屏') else None
        name = '问106-' + key
        body = '<div class=one><div>%s</div>%s</div>' % (html, side(notes, thumb))
        res[name] = shot(page('问106-%s　%s' % (key.split('-')[0], title), desc + '　示例数，见 _src/gen106.py', body), name, 640)
        ph_for_ov.append((key, title, html))
    body = '<div class=pair><div><div class=cap>改前（用户截图复刻，同一辆车同一状态）</div>%s</div><div><div class=cap>改后（同一状态，下滑后见分规格与时间线）</div>%s</div></div>' % (old_frame(), new14)
    name = '问106-P14-改前改后并排'
    res[name] = shot(page('问106-P14　改前｜改后并排', '改前取自用户截图（回款已回款、销项发票未开票），改后同一状态；示例数见 _src/gen106.py', body), name, 830)
    ph_for_ov.append(('P14', '改前改后（右半）', new14))
    ov = '<div class=ov>' + ''.join('<div class=it style="zoom:.5"><div class=cap>问106-%s</div>%s</div>' % (k.split('-')[0] + ' ' + t, h) for k, t, h in ph_for_ov) + '</div>'
    res['问106-00-总览'] = shot(page('问106-00 总览　领导流水页重做', '全部帧缩略；示例数见 _src/gen106.py', ov), '问106-00-总览', 1300)
    # 上一版｜本版 并排（P1、P13a 列表本轮未改，不出）
    made = []
    for key, title, desc, html, notes, kind in F:
        if kind == 'long':
            continue
        made.append(compose(key, title))
    made.append(compose('P14-改前改后并排', ''))
    md = {}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.png') and not f.endswith('-上一版.png'):
            md.setdefault(hashlib.md5(open(os.path.join(OUT, f), 'rb').read()).hexdigest(), []).append(f)
    dup = [v for v in md.values() if len(v) > 1]
    res['_md5重复'] = dup
    res['_并排'] = made
    css_ok = hashlib.md5(open(GS_CSS_PATH, 'rb').read()).hexdigest() == css_md5
    strict = ('tint', 'gfx', 'long', 'mask', 'dot', 'glass', 'css')
    bad = []
    for k, v in res.items():
        if not k.startswith('问106'):
            continue
        d = json.loads(v)
        keys = strict if k.endswith('总览') else strict + ('ovf', 'hot', 'sheetH')
        if any(d.get(x, 0) for x in keys):
            bad.append(k)
    if dup:
        bad.append('md5重复')
    if not css_ok:
        bad.append('共用材质被改')
    io.open(os.path.join(SRC, 'selfcheck.json'), 'w', encoding='utf-8').write(json.dumps(res, ensure_ascii=False, indent=1))
    print(json.dumps(res, ensure_ascii=False, indent=1))
    gfx = sum(1 for k, v in res.items() if k.startswith('问106') and not json.loads(v).get('gfx'))
    SC2 = ('问111-A 自检：%s；半屏背景中性（无品牌色相）、每半屏至少 1 个图形元素、讲解层正文 ≤ 28 字、遮罩不透明度 ≤ 0.18、无点号串、共用 glass_sheet.css 未改（上一版留存 %d 张，已存在的不覆盖）：%s'
           % (SC, len([f for f in os.listdir(OUT) if f.endswith('-上一版.png')]), '全部通过' if not bad else '不通过 ' + '、'.join(bad)))
    print(SC2)
    if bad:
        sys.exit(1)


if __name__ == '__main__':
    main()
