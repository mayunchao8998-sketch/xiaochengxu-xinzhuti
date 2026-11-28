# -*- coding: utf-8 -*-
from common import *
OUT=os.path.abspath('..')
SC='<div class=scope><i></i>查了：%s　·　数据截至 09:41</div>'
def ncards():
    return '<div class=cells2><div><div class=k>在库（吨）</div><div class=v>86.4</div></div><div><div class=k>待出（吨）</div><div class=v>28.0</div></div><div><div class=k>可用（吨）</div><div class=v>58.4</div></div></div>'
# J04
def j04(l):
    f1=FR('① 查不到：给 3 个候选胶囊',TOP()+UM('张二三 这月提了多少')+AI('没找到「张二三」，你是不是指：','<div class=chipr><span>FAKE_张二</span><span>FAKE_章二</span><span>FAKE_张尔</span></div>'),l,IB())
    f2=FR('② 点选后：按该客户重问',TOP()+UM('张二三 这月提了多少')+AI('没找到「张二三」，你是不是指：','<div class=chipr><span style="box-shadow:0 0 0 1.5px rgba(176,136,58,.6)">FAKE_张二</span><span>FAKE_章二</span><span>FAKE_张尔</span></div>')+UM('FAKE_张二')+AI('FAKE_张二 10 月提货：','<div class=g>'+SC%'出库单'+'<div class=cells2><div><div class=k>车数</div><div class=v>5</div></div><div><div class=k>合计（吨）</div><div class=v>62.5</div></div></div></div>'),l,IB())
    return [f1,f2]
SHEET('J04-查不到客户候选','J04 查不到客户：回「没找到 X，你是不是指：」下接 3 个候选胶囊','上排正常，下排 .lite。落在：问 AI 对话页回答区。',[j04(False),j04(True)],2,OUT)
# J05
def sw(on): return '<span class="sw%s"></span>'%('' if on else ' off')
def rrow(i,t,s,on,new=False): return '<div class=mem>%s<div><div style="font-weight:600">%s</div><div style="font-size:12px;color:#80848A;margin-top:2px">%s</div></div>%s</div>'%(ic(i,32,None,17),t,s,sw(on))
def j05(l):
    f1=FR('① 提醒设置页：新增一条规格低于阈值',P_('<div class=hd3><span class=bk>‹</span><b>提醒</b></div><div class=g style="margin:14px;padding:4px 0">'+rrow('check','待批提醒','每天 09:00',1)+rrow('box','压库超过天数','超过 60 天时',1)+rrow('spark','这个规格低于 50 吨告诉我','三级螺纹 25',1)+'</div>'),l)
    f2=FR('② 点开这一条：选规格、设吨数',P_('<div class=hd3><span class=bk>‹</span><b>提醒</b></div><div class=scrim2></div><div class=sheet3><div style="font-size:16px;font-weight:700">规格低于多少吨告诉我</div><div class=chlist><span class=on>三级螺纹 25</span><span>三级螺纹 32</span><span>盘螺 8</span><span>12×9</span></div><div class=rowx style="padding:16px 0 4px;border:0"><div class=a style="font-weight:600">低于</div><div class=stepper><b>−</b><span>50 吨</span><b>＋</b></div></div><div class=pb style="position:static;margin-top:16px"><div class=m>保存</div></div></div>'),l)
    f3=FR('③ 收到提醒的样子（站内通知卡）',TOP()+'<div class="g nt"><div class=tp2>'+orb(22)+'<span>AI 提醒</span><span style="margin-left:auto">09:41</span></div><div class=h2>三级螺纹 25 在库只剩 48.0 吨，低于你设的 50 吨</div><div class=cells2 style="margin-top:12px"><div><div class=k>在库（吨）</div><div class=v>48.0</div></div><div><div class=k>你设的（吨）</div><div class=v>50</div></div></div><div class=ba><div>知道了</div><div class=m>去看库存</div></div></div>',l,IB())
    return [f1,f2,f3]
def P_(x): return x
SHEET('J05-有变化才提醒','J05 有变化才提醒：设置页新增「规格低于 50 吨」＋收到提醒','上排正常，下排 .lite。落在：「我的」下的提醒设置页，及站内提醒卡。每天 3 条、22～7 点不推（图外注）。不含回款类。',[j05(False),j05(True)],3,OUT)
# J06
def j06(l):
    f1=FR('① 数格回答：末尾一行局限',TOP()+UM('三级螺纹 25 还剩几吨')+AI('三级螺纹 25 现在这样：','<div class=g>'+SC%'库存、待出库'+ncards()+'<div class=lim>不含在途，不含未开票</div></div>'),l,IB())
    t='<div class=g><div class=tbl><div class=r><span>三级螺纹 25</span><b>28.0 吨</b></div><div class=r><span>三级螺纹 32</span><b>12.5 吨</b></div><div class=r style="font-weight:700"><span>合计</span><b>40.5 吨</b></div></div><div class=lim>不含寄存货，不含未来单</div></div>'
    f2=FR('② 表格回答：末尾一行局限',TOP()+UM('FAKE_华澳 这周能提哪些货')+AI('本周能提：',t),l,IB())
    return [f1,f2]
