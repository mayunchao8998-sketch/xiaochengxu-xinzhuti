// d3276 · 问088 L433 审批列表异常单突出：款未到 / 低于保本 / 数量异常置顶，正常单折叠成一行、可展开逐张核对；不显示额度
// 反证：撤掉任一处（款未到、低于保本、数量门槛、页面挂分拣、折叠条件、定位自动展开），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  unpaid: ['miniprogram/utils/abnflag.js', "if (p.credit === true) hits.push('unpaid');", ''],
  loss: ['miniprogram/utils/abnflag.js', "p.pl.neg === true) hits.push('loss');", "false) hits.push('loss');"],
  qtyx: ['miniprogram/utils/abnflag.js', 'QTY_X = 5;', 'QTY_X = 50;'],
  hook: ['miniprogram/components/pg-approve/index.wxml', "wx:if=\"{{p.abnK || normOpen || !abnN}}\"", ''],
  page: ['miniprogram/pages/planapprove/logic.js', 'lAbn = byUnit(sp.list.slice(0, sp.abnN)), lNorm = byUnit(sp.list.slice(sp.abnN));', 'lAbn = byUnit(sp.list.slice(0)), lNorm = byUnit(sp.list.slice(sp.abnN));'],
  locate: ['miniprogram/pages/planapprove/logic.js', 'normOpen: this.data.normOpen || !hit.abnK', 'normOpen: this.data.normOpen']
});
const ABN = require('../miniprogram/utils/abnflag.js');
const mk = (code, w, x) => Object.assign({ _id: code, schemeCode: code, w: Number(w).toFixed(3), credit: false, pl: { has: true, neg: false }, rows: [{ weight: w }] }, x || {});
const list = [
  mk('JH-03', 40, { credit: true }),
  mk('JH-04', 25), mk('JH-05', 18, { pl: { has: true, neg: true } }), mk('JH-06', 30),
  mk('JH-07', 312), mk('JH-08', 20), mk('JH-09', 16), mk('JH-10', 10)
];
const sp = ABN.split(list);
L.ok(sp.allN === 8 && sp.abnN === 3 && sp.normN === 5, '1 八张待批：异常 3、正常 5（' + sp.abnN + '/' + sp.normN + '）');
L.ok(sp.list.slice(0, 3).map(p => p.schemeCode).join() === 'JH-03,JH-05,JH-07', '2 异常置顶且保持原先后：' + sp.list.slice(0, 3).map(p => p.schemeCode).join());
L.ok(sp.list.slice(3).map(p => p.schemeCode).join() === 'JH-04,JH-06,JH-08,JH-09,JH-10', '3 正常单原先后不变');
const tag = c => (sp.list.filter(p => p.schemeCode === c)[0] || {});
L.ok(tag('JH-03').abnT === '款未到' && tag('JH-03').abnC === 'er', '4 先货后款＝款未到（红）');
L.ok(tag('JH-05').abnT === '低于保本' && tag('JH-05').abnC === 'er', '5 毛利（扣资金成本）为负＝低于保本（红）');
L.ok(tag('JH-07').abnT === '数量异常' && tag('JH-07').abnC === 'wn', '6 312 吨 ≥100 且 ≥ 中位数 5 倍＝数量异常（琥珀）');
L.ok(!tag('JH-04').abnK && !tag('JH-10').abnK, '7 正常单不带标签');
// 边界：不到 100 吨不算数量异常；有行没填吨数算数量异常；毛利算不出（has:false）不算低于保本
const s2 = ABN.split([mk('A', 90), mk('B', 5), mk('C', 6), mk('D', 4)]);
L.ok(s2.abnN === 0, '8 90 吨虽为中位数 15 倍，但不到 100 吨：不算异常');
const s3 = ABN.split([mk('A', 20, { rows: [{ weight: 20 }, { weight: 0, needW: true }] }), mk('B', 20, { pl: { has: false, miss: '取不到当日指导价' } })]);
L.ok(s3.list[0].abnT === '数量异常' && s3.abnN === 1, '9 有行没填吨数＝数量异常；毛利算不出不算低于保本');
const s4 = ABN.split([mk('A', 40, { credit: true, pl: { has: true, neg: true } })]);
L.ok(s4.list[0].abnT === '款未到', '10 多类命中取最靠前一类（款未到）');
L.ok(ABN.split([]).allN === 0 && ABN.split(null).list.length === 0, '11 空表不出错');
// 页面挂接（静态）
const wx = L.src('miniprogram/components/pg-approve/index.wxml'), js = L.src('miniprogram/pages/planapprove/logic.js');
L.ok(/wx:for="\{\{list\}\}"[^>]*wx:if="\{\{p\.abnK \|\| normOpen \|\| !abnN\}\}"/.test(wx), '12 卡循环：异常常显，正常单折叠时不出；没有异常单时全部照常显示');
L.ok(/abn-fold" wx:if="\{\{abnN && normN && !normOpen\}\}" bindtap="toggleNorm"><text>正常单 \{\{normN\}\} 张<\/text><text>展开 <text class="zf"><\/text><\/text>/.test(wx), '13 折叠行「正常单 N 张　展开 ›」（箭头走 zf 图标字形）');
// 2026-10-25 问112-L01：三格数格搬进顶部「今天要处理」todaycard（index.js 的 _topCells 出 待批／异常／正常 三格），wxml 里不再重复一排；断言改为读 js 里三格标签＋todaycard 接 topCells，分组标题仍照旧
L.ok(/_topCells/.test(js) && /待批（张）[\s\S]*异常（张）[\s\S]*正常（张）/.test(js) && /cells="\{\{topCells\}\}"/.test(wx) && /<text>异常单<\/text><text>\{\{abnN\}\} 张/.test(wx) && /pi === abnN[^>]*><text>正常单<\/text>/.test(wx), '14 数格三格、异常单／正常单分组标题照图');
L.ok(/>逐张看</.test(wx), '15 有「逐张看」');
L.ok(!/额度/.test(wx.split('问088 L433')[1] || 'x额度'), '16 L433 改动不出现额度');
L.ok(/const lAbn = byUnit\(sp\.list\.slice\(0, sp\.abnN\)\), lNorm = byUnit\(sp\.list\.slice\(sp\.abnN\)\);/.test(js) && /abnN: sp\.abnN, normN: sp\.normN/.test(js), '17 页面用分拣后的顺序与计数');
L.ok(/normOpen: this\.data\.normOpen \|\| !hit\.abnK/.test(js), '18 通知定位到折叠里的正常单：先展开，不漏');
const lg = L.src('miniprogram/pages/planapprove/logic.js');
L.ok(lg.indexOf("require('../../utils/abnflag.js')") > 0, '19 槽内模块生成物同步');
const wxss = L.src('miniprogram/components/pg-approve/index.wxss');
// 2026-10-25 审核合 q112land：问112-L01 把异常分组外框 .abn-g 拿掉（标题同行靠左），元素不在了降级帧随之删；改为要求 wxml 不再有 abn-g，其余四条 .lite 照钉
L.ok(!/abn-g[ "]/.test(wx) && /\.lite \.abn-fold\{/.test(wxss) && /\.lite \.abn-tg[,{]/.test(wxss) && /\.lite \.abn-tg\.wn[,{]/.test(wxss) && /\.lite \.abn-one\{/.test(wxss), '20 降级帧 .lite 落了');
const w433 = wxss.split('问088 L433')[1] || '';
const seg = w433.split('问112-L04')[0] + (w433.split('问1044（问1024e b5')[1] || '').split('问1015／问1018')[0];   // 只看 L433 块、紧随的 问112-L01，以及问1044 重写异常折叠行／标签的那一块；其余单追加的样式各有各的演练
const sp4 = (seg.match(/(?:^|[;{\s])(?:margin|padding|height|min-height|gap|margin-top|margin-left)\s*:[^;}]*/g) || []).join(' ');
const rpx = sp4.match(/(\d+)rpx/g) || [];
L.ok(rpx.length >= 10 && rpx.every(x => parseInt(x, 10) % 8 === 0), '21 L433 间距与高度（margin/padding/height）rpx 取 8 的倍数：' + rpx.length + ' 处');
L.ok(/\.abn-fold,\.abn-one\{[^}]*min-height:96rpx/.test(seg) && /\.abn-lb\{[^}]*min-height:88rpx/.test(seg), '22 可点处热区 ≥88rpx');
L.done(__filename, { unpaid: 1, loss: 1, qtyx: 1, hook: 1, page: 1, locate: 1 });
