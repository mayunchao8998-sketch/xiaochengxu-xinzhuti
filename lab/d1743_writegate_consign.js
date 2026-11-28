// d1743 · 2026-10-10 T 路（Codex 终审 P1-2）：新寄存（单位寄存货）在全停下零写入；关 newGate 不等于全停
require('./d1740_common');   // 本克隆缺 xlsx-js-style，先装空壳
const C = require('./v15chain');
const { S, ok, call, seed, finish, UNIT, snap } = C;
let n = 0; const rq = () => 'FAKE-d1743-' + (++n) + '-000000000000000000';
const SPEC = 'Φ18×9000';
const base = { unit: UNIT, date: '2026-10-10', driver: 'FAKE_司机', driverPhone: '', truck: '晋A12345' };
const ev = () => Object.assign({ action: 'submitUnitIn', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base);
const M = '系统维护中，稍后再试';
const full = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && k !== 'switches').sort().map(k => [k, S[k]]), (k, v) => k === 'seenYm' ? undefined : v);
(async () => {
  console.log('\n【d1743】新寄存与停写闸');
  const run = async (sw, who) => { seed(s => { s.unit_stock_bal = []; s.unit_stock_ledger = []; }); await call('FAKE_sales', { action: 'me' }); S.switches = sw; const b = full(); const r = await call(who || 'FAKE_sales', ev()); return { r, same: full() === b }; };
  let x = await run([]);
  ok(x.r.ok && !x.same, '开着：submitUnitIn 真写进一张寄存入库单（' + (x.r.ok ? 'ok' : x.r.msg) + '）');
  x = await run([{ _id: 'entry', paused: true }]);
  ok(!x.r.ok && x.r.msg === M && x.same, '全停：submitUnitIn 回「' + M + '」，寄存单、编号、reqId、日志一字不动');
  x = await run([{ _id: 'entry', pause: { submitUnitIn: true } }]);
  ok(!x.r.ok && x.r.msg === M && x.same, '按动作停：submitUnitIn 同样零副作用');
  x = await run([{ _id: 'entry', pause: { submitUnitOut: true } }]);
  ok(x.r.ok, '停的是别的动作：submitUnitIn 照常');
  x = await run([{ _id: 'newGate', open: false }]);
  ok(x.r.ok && !x.same, '只关 newGate：submitUnitIn 照常写（newGate 不是全停）');
  x = await run([{ _id: 'newGate', open: false }, { _id: 'entry', paused: true }]);
  ok(!x.r.ok && x.r.msg === M && x.same, '关 newGate 且全停：停');
  seed(s => { s.unit_stock_bal = []; s.unit_stock_ledger = []; }); S.switches = [{ _id: 'entry', paused: true }];
  const q = await call('FAKE_sales', { action: 'qUnitStockDoc', id: 'none' });
  ok(!(q && q.msg === M), '全停下：寄存单查询（读）不被拦');
  finish('d1743');
})().catch(e => { console.error(e); process.exit(2); });
