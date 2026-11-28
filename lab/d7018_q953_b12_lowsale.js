// d7018 问953-B12 getLowSales 批量卖低了：一段时间里成交价低于当日指导价（建龙价）的出库单清单；只比价；只给两类领导和运维。
// 反证：撤掉岗位闸、撤掉「低于」判断（连不低的也列）、撤掉日期窗口、撤掉无指导价的单独计数，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/lowsale.js', "const ROLES = ['boss', 'admin'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest', 'purchase'];"],
  low: ['cloudfunctions/ai/lowsale.js', "if (sale < guide) rows.push", "if (sale <= guide + 99999) rows.push"],
  span: ['cloudfunctions/ai/lowsale.js', "if (d < sp.a || d > sp.b) return;", ""],
  noguide: ['cloudfunctions/ai/lowsale.js', "if (!(guide > 0)) { noGuide++; return; }", "if (!(guide > 0)) { return; }"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const R = require('../cloudfunctions/ai/lowsale.js');
const S = 'Φ18×9000', S2 = 'Φ25×9000';
const price = (date, dia, mill) => ({ date, category: '螺纹钢', diameter: dia, mill, spread: 103 });
const prices = [price('2026-10-09', 18, 3500)];   // Φ25 没有指导价
const out = (code, date, spec, w, p, c) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, customerName: c || '甲客', items: [{ spec, weight: w, salePrice: p, saleAmount: w * p }] });
const docs = [
  out('O-LOW', '2026-11-05', S, 100, 3400),          // 低 100 元
  out('O-LOW2', '2026-11-06', S, 50, 3480, '乙客'),   // 低 20 元
  out('O-EQ', '2026-11-07', S, 80, 3500),            // 持平，不算
  out('O-HI', '2026-11-08', S, 80, 3600),            // 高于，不算
  out('O-OLD', '2026-09-20', S, 100, 3000),          // 窗口外
  out('O-NG', '2026-11-09', S2, 30, 3000),           // 没有指导价
  Object.assign(out('O-VOID', '2026-11-10', S, 100, 3000), { voided: true })
];
const env = { orders: async () => docs, prices: async () => prices };
(async () => {
  const q = (me, a, e) => R.answer(me, a || {}, '2026-11-12', e || env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await q(boss, { start: '2026-11-01', end: '2026-11-12' });
  const d = r.data || {};
  L.ok(d.n === 2 && d.scanned === 5 && d.noGuide === 1, '1 5 行可比、2 行低、1 行无指导价：' + r.text + JSON.stringify([d.n, d.scanned, d.noGuide]));
  L.ok(d.rows && d.rows[0].code === 'O-LOW' && d.rows[0].gap === 100 && d.rows[1].code === 'O-LOW2' && d.rows[1].gap === 20, '2 按少收金额从大到小，低多少对：' + JSON.stringify((d.rows || []).map(x => [x.code, x.gap])));
  L.ok(d.tons === 150 && d.loss === 11000, '3 合计 150 吨、少收 100×100+50×20＝11000：' + JSON.stringify([d.tons, d.loss]));
  L.ok(!(d.rows || []).some(x => x.code === 'O-EQ' || x.code === 'O-HI' || x.code === 'O-VOID' || x.code === 'O-OLD'), '4 持平、高于、作废、窗口外都不列');
  L.ok(/另有 1 行当天查不到指导价/.test(r.text) && /只比价/.test(r.text), '5 文字交代没比的行和只比价：' + r.text);
  L.ok(r.table.length === 2 && r.table[0]['低于指导价（元/吨）'] === '100.00' && r.table[0].单号 === 'O-LOW', '6 数格列齐、金额两位小数');
  const sp = await q(boss, { start: '2026-11-01', end: '2026-11-12', spec: S2 });
  L.ok(sp.data.n === 0 && sp.data.noGuide === 1, '7 限规格：Φ25 无指导价，不编：' + sp.text);
  const none = await q(boss, { start: '2026-11-07', end: '2026-11-08' });
  L.ok(none.data.n === 0 && /没有成交价低于当日指导价/.test(none.text), '8 无卖低的如实说');
  const adm = await q({ role: 'admin', name: '运' }, { start: '2026-11-01', end: '2026-11-12' });
  L.ok(adm.data && adm.data.n === 2, '9 运维可用');
  for (const me of [{ role: 'sales', name: 'x' }, { role: 'keeper', name: 'x' }, { role: 'guest' }, { role: 'purchase', name: 'x' }, { role: 'boss', name: '分', orgUnit: '某分公司' }]) {
    const x = await q(me, { start: '2026-11-01', end: '2026-11-12' });
    L.ok(x.refused === true && !x.data, '10 ' + me.role + (me.orgUnit && me.orgUnit !== '公司领导' ? '（分公司）' : '') + ' 被拒');
  }
  const tool = A.TOOLS.getLowSales, KW = require('../cloudfunctions/ai/toolsel.js').KW.getLowSales;
  L.ok(tool && tool.intent === 'lowSale' && /只比价不含成本/.test(tool.description) && ['哪几单卖得比指导价低', '有没有价格卖低了的', '有无卖低了'].every(x => KW.test(x)), '11 工具描述与选工具词');
  L.done(__filename, { gate: 1, low: 1, span: 1, noguide: 1 });
})();
