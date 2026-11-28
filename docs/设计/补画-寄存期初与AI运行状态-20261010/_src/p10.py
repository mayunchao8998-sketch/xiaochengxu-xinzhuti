# -*- coding: utf-8 -*-
# 补画两帧：①单位寄存货「期初」 ②AI 运行状态运维出口（审核 10-10 派）。尺寸按 unitstock wxss（1rpx=0.5px@375），暖底 #F5F3EE
import os
from lib import *
import gen
gen.OUT=os.path.abspath('..')
CSS10='''<style>
.dev .ph.u{background:#F5F3EE;overflow:hidden}
.dev .ph.u .sb{position:relative;z-index:3}
.u .pg{padding:6px 16px 0}
.u .ttl{font-size:26px;font-weight:700;color:#2A251C;letter-spacing:-.5px;padding:4px 6px 10px}
.u .chip{display:inline-block;margin:0 6px 14px;padding:5px 14px;border-radius:14px;font-size:13px;color:#2A251C;background:rgba(255,255,255,.7);box-shadow:0 0 0 .5px rgba(120,108,92,.18)}
.u .seg{display:flex;background:rgba(118,112,104,.12);border-radius:12px;padding:3px;margin:0 0 12px}
.u .seg div{flex:1;text-align:center;font-size:13px;padding:6px 0;border-radius:10px;color:#4B463F}
.u .seg div.on{background:rgba(255,255,255,.92);font-weight:600;color:#2A251C;box-shadow:0 2px 6px rgba(60,50,40,.10)}
.u .gl{border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.40));border:1px solid rgba(255,255,255,.72);box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(60,50,40,.08);backdrop-filter:blur(24px);overflow:hidden}
.u .row{padding:14px 16px;border-bottom:.5px solid rgba(120,108,92,.14)}.u .row:last-child{border:0}
.u .rt{display:flex;align-items:baseline;justify-content:space-between}
.u .spec{font-size:15px;font-weight:600;color:#2A251C}
.u .big{font-size:20px;font-weight:700;color:#2A251C}.u .big.am{color:#8A6A2E}
.u .un{font-size:11px;font-weight:500;color:#766F65;margin-left:2px}
.u .cs{display:flex;margin-top:9px}
.u .cs .cc{flex:1;padding-left:10px;border-left:.5px solid rgba(120,108,92,.18);display:flex;flex-direction:column}
.u .cs .cc:first-child{padding-left:0;border:0}
.u .cs .k{font-size:11px;color:#766F65}.u .cs .v{font-size:16px;font-weight:600;color:#2A251C;white-space:nowrap}
.u .cs .v u{text-decoration:none;font-size:11px;font-weight:500;color:#766F65;margin-left:2px}
.u .ft{position:absolute;left:0;right:0;bottom:0;display:flex;padding:10px 16px 26px;gap:10px;background:linear-gradient(180deg,rgba(245,243,238,0),rgba(245,243,238,.94) 40%)}
.u .bt{flex:1;height:46px;display:flex;align-items:center;justify-content:center;border-radius:23px;font-size:15px;font-weight:600;color:#3E5240;background:rgba(255,255,255,.85);box-shadow:0 0 0 .5px rgba(120,108,92,.18),0 5px 15px -5px rgba(60,50,40,.14)}
.u .bt.main{background:linear-gradient(180deg,#8FA08C,#6E8270);color:#FDFBF7}
.u .bt.off{opacity:.45}
.u .bt.sm{flex:0 0 76px;font-size:14px}
.u .fm{padding:0}.u .fd{display:flex;align-items:center;min-height:48px;padding:0 16px;border-bottom:.5px solid rgba(120,108,92,.14);font-size:15px}
.u .fd:last-child{border:0}.u .fd .l{width:64px;color:#766F65;font-size:14px;flex-shrink:0}.u .fd .i{flex:1;color:#2A251C}.u .fd .i.p{color:#B3ACA0}
.u .fd .i.r{text-align:right}.u .fd .e{font-size:11px;color:#766F65;margin-left:4px}
.u .fd.cur .i:after{content:'';display:inline-block;width:1.5px;height:17px;background:#6E8270;vertical-align:-3px;margin-left:1px}
.u .hd2{display:flex;align-items:center;padding:6px 16px 6px}.u .hd2 .bk{font-size:22px;color:#4B463F;width:26px}.u .hd2 b{font-size:17px;color:#2A251C}
.u .tg{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:12px;color:#8A6A2E;background:rgba(138,106,46,.14)}
.u .tg i{width:6px;height:6px;border-radius:50%;border:1.5px solid #8A6A2E}
.u .tg.ok{color:#456B4F;background:rgba(111,140,123,.20)}.u .tg.ok i{background:#5C8467;border:0}
.u .tg.am{color:#8A6A2E}.u .tg.am i{background:#B0883A;border:0}
.u .tg.gr{color:#766F65;background:rgba(118,112,104,.14)}.u .tg.gr i{background:#A29A8F;border:0}
.u .card{margin:0 0 12px;padding:14px 16px}
.u .ct{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.u .ctype{font-size:12px;color:#766F65}
.u .nodes{margin-top:10px;font-size:12px;color:#8C867C;display:flex;align-items:center;flex-wrap:wrap}
.u .nodes .nd{color:#766F65}.u .nodes .nd.ok{color:#456B4F}.u .nodes .nd.cur{color:#2A251C;font-weight:600}.u .nodes .gt{margin:0 5px;color:#B3ACA0}
.u .wait{display:flex;justify-content:space-between;margin-top:10px;padding-top:10px;border-top:.5px solid rgba(120,108,92,.14);font-size:13px}.u .wait span:first-child{color:#766F65}.u .wait span:last-child{color:#2A251C;font-weight:600}
.u .why{margin-top:10px;font-size:13px;color:#2A251C}.u .why b{font-weight:400;color:#766F65;margin-right:8px}
.u .ent{position:relative}.u .ent:after{content:'';position:absolute;right:-3px;top:-3px;width:8px;height:8px;border-radius:50%;background:#B0883A;box-shadow:0 0 0 2px #F5F3EE}
.u .done{text-align:center;padding:26px 0 8px}.u .done .t{font-size:17px;font-weight:600;color:#2A251C}
.u .done .code{font-size:13px;color:#766F65;margin-top:6px}
.u .shadow{position:absolute;inset:0;background:rgba(42,37,28,.38);z-index:4}
.u .sh{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:10px 16px 28px;border-radius:24px 24px 0 0;background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(246,244,240,.80));box-shadow:inset 0 1px 0 #fff;backdrop-filter:blur(28px)}
.u .grab{width:36px;height:4px;border-radius:2px;background:rgba(60,50,40,.25);margin:0 auto 12px}
.u .sht{font-size:16px;font-weight:600;color:#2A251C;margin-bottom:6px}
.lab{font-size:12px;color:#5F6368;margin:0 0 8px}
</style>'''
def U(inner,foot=''): return '<div class=dev><div class="ph u"><div class=sb><b>9:41</b><span>●●● 100%%</span></div>%s%s</div></div>'%(inner,foot)
def CS(*a): return '<div class=cs>%s</div>'%''.join('<div class=cc><span class=k>%s</span><span class=v>%s<u>%s</u></span></div>'%(k,v,u) for k,v,u in a)
def CSt(*a): return '<div class=cs>%s</div>'%''.join('<div class=cc><span class=k>%s</span><span class=v>%s</span></div>'%(k,v) for k,v in a)
SEG='<div class=seg><div class=on>库存</div><div>入库</div><div>出库</div><div>流水</div></div>'
def home(foot, entdot=True):
    return '<div class=pg><div class=ttl>单位寄存货</div><div class=chip>FAKE_单位A ▾</div>'+SEG+'<div class="gl"><div class=row><div class=rt><span class=spec>Φ20 HRB400E</span><span class=big>12.480<span class=un>吨</span></span></div>'+CS(('件数','186','件'),('账面','12.480','吨'),('可用','12.480','吨'))+'</div><div class=row><div class=rt><span class=spec>Φ25 HRB400E</span><span class="big am">3.020<span class=un>吨</span></span></div>'+CS(('件数','44','件'),('账面','3.020','吨'),('可用','1.520','吨'))+'</div></div></div>',foot
