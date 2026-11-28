// -*- coding: utf-8 -*-
// d3792 问141-05：库存页「滞销」条（G17，某规格连续 ≥ 门槛天没出货，门槛 cfg.slowDays 默认 20、可调）。
//   反证：把 ≥ 改成 >、去掉可调配置，断言必须变红。
const C = require('./q141_lead_common');
const K = C.counter(), ok = K.ok;
const run = async opts => {
  const api = C.load('cloudfunctions/api/index.js', opts), o = {};
  const at = async (idle, remind) => { C.seed([C.IN('A', C.ago(40), 40, 3000), C.OUT('O1', C.ago(idle), 5)], [C.PRICE(C.ago(1), 103, 3400)], remind); return await C.strips(api, 'o-b', 'inventory'); };
  o.i19 = await at(19); o.i20 = await at(20); o.i25 = await at(25);
  o.cfg30 = await at(25, { slowDays: 30 }); o.cfg30b = await at(30, { slowDays: 30 });
  C.seed([C.IN('A', C.ago(40), 40, 3000)], [C.PRICE(C.ago(1), 103, 3400)]); o.noOut = await C.strips(api, 'o-b', 'inventory');
  o.unitR = await C.strips(api, 'o-be', 'inventory'); o.salesR = await C.strips(api, 'o-s', 'inventory');
  return o;
};
(async () => {
  const R = await run(), s = C.strip(R.i25, '141-05');
  ok(!C.strip(R.i19, '141-05'), '没出货 19 天：不出条');
  ok(!!C.strip(R.i20, '141-05'), '没出货 20 天（恰到门槛）：出条（≥ 门槛）');
  ok(!!s && s.rule === 'G17' && s.tone === '' && s.ai === true && s.tight === true && /25 天没出货/.test(s.title), '25 天：规则 G17、AI 标记、四格不折行（' + (s && s.title) + '）');
  ok(!!s && C.cellsTxt(s) === '没出货（天）:25|在库（吨）:' + s.cells[1].n + '|占资金（万元）:' + s.cells[2].n + '|门槛（天）:20', '四数格标签带单位：' + C.cellsTxt(s));
  ok(!!s && /^\d+\.\d{3}$/.test(s.cells[1].n) && /^\d+\.\d{3}$/.test(s.cells[2].n), '吨、万元 3 位小数：' + (s && s.cells[1].n + '／' + s.cells[2].n));
  ok(!C.strip(R.cfg30, '141-05') && !!C.strip(R.cfg30b, '141-05'), '门槛调成 30：25 天不出、30 天出（cfg.slowDays 可调）');
  ok(!C.strip(R.noOut, '141-05'), '该规格从无出库日：整条不给，不编');
  ok(R.unitR.ok === false && R.salesR.ok === false, '分公司领导、业务经理：拒');
  console.log('— 反证');
  const LS = C.load('cloudfunctions/api/leadstrip.js'), RSm = C.load('cloudfunctions/api/remind_stock.js', { replace: [{ from: 'if (idle < c.slowDays) return;', to: 'if (idle <= c.slowDays) return;' }] });
  const inp = { todayNo: 100, lastOutDay: { k: 80 }, specs: [{ specKey: 'k', markFen: null, layers: [{ leftMilli: 1000, leftFen: 100 }] }] };
  const real = C.load('cloudfunctions/api/remind_stock.js').g17(inp, { slowDays: 20 }).items.length === 1;
  ok(real && RSm.g17(inp, { slowDays: 20 }).items.length === 0, '反证 M1：门槛判定改成 >，恰 20 天的断言变红');
  const M2 = await run({ replace: [{ from: 'cfg: RS.cfgFrom(raw)', to: 'cfg: RS.DEF' }] });
  ok(!!C.strip(M2.cfg30, '141-05'), '反证 M2：不读配置，门槛调成 30 后 25 天仍出条（可调断言变红）');
  K.end('d3792');
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
