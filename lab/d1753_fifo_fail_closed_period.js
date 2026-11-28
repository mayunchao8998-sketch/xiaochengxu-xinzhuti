// d1753 · 2026-10-11 终审复核 P1-X2（甲）：期间指标先进先出失败关闭，不再静默改口径。
// Codex 复现：9 月入 10 吨@3000、出 5 吨@3500，再有一张 9 月孤儿更正（找不到原单）；查 09-30 截止。
//   旧：退回并回原单口径，得 sale 17500／cost 15000／gross 2500／outW 4，且仍带 CORR_ORPHAN；再加一张 10-03 对正常原单的 −1 吨更正，同一个 09-30 查询变成 14000／12000／2000。
//   新：booking 不可靠或来源有 issues → periodKpi 返回 ready:false＋code FIFO_NOT_READY＋missing FIFO_SOURCE_INVALID（与周报同判据），销售额／成本／毛利／毛利率等钱字段 null（不是 0），basis 只会是 booking；
//       物理结存（期初、期末、平均库存）独立可靠，照给；仅加截止日之后的单据，截止期结果不变；四份 kpi.js 镜像输出逐字相同；周报同样 FIFO_NOT_READY。
// 撤修反证：把 miniprogram/utils/kpi.js（及三份镜像）换回基线 155b4ed3 的版本，本演练必须红；换回修复版再绿。
const assert = require('assert');
require('./load');
const K = require('../miniprogram/utils/kpi.js'), KA = require('../cloudfunctions/api/kpi.js'), KI = require('../cloudfunctions/ai/kpi.js'), KM = require('../cloudfunctions/dailyExportMail/kpi.js');
const W = require('../cloudfunctions/api/weeklyreport.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ16×9000';
const row = (id, date, mode, w, amount, target, extra) => Object.assign({ _id: id, code: id, date, mode, wxStatus: (mode === 'out' ? 'done' : undefined),  voided: false, correctsCode: target, items: [{ spec: SP, weight: w, costPrice: 3000, costAmount: mode === 'in' ? w * 3000 : 0, settled: true, salePrice: 3500, saleAmount: amount }] }, extra || {});
const src = rows => ({ rows, complete: true, stable: true });
const MONEY = ['sale', 'cost', 'gross', 'rate', 'gSale', 'pendSale', 'outSale', 'outCost', 'directSale', 'directCost', 'outW', 'directW', 'noAvgW', 'turns', 'turnDays'];
const weekly = (rows, a, b) => W.build({ sources: { orders: src(rows), prices: src([]), plans: src([]), users: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 200000 }]) }, today: b, asOfMs: Date.parse(b + 'T08:00:00+08:00'), period: { kind: 'custom', start: a, end: b } });

console.log('\n【d1753】先进先出失败关闭：期间指标');
const good = [row('I', '2026-09-01', 'in', 10, 0), row('O', '2026-09-02', 'out', 5, 17500)];
const orphan = good.concat([row('ORPHAN', '2026-09-03', 'out', -1, -3500, 'MISSING')]);
const later = orphan.concat([row('RET', '2026-10-03', 'out', -1, -3500, 'O')]);