def foot3(on=True): return '<div class=ft><div class="bt main">申请入库</div><div class=bt>申请出库</div><div class="bt sm %s"><span class=ent>期初</span></div></div>'%''
# ---- ① 寄存期初
h,f=home(1)
a=U(h,foot3())
def form(cur, tons='', pcs='', why='', spec='Φ16 HRB400E', ok=False, err=''):
    return ('<div class=hd2><span class=bk>‹</span><b>期初录入</b></div><div class=pg><div class=chip>FAKE_单位A</div><div class="gl fm">'
      '<div class=fd><span class=l>规格</span><span class=i>%s</span></div>'
      '<div class="fd%s"><span class=l>件数</span><span class="i%s">%s</span><span class=e>件</span></div>'
      '<div class="fd%s"><span class=l>吨数</span><span class="i%s">%s</span><span class=e>吨</span></div>'
      '<div class="fd%s"><span class=l>原因</span><span class="i%s">%s</span></div></div>%s</div>')%(
      spec,' cur' if cur=='p' else '',' p' if not pcs else '',pcs or '件数',' cur' if cur=='t' else '',' p' if not tons else '',tons or '吨',' cur' if cur=='w' else '',' p' if not why else '',why or '原因',
      ('<div style="margin:12px 6px 0;font-size:13px;color:#8A6A2E">%s</div>'%err) if err else '')
