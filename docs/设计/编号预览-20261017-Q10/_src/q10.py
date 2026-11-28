# -*- coding: utf-8 -*-
# Q10 混元评测入口（审核 10-17 出）：落在 AI 使用统计页「运行状态」之后、「岗位额度」之前；只运维见、只读
import os, sys
B='/Users/machao/Desktop/小程序-新主体/docs/设计/补画-寄存期初与AI运行状态-20261010/_src'
sys.path.insert(0,B)
import lib, gen
_noop=lambda *a,**k: None
def _load(f):
    src=open(os.path.join(B,f),encoding='utf-8').read()
    g=dict(lib.__dict__); g['gen']=gen; g['__name__']='x'
    g['out']=_noop
    exec(compile(src.replace('from lib import *','').replace('from p10 import *','').replace('import gen\n',''),f,'exec'),g)
    g['out']=_noop
    return g
_old=lib.out; lib.out=_noop
P10=_load('p10.py'); g11=dict(P10); 
src11=open(os.path.join(B,'p11.py'),encoding='utf-8').read().replace('from p10 import *','')
src11=src11[:src11.rindex('\nbody=')]
exec(compile(src11,'p11','exec'),g11)
lib.out=_old
gen.OUT=os.path.abspath('..')
U=g11['U']; CSt=g11['CSt']; tg=g11['tg']; ai=g11['ai']; CSS10=g11['CSS10']; CSS11=g11['CSS11']; G=lib.G; cell=lib.cell
R_OK=g11['R_OK']; R_BUD=g11['R_BUD']
CSSQ='''<style>
.u .ex{padding:13px 16px;border-bottom:.5px solid rgba(120,108,92,.14)}.u .ex:last-child{border:0}
.u .ex .at{display:flex;align-items:center;justify-content:space-between}
.u .bar{height:6px;border-radius:3px;background:rgba(118,112,104,.14);margin-top:12px;overflow:hidden}.u .bar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#8FA08C,#6E8270)}
.u .chips{display:flex;gap:8px;margin:4px 0 12px}.u .chips span{flex:1;text-align:center;padding:9px 0;border-radius:999px;font-size:13px;font-weight:600;color:#4B463F;background:rgba(255,255,255,.75);box-shadow:0 0 0 .5px rgba(120,108,92,.18)}
.u .chips span.on{background:linear-gradient(180deg,rgba(255,255,255,.98),rgba(255,255,255,.86));color:#2A251C;box-shadow:inset 0 1px 0 #fff,0 0 0 1.5px rgba(110,130,112,.65),0 3px 10px rgba(60,50,40,.10)}
.u .wr{padding:12px 16px;border-bottom:.5px solid rgba(120,108,92,.14)}.u .wr:last-child{border:0}
.u .wr .q{font-size:14px;color:#2A251C;font-weight:600}.u .wr .f{margin-top:6px;display:flex;gap:6px;flex-wrap:wrap}
.u .wr .f span{font-size:12px;color:#8A6A2E;background:rgba(138,106,46,.12);padding:2px 9px;border-radius:999px}
.u .wr .s{font-size:12px;color:#766F65}
.u .qa{margin:0 0 10px;padding:12px 14px}.u .qa .k{font-size:12px;color:#766F65;margin-bottom:4px}.u .qa .t{font-size:14px;color:#2A251C;line-height:1.55}
</style>'''
def page(blocks): return '<div class=hd2><span class=bk>‹</span><b>AI 使用统计</b></div><div class=pg>'+blocks+'</div>'
RUN='<div class=gl2 style="padding-top:0">运行状态</div><div class=gl>'+R_OK+R_BUD+'</div>'
def exam(state,cells,act,bar=None):
    b=('<div class=bar><i style="width:%d%%"></i></div>'%bar) if bar is not None else ''
    return '<div class=gl2>模型考试</div><div class=gl><div class=ex><div class=at><span class=an>混元</span><span class=ar>%s<span class=go>%s</span></span></div>%s%s</div></div>'%(state,act,CSt(*cells),b)