SHEET('J06-回答末尾局限','J06 回答末尾固定一行局限','上排正常，下排 .lite。落在：问 AI 回答卡内最底一行，小号灰字，不进回答正文。',[j06(False),j06(True)],2,OUT)
# J07
def j07(l):
    f1=FR('① 输入栏：左侧无痕开关（关）',TOP()+'<div style="height:300px"></div>'+IB(ghost=False),l)
    f2=FR('② 无痕状态：页面转暗，顶部「无痕」',TOP(inc=True)+UM('FAKE_张一 这月提了多少')+AI('FAKE_张一 10 月提货：','<div class=g>'+SC%'出库单'+'<div class=cells2><div><div class=k>车数</div><div class=v>4</div></div><div><div class=k>合计（吨）</div><div class=v>48.0</div></div></div></div>')+IB(ghost=True),l,cls='inc')
    return [f1,f2]
SHEET('J07-无痕提问','J07 无痕提问：输入栏开关与无痕状态','上排正常，下排 .lite。落在：问 AI 输入栏左端，开启后整页转暗灰、顶部出「无痕」，历史入口不显示。',[j07(False),j07(True)],2,OUT)
# J09
def j09(l):
    f1=FR('① 再进来：顶部续做卡',TOP()+'<div class="g resume"><div class=h3>上次的周报研判做到第 3 步，接着做</div><div class=dots><i class=d></i><i class=d></i><i class=n></i><i></i><i></i></div><div class=dl><span>取数</span><span>核对</span><span>研判</span><span>成文</span><span>交付</span></div><div class=ba><div>重新开始</div><div class=m>接着做</div></div></div>',l,IB())
    f2=FR('② 点后：从第 3 步继续',TOP()+UM('接着做')+AI('接着做周报研判：','<div class=g><div class=stp><i class=d>✓</i>取数</div><div class=stp><i class=d>✓</i>核对</div><div class=stp><i class=n>3</i>研判　进行中…</div><div class=stp><i>4</i>成文</div><div class=stp><i>5</i>交付</div></div>'),l,IB())
    return [f1,f2]
SHEET('J09-长任务断点','J09 长任务断点：退出再进，接着做','上排正常，下排 .lite。落在：问 AI 页顶部（对话上方），有断点才出，做完消失；不动首屏。',[j09(False),j09(True)],2,OUT)
# J10
def wk(pending,l,src=True):
    s=lambda t:'<span class=srcc>%s ›</span>'%t if src else ''
    gm='<div><div class=k>毛利（万元）</div><div class=v>%s</div>%s</div>'%('<span class=pend>待核</span>' if pending else '18.6',s('23 单'))
    return '<div class="g wk"><div style="font-size:15px;font-weight:700;margin-bottom:8px">本周周报</div><div class=cells2><div><div class=k>入库（吨）</div><div class=v>312.0</div>%s</div><div><div class=k>出库（吨）</div><div class=v>286.5</div>%s</div>%s</div></div>'%(s('RK-0915'),s('CK-0915'),gm)
def j10(l):
    f1=FR('① 周报每个数挂来源单号',TOP()+AI('这周的周报：')+wk(False,l),l,IB())
    f2=FR('② 核对没过：该数显示「待核」不出数',TOP()+AI('这周的周报：')+wk(True,l)+'<div class=g style="margin:10px 14px 0;padding:10px 14px;font-size:13px"><b>1 项待核</b>　毛利　FAKE_CK-0912 对不上</div>',l,IB())
    f3=FR('③ 点来源：抽屉列单号',TOP()+AI('这周的周报：')+wk(False,l)+'<div class=scrim2></div><div class="sheet3 srcsheet"><div class=t>出库 286.5 吨 的来源</div><div class=g style="margin-top:10px;padding:4px 14px"><div class=rowx><div class=a>FAKE_CK-0912</div><div class=b>28.0</div></div><div class=rowx><div class=a>FAKE_CK-0913</div><div class=b>12.5</div></div><div class=rowx><div class=a>FAKE_CK-0915</div><div class=b>10.0</div></div></div><div class=pb style="position:static;margin-top:16px"><div class=m>去原单</div></div></div>',l)
    return [f1,f2,f3]
SHEET('J10-周报来源单号','J10 周报每个数挂来源单号，核对没过显示「待核」','上排正常，下排 .lite。落在：领导周报（二级页／问 AI 周报回答卡）；仅领导岗位可见，毛利按先进先出。',[j10(False),j10(True)],3,OUT)
print('J done')