b=U(form('t',pcs='120',tons='8.640',why='接账期初盘点'),'<div class=ft><div class="bt main">提交期初</div></div>')
b2=U(form('',spec='',err='该规格已有账，请走更正'),'<div class=ft><div class="bt main off">提交期初</div></div>')
def okp(): return ''
c=U('<div class=pg><div class=done><div class=t>已提交 · usf_7c21</div></div><div class="gl card" style="margin-top:14px"><div class=ct><span class=ctype>寄存期初</span><span class="tg"><i></i>待审批</span></div><div class=rt><span class=spec>Φ16 HRB400E</span><span class=big>8.640<span class=un>吨</span></span></div>'+CS(('件数','120','件'),('日期','10-10','' ),('经办','FAKE_库管甲',''))+'<div class=nodes><span class="nd ok">提交 ✓</span><span class=gt>›</span><span class="nd cur">审批</span><span class=gt>›</span><span class=nd>入账</span></div><div class=wait><span>等审批</span><span>FAKE_领导乙</span></div></div></div>','<div class=ft><div class="bt main">查看期初</div><div class=bt>再录一条</div></div>')
def card(tag,cls,nodes,tail,extra=''):
    return '<div class="gl card"><div class=ct><span class=ctype>寄存期初</span><span class="tg %s"><i></i>%s</span></div><div class=rt><span class=spec>Φ16 HRB400E</span><span class=big>8.640<span class=un>吨</span></span></div>%s<div class=nodes>%s</div>%s</div>'%(cls,tag,CS(('件数','120','件'),('日期','10-10',''),('经办','FAKE_库管甲','')),nodes,tail)+extra
ok=U('<div class=hd2><span class=bk>‹</span><b>期初</b></div><div class=pg>'+card('已通过','ok','<span class="nd ok">提交 ✓</span><span class=gt>›</span><span class="nd ok">审批 ✓</span><span class=gt>›</span><span class="nd ok">入账 ✓</span>','<div class=wait><span>审批</span><span>FAKE_领导乙 · 10-10</span></div>')+'<div class="gl"><div class=row><div class=rt><span class=spec>Φ16 HRB400E</span><span class=big>8.640<span class=un>吨</span></span></div>'+CS(('件数','120','件'),('账面','8.640','吨'),('可用','8.640','吨'))+'</div></div></div>')
rej=U('<div class=hd2><span class=bk>‹</span><b>期初</b></div><div class=pg>'+card('已退回','am','<span class="nd ok">提交 ✓</span><span class=gt>›</span><span class="nd cur">审批 退回</span><span class=gt>›</span><span class=nd>入账</span>','<div class=why><b>原因</b>吨数与盘点单不符</div><div class=wait><span>退回</span><span>FAKE_领导乙 · 10-10</span></div>')+'</div>','<div class=ft><div class="bt main">改后重提</div></div>')
rev=U('<div class=hd2><span class=bk>‹</span><b>期初审批</b></div><div class=pg><div class="gl card"><div class=ct><span class=ctype>寄存期初</span><span class="tg"><i></i>待审批</span></div><div class=rt><span class=spec>Φ16 HRB400E</span><span class=big>8.640<span class=un>吨</span></span></div>'+CS(('件数','120','件'),('日期','10-10',''),('经办','FAKE_库管甲',''))+'<div class=why><b>单位</b>FAKE_单位A</div><div class=why><b>原因</b>接账期初盘点</div></div></div>','<div class=ft><div class=bt>退回</div><div class="bt main">通过</div></div>')
rev2=U('<div class=hd2><span class=bk>‹</span><b>期初审批</b></div><div class=pg><div class="gl card"><div class=ct><span class=ctype>寄存期初</span><span class="tg"><i></i>待审批</span></div><div class=rt><span class=spec>Φ16 HRB400E</span><span class=big>8.640<span class=un>吨</span></span></div>'+CS(('件数','120','件'),('日期','10-10',''),('经办','FAKE_库管甲',''))+'</div></div><div class=shadow></div><div class=sh><div class=grab></div><div class=sht>退回原因</div><div class="gl fm" style="margin-top:8px"><div class="fd cur"><span class=i>吨数与盘点单不符</span></div></div><div class=ft style="position:static;padding:14px 0 0"><div class=bt>取消</div><div class="bt main">确认退回</div></div></div>')
body=CSS10+G(cell('① 库存页底栏 · 新增「期初」键（右上角点＝本单位还没有账）',a),cell('② 期初录入（单位已选；规格可点选或输入）',b),cell('③ 已有账时：规格行下报错、提交置灰',b2))+G(cell('④ 提交后 · 待审批（三段式：哪一张｜什么状态｜等谁）',c),cell('⑤ 已通过 · 同页下方见新账',ok),cell('⑥ 已退回 · 原因＋改后重提',rej))+G(cell('⑦ 审批人 · 领导看到的一张',rev),cell('⑧ 审批人点「退回」· 半屏填原因',rev2))
out('单位寄存货 · 期初（补画）','提案人 库管/运维；审批人 领导（fixReviewers）；状态 待审批→已通过／已退回。样例数据均为 FAKE_。',body,'寄存期初',3,1880)