E_IDLE=exam(tg('上次 10-16','gr'),[('题集','dev'),('通过','24 / 30'),('用量','18.6 万 token')],'考一次 ›')
E_RUN=exam(tg('考试中','am'),[('题集','dev'),('已考','12 / 30'),('已过','10')],'',40)
E_DONE=exam(tg('刚考完','ok'),[('题集','dev'),('通过','26 / 30'),('用量','17.9 万 token')],'错题 4 ›')
QUOTA='<div class=gl2>岗位额度</div><div class=gl><div class=ai><div class=at><span class=an>公司领导</span></div>'+CSt(('每日次数','不限'),('每日 token','不限'))+'</div></div>'
f1=U(page(RUN+E_IDLE+QUOTA))
sheet=('<div class=shadow></div><div class=sh><div class=grab></div><div class=sht>考一次</div>'
  '<div class=chips><span class=on>dev</span><span>heldout</span><span>heldout2</span></div>'
  '<div class="gl" style="padding:12px 16px">'+CSt(('题数','30'),('预计用量','约 18 万 token'),('上次通过','24 / 30'))+'</div>'
  '<div class=ft style="position:static;padding:16px 0 0"><div class=bt>取消</div><div class="bt main">开考</div></div></div>')
f2=U(page(RUN+E_IDLE),sheet)
f3=U(page(RUN+E_RUN+QUOTA))
f4=U(page(RUN+E_DONE+QUOTA))
def wr(q,face,fails): return '<div class=wr><div class=at style="display:flex;justify-content:space-between"><span class=q>%s</span><span class=s>%s</span></div><div class=f>%s</div></div>'%(q,face,''.join('<span>%s</span>'%x for x in fails))
wrong='<div class=hd2><span class=bk>‹</span><b>错题</b></div><div class=pg><div class=chips><span class=on>dev 4</span><span>上次 6</span></div><div class=gl>'+wr('Φ25 这批压了多久，亏没亏','盈利价格',['数没核准'])+wr('今天这单能不能批','审批风险',['超过两句'])+wr('这周卖得怎么样','日报',['结尾邀请'])+wr('华澳还欠多少','拒答',['没拒答'])+'</div></div>'
f5=U(wrong)
det=('<div class=hd2><span class=bk>‹</span><b>dev-17</b></div><div class=pg>'
  '<div class="gl qa"><div class=k>问</div><div class=t>Φ25 这批压了多久，亏没亏</div></div>'
  '<div class="gl qa"><div class=k>混元答</div><div class=t>这批 Φ25 在库 46 天，按今天挂牌 3,280.00 元卖，每吨亏 42.00 元。</div></div>'
  '<div class="gl qa"><div class=k>没过</div><div class=t>每吨亏 42.00 元：样本数据里算出来是 38.00 元</div></div></div>')
f6=U(det)
f7=U(page(RUN+QUOTA))
body=CSS10+CSS11+CSSQ+'<div class=lab>A · 运维看的块（AI 使用统计页「运行状态」之后、「岗位额度」之前）</div>'+G(cell('A1 · 平时：上次考的题集、通过、用量；「考一次 ›」',f1),cell('A2 · 点「考一次」半屏：选题集、题数、预计用量',f2),cell('A3 · 考试中：进度条，离开页面照样考完',f3))+G(cell('A4 · 考完：通过数＋「错题 ›」',f4),cell('A5 · 错题列表：问句｜哪一面｜没过的项',f5),cell('A6 · 点一题：问、混元答、没过（数是样本数据，不是公司账）',f6))+'<div class=lab>B · 其他岗位</div>'+G(cell('B1 · 公司领导等其他岗位：这块不出现，页面与现在一致',f7))
lib.out('Q10 混元评测入口','只运维看得到；只读：题目用 lab 的样本数据，不读公司真实账、不写任何业务数据；每次考试的用量记在运维名下、另设单次上限。样例数据均为示意。',body,'Q10-混元评测入口',3,2090)
