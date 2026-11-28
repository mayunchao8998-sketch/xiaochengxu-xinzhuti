// d1769 · 2026-10-11 审核复核补漏：盘螺过磅吨守卫在多车单上比错车。
//   修前（cc56ab9c 实跑）：①整单确认只拿第一辆车的过磅吨去比整单的数——填对的两车合计 37.5 被拒，填只有一辆车的 19.5 反而通过，实出库少记 18 吨；
//   ②指定的车没有过磅记录时回退成「全部车」——给 B 车传盖章单，填 B 车真数被拒，填 A 车的过磅吨反而通过。
//   修后：整单确认和整单过磅合计比；多车单逐车上传只和那辆车自己的过磅比，那辆车没过磅就不卡（仓库岗未提交照旧）；单车单照旧整单比。
//   下面 T2、T3、T4 在修前代码上是红的（已实跑）。仓库岗接口与页面零改动。
require('./clock_after_launch');
const { load, S, as } = require('./load');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const COIL = '盘螺Φ6', REB = 'Φ16×9000', A = '晋A12345', B = '晋B67890';
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const api = load('cloudfunctions/api/index.js');
const call = (w, ev) => { as(w); return api.main(ev); };
function seed(rowTrucks, single) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }, { _id: 'w', _openid: 'o-w', name: '库房', role: 'wenxi', status: 'active', phoneVerified: true }];
  const t = rowTrucks ? (x => x) : (() => undefined);
  const items = [{ spec: COIL, weight: 20, pieces: 0, truck: t(A), salePrice: 3300 }, { spec: REB, weight: 20, pieces: 10, truck: t(A), salePrice: 3300 }];
  if (!single) items.push({ spec: COIL, weight: 20, pieces: 0, truck: t(B), salePrice: 3300 }, { spec: REB, weight: 20, pieces: 10, truck: t(B), salePrice: 3300 });
  S.orders = [{ _id: 'O1', mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: 'pending', wbRequired: true, date: '2026-09-24', code: 'SJTH-1', party: '客户', truck: single ? A : A + ' ' + B, totalWeight: single ? 40 : 80, items: items, logs: [] }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const weigh = (truck, w) => call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'O1', truck: truck, pieces: [{ spec: REB, pieces: 10 }], weights: [{ spec: COIL, weight: w }], _fv: 2 }, FILES));
const confirm = (coil, reb, pcs) => call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: COIL, weight: coil }, { spec: REB, weight: reb, pieces: pcs }] });
const upload = (truck, coil) => call('o-k', { action: 'uploadWarehouseBill', id: 'O1', truck: truck, files: ['cloud://x'], rows: [{ spec: COIL, weight: coil, pieces: 0 }, { spec: REB, weight: 20, pieces: 10 }] });
const coilSum = () => Number(S.orders[0].items.filter(i => i.spec === COIL).reduce((s, i) => s + i.weight, 0).toFixed(3));
const GUARD = /盘螺按过磅吨数/;
(async () => {
  console.log('\n【d1769】盘螺过磅吨守卫：多车单不比错车');
  let r;
  seed(true); await weigh(A, 19.5); await weigh(B, 18);
  r = await confirm(37.5, 40, 20);
  ok(!r.ok && /多车/.test(r.msg || '') && !GUARD.test(r.msg || ''), 'T1 行带车牌的两车单，整单确认填对的合计 → 提示逐车改，不是盘螺守卫（实得：' + r.msg + '）');
  seed(false); await weigh(A, 19.5); await weigh(B, 18);
  r = await confirm(37.5, 38, 19);
  ok(r.ok && coilSum() === 37.5 && S.orders[0].wbConfirmed === true, 'T2 行不带车牌的两车单，盘螺填两车过磅合计 37.5 → 通过，单上盘螺合计 37.5（实得 ' + JSON.stringify([r.ok, r.msg, coilSum()]) + '）');
  seed(false); await weigh(A, 19.5); await weigh(B, 18);
  r = await confirm(19.5, 38, 19);
  ok(!r.ok && GUARD.test(r.msg || '') && coilSum() === 37.5 && !S.orders[0].wbConfirmed, 'T3 同样的单，盘螺只填一辆车的 19.5 → 被守卫拒，单上仍是 37.5（实得 ' + JSON.stringify([r.ok, r.msg, coilSum()]) + '）');
  seed(true); await weigh(A, 19.5);
  r = await upload(B, 18);
  ok(r.ok, 'T4 只有 A 车过磅，库管给 B 车传盖章单填 B 车的 18 → 通过，不拿 A 车的数卡（实得 ' + JSON.stringify([r.ok, r.msg]) + '）');
  seed(true); await weigh(A, 19.5);
  r = await upload(A, 18);
  ok(!r.ok && GUARD.test(r.msg || ''), 'T5 A 车已过磅 19.5，库管给 A 车填 18 → 被守卫拒（实得 ' + JSON.stringify([r.ok, r.msg]) + '）');
  r = await upload(A, 19.5);
  ok(r.ok, 'T5b A 车照过磅吨 19.5 填 → 通过（实得 ' + JSON.stringify([r.ok, r.msg]) + '）');
  seed(true, true); await weigh(A, 19.5);
  r = await upload('', 18);
  ok(!r.ok && GUARD.test(r.msg || ''), 'T6 单车单已过磅，上传时不带车牌改成 18 → 仍被守卫拒，单车单不漏（实得 ' + JSON.stringify([r.ok, r.msg]) + '）');
  r = await confirm(18, 20, 10);
  ok(!r.ok && GUARD.test(r.msg || ''), 'T6b 单车单整单确认改成 18 → 被守卫拒（实得 ' + JSON.stringify([r.ok, r.msg]) + '）');
  r = await confirm(19.5, 20, 10);
  ok(r.ok && coilSum() === 19.5, 'T6c 单车单照过磅吨确认 → 通过（实得 ' + JSON.stringify([r.ok, r.msg, coilSum()]) + '）');
  console.log('\n' + (bad ? '❌ 失败 ' + bad + ' 条' : '✅ d1769 全过 ' + n + ' 条'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
