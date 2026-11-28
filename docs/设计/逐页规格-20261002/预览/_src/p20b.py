# -*- coding: utf-8 -*-
# 20 补帧 §5：单位寄存货详情里的四类内部入口（补核数量／提议关闭／提议补拍／差异处理）。数据均为合成。闻喜库页面零改动。
import p20 as P, p22 as Q
from common import *
import common
common.CSS+='''
.opn{display:flex;align-items:center;min-height:52px;padding:0 16px;font-size:16px;font-weight:600;gap:10px}.opn+.opn{border-top:1px solid var(--line)}
.opn .a{margin-left:auto;color:var(--ink4);font-size:18px;display:flex;align-items:center;gap:8px}
.lite .opn+.opn{border-top:1px solid #D9D5CC}
.shl{font-size:12px;font-weight:600;color:var(--ink3);margin:2px 4px 8px}
.lines{display:flex;flex-direction:column}.lines .ln2{display:flex;align-items:center;padding:12px 14px;gap:10px}.lines .ln2+.ln2{border-top:1px solid var(--line)}
.lines .ln2 .nm{font-size:15px;font-weight:600;flex:1;min-width:0}
.inp{width:104px;height:42px;border-radius:14px;display:flex;align-items:center;justify-content:flex-end;padding:0 12px;font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.4));box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(60,66,72,.16);color:var(--ink)}
.inp u{text-decoration:none;font-size:11px;color:var(--ink3);margin-left:3px}.inp.e{color:var(--ink4);font-weight:400}
.lite .inp{background:#fff;box-shadow:inset 0 0 0 1px #C4C6C6}
'''
gc=Q.gc; tl=Q.tl; dock=Q.dock
def op(t,right=''): return '<div class="opn"><span>%s</span><div class="a">%s›</div></div>'%(t,right)
def kv(rows): return P.kvv(rows)
def base(cls,status,ops='',rows_tl=None,after='',kind='寄存入库单'):
    rows_tl=rows_tl or [('d-i','已导出','10-03 09:00')]
    body=('<div class="pg" style="padding-top:2px"><div style="font-size:12px;color:var(--ink3);padding:2px 4px">‹ 返回</div>'
      +P.cover('寄存出库单','CK-0930','12.000','晋H·67890','晋城分公司')
      +'<div style="padding:4px 8px 8px;font-size:13px;color:var(--ink2);display:flex;align-items:center;gap:6px">%s</div>'%status
      +P.nq(('件数','48','件'),('吨数','12.000','吨'),('已发','4.800','吨'),c=3).replace('class="nq"','class="nq" style="padding:0 8px 8px;--c:3"')
      +(('<div class="card2 nb" style="margin-bottom:10px;padding:0">'+ops+'</div>') if ops else '')
      +sec2('进度')+'<div class="card2 nb" style="padding:0">'+tl(*rows_tl)+'</div></div>')
    return body+after
def sec2(t): return '<div class="sec">%s</div>'%t
def sheet(title,inner,main,h=420,sub='取消'):
    return ('<div class="mask"></div><div class="sheet" style="height:%dpx"><div class="sh-hd">%s<i>✕</i></div><div style="padding:14px 16px">%s'
      '<div style="display:flex;gap:10px;margin-top:14px"><div class="btn line" style="flex:1">%s</div><div class="btn" style="flex:1">%s</div></div></div></div>')%(h,title,inner,sub,main)
def field(ph,h=64): return '<div class="grp" style="margin-bottom:4px"><div class="row" style="min-height:%dpx;align-items:flex-start;padding-top:14px;color:var(--ink4)">%s</div></div>'%(h,ph)
def photos(n_done,total=1): return '<div style="display:flex;gap:10px">'+''.join(P.slot('停用凭证',i<n_done) for i in range(total))+'</div>'
def F(cls,title,inner,leg=None): return frame(cls,title+(' · .lite 降级态' if cls else ''),inner,leg)
def appr(cls,what,who,nums,extra='',own=False,main='同意',sub='拒绝'):
    st='<span class="dot d-w"></span>%s待审批'%what
    info=kv([('提议人',who),('提议时间','10-03 14:20')])
    ops=''
    d='' if own else dock('提议人 '+who,what,main,sub)
    return base(cls,st,'',[('d-i','已导出','10-03 09:00'),('d-w','提议'+what.replace('提议',''),who+' 10-03 14:20')],after='') .replace('</div></div>\n','</div></div>\n')+d
