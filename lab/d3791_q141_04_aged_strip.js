// -*- coding: utf-8 -*-
// d3791 问141-04：库存页「库龄压货」条（J05，最老一批在库 > 60 天，严格大于）。
//   服务端 qLeadStrip(page=inventory)：只给公司领导／运维；贸易分公司以外的单位领导、业务经理、客户一律拒。
//   反证：把 60 天界改成「≥」、去掉岗位闸，断言必须变红。
const C = require('./q141_lead_common');
const K = C.counter(); const ok2 = K.ok;
const run = async opts => {
  const api = C.load('cloudfunctions/api/index.js', opts), o = {};
  C.seed([C.IN('A', C.ago(60), 40, 3600)]); o.d60 = C.ids(await C.strips(api, 'o-b', 'inventory'));
  C.seed([C.IN('A', C.ago(61), 40, 3600)]); o.d61 = await C.strips(api, 'o-b', 'inventory');
  o.adm = C.ids(await C.strips(api, 'o-a', 'inventory'));
  o.unit = await C.strips(api, 'o-be', 'inventory'); o.sales = await C.strips(api, 'o-s', 'inventory'); o.guest = await C.strips(api, 'o-g', 'inventory');
  C.seed([C.IN('A', C.ago(61), 40, 3600), C.IN('B', C.ago(5), 20, 3600)]); o.young = C.ids(await C.strips(api, 'o-b', 'inventory'));
  return o;
};
(async () => {
  const R = await run(); const s = C.strip(R.d61, '141-04');
  ok2(!/141-04/.test(R.d60), '库龄 60 天整：不触发（严格大于 60）');
  ok2(!!s && s.rule === 'J05' && s.page === 'inventory' && s.tone === 'rd' && s.ai === true, '库龄 61 天：触发，规则 J05、红调、AI 标记（' + (s && s.title) + '）');
  ok2(!!s && C.cellsTxt(s) === '库龄（天）:61|在库货值（万元）:14.400|资金成本（元）:' + s.cells[2].n && s.cells[0].l === '库龄（天）', '数格标签带单位、万元 3 位：' + C.cellsTxt(s));
  ok2(/^\d{1,3}(,\d{3})*\.\d{2}$/.test(s ? s.cells[2].n : ''), '资金成本（元）两位小数加千分位：' + (s && s.cells[2].n));
  ok2(/141-04/.test(R.adm), '运维：同样给');
  ok2(R.unit.ok === false && R.sales.ok === false && R.guest.ok === false, '分公司领导、业务经理、客户：一律拒（' + [R.unit.ok, R.sales.ok, R.guest.ok].join('/') + '）');
  ok2(/141-04/.test(R.young), '有新批次也有老批次：条仍指向最老那批');
  console.log('— 反证');
  const AIW = C.load('cloudfunctions/api/aiwatch.js');
  const pool = { specs: { k: { layers: [{ dayNo: 100, leftMilli: 1000, date: '2026-01-01' }] } } };
  const strict = AIW.agedSpecs(pool, 160, {}).length === 0 && AIW.agedSpecs(pool, 161, {}).length === 1;
  ok2(strict, '库龄界在 agedSpecs：160 不出、161 才出（本条复用此界，不另写 60）');
  const LS = C.load('cloudfunctions/api/leadstrip.js', { replace: [{ from: 'return [agedItem(hit[0], hit.length - 1)];', to: 'return [];' }] });
  const pool2 = { specs: { k: { layers: [{ dayNo: 1, leftMilli: 1000, leftFen: 100, date: '2026-01-01' }] } } };
  const real = C.load('cloudfunctions/api/leadstrip.js').aged(pool2, 100, {}).length === 1;
  ok2(real && LS.aged(pool2, 100, {}).length === 0, '反证 M1：把 141-04 条输出改成空，真本断言（有条）红');
  const M2 = await run({ replace: [{ from: 'const pg = e && e.page === \'prices\' ? \'prices\' : \'inventory\';', to: 'const pg = e && e.page === \'prices\' ? \'prices\' : \'inventory\'; return done({ strips: await leadStripsFor(Object.assign({}, me, { role: \'boss\', orgUnit: \'公司领导\' }), [pg]) });' }] });
  ok2(M2.unit.ok === true, '反证 M2：岗位闸绕开后，分公司领导就拿到条（「一律拒」断言变红）');
  K.end('d3791');
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
