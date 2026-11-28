// -*- coding: utf-8 -*-
// d4919 · 问354 口径句「有需要才出」：被排除的东西（寄存货、作废单、未来单）真会改变这一次回答的数，才补那一项；
//   和本次工具实际用的过滤条件（规格、客户、时间段）不相干就一句不出；用户问到寄存货／作废／「含不含」时照常答。
//   ① 本规格、本客户、本时间段里没有被排除的东西 → 不出
//   ② 本规格有寄存货 → 只出「只算山晋国贸这本账」（不带未来单）
//   ③ 时间段外的作废单 → 不出；时间段内的 → 出
//   ④ 问「含只算山晋国贸这本账」→ 照答（别的规格有寄存货也说）
// 撤修反证：判断改回全量 orders，①③必红
const K = require('./d1950_common');
const { U, ok, S } = K;
const tailOf = t => String(t || '').split('\n').pop();
const mkIn = (id, spec, day, extra) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: K.sh(day), party: '建龙供应商甲', createTime: new Date(), totalWeight: 100, totalPieces: 100, settleStatus: 'settled',
  items: [{ spec, weight: 100, pieces: 100, settled: true, costPrice: 3000, costAmount: 300000 }] }, extra || {});
const OTHER = 'Φ25×9000';
async function suite(tag, rep) {
  const L = async (who, calls, q, add) => { const ai = K.mkFake(calls, rep.ai); K.seed(); if (add) add(); K.as(U[who]._openid); const named = Array.from(new Set(ai.__calls || [])).filter(n => String(q || '问一下').indexOf(n) < 0); const r = await ai.main({ action: 'assistant', question: (q || '问一下') + (named.length ? ' ' + named.join(' ') : '') }); return r.data || {}; };
  const F = { from: K.sh(-30), to: K.today };
  const voidOut = (id, day) => () => S.orders.push(Object.assign({}, S.orders.find(o => o._id === 'o1'), { _id: id, code: 'TH-' + id, voided: true, date: K.sh(day) }));
  // ① 本规格没有被排除的东西：别的规格有寄存货、未来单、别的客户有作废单，都与本次无关
  const a = await L('b', [['getStock', { spec: K.SPEC }]], '库存', () => { S.orders.push(mkIn('cs9', OTHER, -2, { stockOwner: 'FAKE_寄存方' })); S.orders.push(mkIn('fu9', OTHER, 5)); });
  ok('1a', !/只算山晋国贸这本账|不含未来单/.test(a.text || ''), tag + '1a 别的规格有寄存货、未来单，本规格库存不出：末句「' + tailOf(a.text) + '」');
  const b = await L('s', [['getOutbound', Object.assign({ party: '客户甲' }, F)]], '出库', () => S.orders.push(Object.assign({}, S.orders.find(o => o._id === 'o1'), { _id: 'vx1', code: 'TH-VX1', voided: true, party: '客户乙', customerName: '客户乙' })));
  ok('1b', !/不含已作废单|只算山晋国贸这本账/.test(b.text || ''), tag + '1b 别的客户有作废单，本客户出库不出：末句「' + tailOf(b.text) + '」');
  // ② 本规格有寄存货：只出「只算山晋国贸这本账」
  const c = await L('b', [['getStock', { spec: K.SPEC }]], '库存', () => { S.orders.push(mkIn('cs1', K.SPEC, -2, { stockOwner: 'FAKE_寄存方' })); S.orders.push(mkIn('fu8', OTHER, 5)); });
  ok('2', tailOf(c.text) === '只算山晋国贸这本账', tag + '2 本规格有寄存货、未来单是别的规格：末句「' + tailOf(c.text) + '」');
  // ③ 时间段外的作废单不出；段内的出
  const d = await L('s', [['getOutbound', Object.assign({ party: '客户甲' }, F)]], '出库', voidOut('vo60', -60));
  ok('3a', !/不含已作废单/.test(d.text || ''), tag + '3a 时间段外（60 天前）的作废单不出：末句「' + tailOf(d.text) + '」');
  const e = await L('s', [['getOutbound', Object.assign({ party: '客户甲' }, F)]], '出库', voidOut('vo2', -2));
  ok('3b', tailOf(e.text) === '不含已作废单', tag + '3b 段内的作废单照出：末句「' + tailOf(e.text) + '」');
  // ④ 问到「含只算山晋国贸这本账」：不收窄，照答
  const f = await L('b', [['getStock', { spec: K.SPEC }]], '本规格库存含只算山晋国贸这本账', () => S.orders.push(mkIn('cs9', OTHER, -2, { stockOwner: 'FAKE_寄存方' })));
  ok('4', /只算山晋国贸这本账/.test(tailOf(f.text)), tag + '4 问「含只算山晋国贸这本账」照答：末句「' + tailOf(f.text) + '」');
}
(async () => {
  console.log('\n【d4919】问354 口径句有需要才出');
  await suite('', {});
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('判断改回全量 orders', async () => { await suite('', { ai: [{ from: 'me, today(), Object.assign({}, lastOut.args || {}', to: 'me, today(), void 0 && Object.assign({}, lastOut.args || {}' }] }); });
  K.done('d4919');
})();