# ----- 补核数量 -----
def rows_fill():
    r1='<div class="ln2"><span class="nm">HRB400E Φ18<br><small style="font-size:11px;color:var(--ink3);font-weight:500">直条 · 件数 48 件</small></span>%s<span class="inp e">吨数<u>吨</u></span></div>'%gc('现场未核','w')
    r2='<div class="ln2"><span class="nm">HRB400E Φ25<br><small style="font-size:11px;color:var(--ink3);font-weight:500">盘螺 · 过磅 5.200 吨</small></span>%s<span class="inp e">件数<u>件</u></span></div>'%gc('现场未核','w')
    return '<div class="card2 nb lines" style="padding:0">'+r1+r2+'</div>'
def rows_fill_done():
    r1='<div class="ln2"><span class="nm">HRB400E Φ18</span><span class="inp">5.960<u>吨</u></span></div>'
    r2='<div class="ln2"><span class="nm">HRB400E Φ25</span><span class="inp">26<u>件</u></span></div>'
    return '<div class="card2 nb lines" style="padding:0">'+r1+r2+'</div>'
def main():
    ops4=op('补核数量',gc('现场未核 2 项','w'))+op('提议关闭')+op('提议补拍')+op('差异处理',gc('1 项待处理','w'))
    unfilled='<span class="dot d-w"></span>现场未核 2 项，暂不结转'
    A=[
     F('','详情 · 库管 · 四类入口',base('',unfilled,ops4)+mk(1,350,430),['库管、领导、运维在详情里看到一组操作行；每行只在服务端给出对应动作时才出；闻喜库页面一律不出','「补核数量」行右侧琥珀胶囊「现场未核 N 项」；补完前这张单不结转']),
     F('','补核数量 · 发起半屏',base('',unfilled,ops4)+sheet('补核数量',rows_fill(),'提交',h=360)+mk(1,350,560),['闻喜库交料：直条只填件数→补吨数；盘螺只填过磅吨数→补件数；按规格逐行补缺的那一项，一次提交','吨、件分开显示，不换算']),
     F('','补核数量 · 填好待提交',base('',unfilled,ops4)+sheet('补核数量',rows_fill_done(),'提交',h=360)),
     F('','补核数量 · 提交后进度',base('','<span class="dot d-i"></span>已核齐，可结转','',[('d-i','已导出','10-03 09:00'),('d-w','现场未核 2 项','10-03 11:00'),('d-i','已补核数量','马某某 10-04 09:12')])+mk(1,350,640),['补完后进度加一行「已补核数量」，状态行转「已核齐」']),
     F('lite','补核数量 · 发起半屏',base('lite',unfilled,ops4)+sheet('补核数量',rows_fill(),'提交',h=360)),
    ]
    write('20-寄存补核数量',A)
    # ----- 提议关闭 -----
    rest=P.nq(('余量','7.200','吨'),('余件','10','件'),c=2)
    cl_sheet=sheet('提议关闭',rest+'<div class="shl" style="margin-top:12px">内部停用凭证</div>'+photos(0)+'<div style="height:10px"></div>'+field('关闭原因',56),'提交',h=470)
    pend=[('d-i','已导出','10-03 09:00'),('d-w','提议关闭','库管 张某某 10-04 09:30')]
    C=[
     F('','提议关闭 · 发起半屏（库管）',base('','<span class="dot d-i"></span>已导出，已发 4.800 吨',op('提议关闭'))+cl_sheet+mk(1,350,600),['已导出、未发或只发一部分的单：库管提议关闭未履行的余量（数格吨、件分开），附内部停用凭证照片（必填），一步提交']),
     F('','提议关闭 · 待审批（领导／运维）',base('','<span class="dot d-w"></span>提议关闭，待审批','',pend)+dock('余量 7.200 吨','提议人 张某某','同意','拒绝')+mk(1,350,600),['审批人（寄存单位的领导或运维）看到：状态行、提议人、进度，坞里「同意」「拒绝」']),
     F('','提议关闭 · 待审批（提议人本人）',base('','<span class="dot d-w"></span>提议关闭，待审批','',pend)+mk(1,350,600),['提议人本人看同一单：不出同意／拒绝（提议人与审批人不能同一人）']),
     F('','提议关闭 · 已批',base('','<span class="dot d-g"></span>已关闭','',pend+[('d-i','已同意关闭','领导 王某某 10-04 10:05')])+mk(1,350,600),['已批：进度加一行「已同意关闭」，状态行转「已关闭」']),
     F('','提议关闭 · 已拒',base('','<span class="dot d-i"></span>已导出，已发 4.800 吨','',pend+[('d-e','已拒绝关闭','领导 王某某 10-04 10:05')])+mk(1,350,600),['已拒：进度加一行「已拒绝关闭」，单回到原状态']),
     F('','版本变了 · 被拒提示',base('','<span class="dot d-w"></span>提议关闭，待审批','',pend)+dock('余量 7.200 吨','提议人 张某某','同意','拒绝')+'<div class="sp2"></div><div class="tst">内容已变化，请刷新</div>',['审批时单已被改（版本变了）：服务端拒，提示「内容已变化，请刷新」（REV_CONFLICT 原文）；四类流程共用，刷新后重新看']),
     F('lite','提议关闭 · 待审批',base('lite','<span class="dot d-w"></span>提议关闭，待审批','',pend)+dock('余量 7.200 吨','提议人 张某某','同意','拒绝')),
    ]
    write('20-寄存提议关闭',C)
    # ----- 提议补拍 -----
    pend2=[('d-i','已导出','10-03 09:00'),('d-w','提议补拍','库管 张某某 10-04 09:30')]
    R=[
     F('','提议补拍 · 发起半屏（库管）',base('','<span class="dot d-i"></span>已发 4.800 吨',op('提议补拍'))+sheet('提议补拍',field('补拍原因',72),'提交',h=300)+mk(1,350,620),['库管提议；原因一行必填，一步提交']),
     F('','提议补拍 · 待审批（领导／运维）',base('','<span class="dot d-w"></span>提议补拍，待审批','',pend2)+dock('补拍','提议人 张某某','同意','拒绝')+mk(1,350,600),['审批人：同意／拒绝；提议人本人看同一单不出按钮']),
     F('','提议补拍 · 已批',base('','<span class="dot d-w"></span>已批准补拍','',pend2+[('d-i','已同意补拍','领导 王某某 10-04 10:05')])+mk(1,350,600),['批准后闻喜库照旧在原任务里拍四张、填数量；闻喜库页面不加任何按钮，这里只加进度一行']),
     F('','提议补拍 · 已拒',base('','<span class="dot d-i"></span>已发 4.800 吨','',pend2+[('d-e','已拒绝补拍','领导 王某某 10-04 10:05')])+mk(1,350,600)),
     F('lite','提议补拍 · 发起半屏',base('lite','<span class="dot d-i"></span>已发 4.800 吨',op('提议补拍'))+sheet('提议补拍',field('补拍原因',72),'提交',h=300)),
    ]
    write('20-寄存提议补拍',R)
    # ----- 差异处理 -----
    pend3=[('d-i','已导出','10-03 09:00'),('d-w','差异待处理','账面 12.000 吨')]
    diff=P.nq(('账面','12.000','吨'),('实发','11.640','吨'),('差','0.360','吨'),c=3)
    D=[
     F('','差异处理 · 写解决说明（库管／运维）',base('','<span class="dot d-w"></span>差异待处理',op('差异处理',gc('待处理','w')),pend3)+sheet('差异处理',diff+'<div style="height:10px"></div>'+field('解决说明',72),'提交',h=400)+mk(1,350,640),['库管或运维写解决说明，一步提交；差值吨、件分开显示，不换算']),
     F('','差异处理 · 待复核（公司领导／运维）',base('','<span class="dot d-w"></span>差异待复核','',pend3+[('d-w','已写解决说明','库管 张某某 10-04 09:40')])+dock('差 0.360 吨','说明人 张某某','复核通过','退回')+mk(1,350,600),['复核人（公司领导或运维）：看到说明，坞里「复核通过」「退回」']),
     F('','差异处理 · 已复核',base('','<span class="dot d-g"></span>差异已处理','',pend3+[('d-w','已写解决说明','库管 张某某 10-04 09:40'),('d-i','已复核','领导 王某某 10-04 10:05')])+mk(1,350,600)),
     F('','差异处理 · 已退回',base('','<span class="dot d-w"></span>差异待处理','',pend3+[('d-w','已写解决说明','库管 张某某 10-04 09:40'),('d-e','已退回','领导 王某某 10-04 10:05')])+mk(1,350,600),['退回后回到「差异待处理」，可重写解决说明']),
     F('lite','差异处理 · 待复核',base('lite','<span class="dot d-w"></span>差异待复核','',pend3+[('d-w','已写解决说明','库管 张某某 10-04 09:40')])+dock('差 0.360 吨','说明人 张某某','复核通过','退回')),
    ]
    write('20-寄存差异处理',D)
if __name__=='__main__': main()