console.log('\n── ① Codex 复现：孤儿更正 + 10-03 更正，09-30 截止 ──');
const all = [K, KA, KI, KM];
const one = {};
[['孤儿', orphan], ['孤儿+10-03 更正', later]].forEach(function (c) {
  const k = K.periodKpi(c[1], [], '2026-09-01', '2026-09-30');
  one[c[0]] = k;
  ok(k.ready === false && k.code === 'FIFO_NOT_READY' && Array.isArray(k.missing) && k.missing.indexOf('FIFO_SOURCE_INVALID') >= 0, c[0] + '：ready:false＋FIFO_NOT_READY＋FIFO_SOURCE_INVALID（实得 ' + [k.ready, k.code, (k.missing || []).join(',')].join('/') + '）');
  ok(MONEY.every(function (f) { return k[f] === null; }), c[0] + '：销售额、成本、毛利、毛利率、出库吨等全是 null，不是 0、不是旧口径的 17500／15000／2500（实得 sale=' + k.sale + ' cost=' + k.cost + ' gross=' + k.gross + ' outW=' + k.outW + '）');
  ok(k.basis === 'booking', c[0] + '：basis 只有 booking（实得 ' + k.basis + '）');
  ok(typeof k.beginW === 'number' && typeof k.endW === 'number' && typeof k.avgStock === 'number', c[0] + '：物理期初／期末／平均库存照给（' + [k.beginW, k.endW, k.avgStock].join('/') + '）');
  const f = K.fifoPeriod(c[1], [], '2026-09-30');
  ok(f.ready === false && f.R === null && f.code === 'FIFO_NOT_READY', c[0] + '：fifoPeriod 不返回引擎结果 R（不再拿默认合并路径顶）');
  all.forEach(function (M, i) { try { assert.deepStrictEqual(M.periodKpi(c[1], [], '2026-09-01', '2026-09-30'), k); } catch (e) { ok(false, c[0] + '：镜像 ' + i + ' 与正本输出不同'); } });
  const w = weekly(c[1], '2026-09-01', '2026-09-30');
  ok(w.ready === false && /FIFO_NOT_READY/.test(JSON.stringify(w)), c[0] + '：周报同判据 FIFO_NOT_READY（与期间指标一致）');
});
ok(JSON.stringify(one['孤儿']) === JSON.stringify(one['孤儿+10-03 更正']), '仅加 10-03 的单据，09-30 截止的结果不变（都是同一个待核状态）');

console.log('\n── ② 截止日之后只加单据，截止期结果不变（正常数据）──');
const k0 = K.periodKpi(good, [], '2026-09-01', '2026-09-30');
const k1 = K.periodKpi(good.concat([row('RET2', '2026-10-03', 'out', -1, -3500, 'O')]), [], '2026-09-01', '2026-09-30');
ok(k0.ready !== false && k0.sale === 17500 && k0.cost === 15000 && k0.gross === 2500 && k0.outW === 5, '基线：9 月 17500／15000／2500／5 吨（实得 ' + [k0.sale, k0.cost, k0.gross, k0.outW].join('/') + '）');
ok(JSON.stringify(k0) === JSON.stringify(k1), '加一张 10-03 对正常原单的 −1 吨更正，09-30 截止的结果逐字不变');
const k2 = K.periodKpi(good.concat([row('X2', '2026-10-04', 'out', -1, -3500, 'NOPE')]), [], '2026-09-01', '2026-09-30');
ok(JSON.stringify(k0) === JSON.stringify(k2), '截止日之后才出现的孤儿更正，不波及 09-30 截止的 9 月数字');

console.log('\n── ③ 其他来源有误输入同样失败关闭 ──');
const noCode = good.map(function (o, i) { return i === 1 ? Object.assign({}, o, { code: undefined }) : o; });
const negIn = good.concat([row('NEGIN', '2026-09-04', 'in', -8, 0)]);
const cross = good.concat([row('XS', '2026-09-05', 'out', -1, -3500, 'O', { orgUnit: '电商分公司' })]);
[['缺单号', noCode], ['负入库吃掉已出库的层', negIn], ['跨单位更正', cross]].forEach(function (c) {
  const R = require('../shared/fifo.js').fifoBuild(c[1], function () { return { amount: 0, priced: true, settled: true }; }, { attribution: 'booking', asOf: '2026-09-30' });
  const k = K.periodKpi(c[1], [], '2026-09-01', '2026-09-30');
  if (R.ready === false || (R.issues && R.issues.length)) ok(k.ready === false && k.sale === null && k.gross === null, c[0] + '：引擎 issues=' + JSON.stringify((R.issues || []).map(function (x) { return x.code; })) + ' → 期间指标 ready:false、钱 null');
  else ok(true, c[0] + '：本引擎未判来源有误（issues 空），按正常路径出数（' + k.sale + '）——仅记录，不作失败关闭断言');
});

console.log('\n── ④ 正常路径输出不新增键 ──');
ok(Object.keys(k0).indexOf('ready') < 0 && Object.keys(k0).indexOf('code') < 0 && Object.keys(k0).indexOf('missing') < 0 && k0.basis === 'booking', '正常 booking：输出里没有 ready／code／missing 键，basis=booking（与改前逐字一致）');

console.log(bad ? '\n❌ d1753 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d1753 全部通过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
