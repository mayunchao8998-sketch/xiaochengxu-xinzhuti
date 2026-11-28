# -*- coding: utf-8 -*-
from gen import *
Q = u'《价差口径》怎么算'
# A 改前（照真机截图）
old = user(Q) + u'<div class=usedc style="" ><span></span></div>'
old = user(Q) + u'<div class="usedc teal">已查 1 项<i></i></div>' \
  + u'<div class=old_cb>请说清是哪个规格，我才能给采购价。按先进先出算。</div>' \
  + u'<div class=old_oc>算采购价直接用工具给的结果，别自己再减一遍价差。<br>下一步：报价前先对一下当天的指导价和采购价。</div>' \
  + u'<div class=oldacts><div class="pl glassp">重新回答</div><div class="pl glassp">改了再问</div><div class="pl glassp">复制</div><div class="pl glassp">去原页</div></div>' \
  + u'<div class=oldthumb><div class="pl pg glassp">%s</div><div class="pl pg glassp">%s</div></div>' % (UP, DOWN) \
  + u'<div class=oldmode><div class="mt2 teal">查数</div><div class=ms2>%s换成研判</div><div class=ms2>%s换成导出</div></div>' % (SWAP, SWAP)
def newA():
    return user(Q) + used(1) \
      + u'<div class=cl>价差 103 ＝ 到太原运费 93 ＋ 让价 10。</div>' \
      + u'<div class=bp>指导价 − 103 就是采购价，直接用工具给的结果，别自己再减一遍。</div>' \
      + u'<div class=bp>下一步：报价前先对一下当天的指导价和采购价。</div>' \
      + acts() + mode()
def newB():
    nums = u'<div class="gl"><div class=nums>' + ''.join(u'<div class=nc><div class=nk>%s</div><div class=nv>%s</div></div>' % x for x in
        [(u'在库（吨）', u'1,286.400'), (u'货值（万元）', u'482.376'), (u'规格数（个）', u'14')]) + u'</div></div>'
    return user(u'今日库存') + used(3) \
      + u'<div class=cl>今日库存已核完，盘螺占大头。</div>' \
      + u'<div class=bp>库存在领导审批完才核减，未来单不算在库。货值按先进先出算。</div>' \
      + nums + u'<div class=lk>查看库存明细 ›</div>' + acts() + mode()
def newC():
    kv = lambda k, v: u'<div class=kv><span class=nk>%s</span><span class=kvv>%s</span></div>' % (k, v)
    nums = u'<div class=nums style="margin:8px 0 0">' + ''.join(u'<div class=nc style="padding-left:24px"><div class=nk>%s</div><div class=nv style="font-size:32px">%s</div></div>' % x for x in
        [(u'提货量（吨）', u'48.000'), (u'单价（元）', u'3,486.00'), (u'金额（元）', u'167,328.00')]) + u'</div>'
    draft = (u'<div class=gl style="padding:24px 32px 32px;margin-bottom:24px">'
      u'<div style="display:flex;align-items:center;justify-content:space-between;height:56px"><span style="font-size:32px;font-weight:600">提货申请草稿</span>'
      u'<span class=teal style="height:40px;padding:0 16px;border-radius:20px;font-size:22px;display:flex;align-items:center">AI 建议</span></div>'
      u'<div class=kvs>' + kv(u'规格', u'HRB400E 盘螺 Φ8') + kv(u'提货仓', u'闻喜库') + u'</div>'
      u'<div style="margin:0 -32px;border-top:1px solid rgba(60,66,72,.12)"></div>' + nums.replace(u'margin:8px 0 0', u'margin:0 -32px 0').replace(u'padding-left:24px',u'padding-left:32px;padding-right:8px') +
      u'<div style="display:flex;gap:16px;margin-top:8px"><div class="teal" style="flex:1;height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600">提交申请</div>'
      u'<div class="glassp" style="width:208px;height:88px;border-radius:44px;display:flex;align-items:center;justify-content:center;font-size:30px;color:#3C4046">改一改</div></div></div>')
    return user(u'起一份提货申请') \
      + u'<div class=cl>提货申请已拟好，请核对后提交。</div>' + draft + acts() + mode()
extra = u'''<style></style>'''
import gen
gen.CSS += u'''
.kvs{margin:8px 0 8px}.kv{display:flex;justify-content:space-between;align-items:center;height:64px;font-size:28px}
.kvv{font-weight:600;color:#25272A}
'''
if __name__ == '__main__':
    page([(u'问147-2-A 改前', phone(old)), (u'问147-2-A 改后', phone(newA()))], u'问147-2-A-改前改后')
    page([(u'问147-2-B 带数格的回答', phone(newB()))], u'问147-2-B-数格回答')
    page([(u'问147-2-C 草稿类回答', phone(newC()))], u'问147-2-C-草稿回答')
    page([(u'问147-2-D 降级帧（lite）', phone(newA(), True))], u'问147-2-D-降级帧')
