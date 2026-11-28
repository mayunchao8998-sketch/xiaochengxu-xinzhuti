'use strict';
// d758 · 出提货单结果未明（函数被平台硬杀 / 建到一半）：出单中照算占用不超卖、卡住超 10 分钟放回已锁、
// 已回填单号只清标记不双扣（wkc 2026-10-05）。断言用 d508 原样（甲～丁），本条只加变异反证
const MUT = require('./d750_mut').arm({
  issuingNotOcc: [['cloudfunctions/api/stockagg.js', "      _.and([{ issuing: true }, { status: _.in(['pending', 'approved']) }, _.or([{ orderId: _.exists(false) }, { orderId: '' }, { orderId: null }])])\n", "      { status: '__none__' }\n"]],   // 出单中不算占用
  sweepNoBack: [['cloudfunctions/api/index.js', "    const back = { status: 'locked', lockMode: true, issuing: false,\n", "    const back = { issuingSweptAt: now,\n"]],   // 兜底扫不放回已锁
  sweepNoClear: [['cloudfunctions/api/index.js', "where({ _id: p._id, issuing: true, orderId: p.orderId }).update({ data: { rev: _.inc(1), issuing: false } })", "where({ _id: p._id, issuing: true, orderId: p.orderId }).update({ data: { rev: _.inc(1) } })"]]   // 已有单号不清标记
});
if (MUT) console.log('（变异 ' + MUT + '）');
process.on('exit', c => { console.log(c ? '\nd758 有不对（d508 断言红' + (MUT ? '，变异 ' + MUT : '') + '）' : '\nd758 全过' + (MUT ? '（变异 ' + MUT + '）' : '')); });
require('./d508_issuing_converge');
