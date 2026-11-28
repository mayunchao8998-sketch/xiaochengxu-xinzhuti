// d6461 · 问820 审核裁定三条规矩的数字断言（引擎＋看板＋经营报告＋导出＋日报＋AI），每条带反证：
//   一、盘螺磅差（门槛 1‰（问973 起；问936 为 1%，原 3‰），共用 speckey.COIL_TOL，基数＝该规格累计入库吨）
//      出>入、此前有入库：累计超出 ≤1% → 按最后一批进价计入毛利（COIL_EXCESS），不待核，只注明磅差；
//      超过 1% → 这一行超出的那部分待核（只缺的部分，不是整行）。无更早入库的盘螺仍待核。
//      Φ8 单 SJTH-TEST-008：入 70.280 吨@3202，出 27.445／35.315／5.880／2.355，待核 0.715 吨、10.17‰，已计 1.640 吨。
//   二、待核只算缺的那部分：已计＋待核＝整行（看板、周报、导出、日报、AI 五处都核）。
//   三、借货补还（非盘螺）：出库超出当时在库、之后有同规格入库 → 缺的部分由最早的后到一批补还，按该批进价计入毛利，该批可用量同减；
//      SJTH-202609-019（Φ12×9000，2.597 吨由 RK20260912-001 补还，价 3162）待核 0；之后没有入库的卖超仍待核。
//   四、库存页「同日待核」只标引擎真用了同日层的吨（Φ12×12000 的 4.688 不再误标）。
// 反证：内存里把磅差门槛放成 0、把借货关掉，对应断言必须变红（不改磁盘文件）。
const fs = require('fs'), path = require('path');
require('./clock_after_launch');
// 问1081：下面直接 require 云函数 export，它要 wx-server-sdk 和 xlsx-js-style；本克隆都没装，照 d6520_q839 同款：
//   ① require('./load') 装 wx-server-sdk 解析钩子（落到 lab/stubs 桩）；② xlsx-js-style 指到 lab/stubs 空壳（本演练只取 export 的 _t 纯函数，不走 xlsx 生成）
require('./load');
{ const M = require('module'), _res = M._resolveFilename;
  M._resolveFilename = function (r, ...a) { return r === 'xlsx-js-style' ? path.join(__dirname, 'stubs/xlsx-js-style.js') : _res.call(this, r, ...a); }; }
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.0051;

// 按源码加载一份引擎，可带内存里的改动（反证）
function loadFifo(mut) {
  const Module = require('module'), file = path.join(ROOT, 'shared/fifo.js');
  let src = fs.readFileSync(file, 'utf8');
  (mut || []).forEach(([a, b]) => { if (src.indexOf(a) < 0) throw Error('反证锚点没找到：' + a); src = src.split(a).join(b); });
  const m = { exports: {} }, fn = require('vm').runInThisContext(Module.wrap(src), { filename: file });
  fn.call(m.exports, m.exports, Module.createRequire(file), m, file, path.dirname(file));
  return m.exports;
}
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
const C8 = '盘螺Φ8', S12 = 'Φ12×9000';
const inn = (code, date, spec, w, p) => ({ _id: code, code, mode: 'in', date, items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const out = (code, date, spec, w, p) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, items: [{ spec, weight: w, salePrice: p, saleAmount: Math.round(w * p * 100) / 100 }] });
const find = (R, code) => R.outs.filter(x => x.code === code)[0];

// 引擎层全部断言；返回给反证用（F 可以是改过的引擎）
function engineSuite(F, tag, booking) {
  const opt = booking ? { attribution: 'booking' } : undefined;
  const B = os => F.fifoBuild(os, costOf, opt);
  // 一、Φ8 单
  const phi8 = B([inn('RK-8', '2026-09-01', C8, 70.28, 3202), out('SJTH-A', '2026-09-05', C8, 27.445, 3600), out('SJTH-B', '2026-09-10', C8, 35.315, 3600), out('SJTH-C', '2026-09-15', C8, 5.88, 3600), out('SJTH-TEST-008', '2026-09-20', C8, 2.355, 3600)]);
  const x8 = find(phi8, 'SJTH-TEST-008');
  // 问1166（问1184-03 改新口径）：磅差超出一律按最后一批进价计入，不再待核、不再显示磅差说明；账里仍记 COIL_EXCESS 0.715 吨
  ok(x8 && x8.pendMilli === 0 && x8.okMilli === 2355 && x8.allocs.some(a => a.kind === 'COIL_EXCESS' && a.milli === 715), tag + ' Φ8 单：待核 0、全部 2.355 吨已计，其中超出 0.715 吨记 COIL_EXCESS（实得 ' + (x8 && [x8.pendMilli, x8.okMilli]) + '）');
  const note8 = x8 && x8.allocs.map(a => F.coilAllocNote(a)).filter(Boolean).pop();
  ok(x8 && !note8, tag + ' Φ8 单不再出磅差注明（问1166，实得「' + note8 + '」）');
  ok(x8 && x8.okSaleFen + x8.pendSaleFen === Math.round(2.355 * 3600 * 100) && x8.pendSaleFen === 0, tag + ' Φ8 单已计＋待核收入＝整行 8478 元，待核收入 0');
  const d8 = F.coilDiffs(phi8)[0];
  ok(d8 && d8.pendMilli === 0 && d8.baseMilli === 70280 && d8.excessMilli === 715 && Math.abs(d8.permille - 10.17) < 0.005, tag + ' 磅差汇总：基数 70.280 吨、待核 0、超出 0.715（10.17‰）仍记账');
  // 一、未超 1%：注明磅差、不待核、按最后一批进价计入
  const w1 = B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 100.08, 3500)]), xw = find(w1, 'O-1');
  ok(xw.pendMilli === 0 && xw.okMilli === 100080 && xw.allocs.some(a => a.kind === 'COIL_EXCESS' && a.milli === 80), tag + ' 未超 1‰（0.80‰；问973 前为 100.2 吨、2.00‰ 在 1% 内）：不待核，超出 0.080 吨按最后一批进价计入（COIL_EXCESS）');
  ok(xw.okCogsFen === 100080 * 3000 / 1000 * 100 / 100 * 100 / 100 * 1 || Math.abs(xw.okCogsFen - 100.08 * 3000 * 100) <= 1, tag + ' 未超 1‰：成本 ＝ 100.08 吨 × 3000（实得 ' + xw.okCogsFen + ' 分）');
  ok(F.coilNote(F.coilDiffs(w1)[0]) === '' && F.coilDiffs(w1)[0].excessMilli === 80, tag + ' 未超 1‰：不再出磅差说明（问1166），超出 0.080 吨仍记账');
  // 边界（问973：容差 1‰；旧 1%＝101／101.01）：恰好 1‰ 仍算正常，刚过一点（1.01‰）超出的整段待核
  const e3 = find(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 100.1, 3500)]), 'O-1');
  ok(e3.pendMilli === 0, tag + ' 恰好 1.00‰ 不待核');
  const e31 = find(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 100.101, 3500)]), 'O-1');
  ok(e31.pendMilli === 0 && e31.okMilli === 100101 && e31.allocs.some(a => a.kind === 'COIL_EXCESS' && a.milli === 101), tag + ' 1.01‰：问1166 不再设门槛，超出的 0.101 吨照计 COIL_EXCESS、不待核（实得 ' + [e31.pendMilli, e31.okMilli] + '）');
  // 问973：原 Φ8 单（出 1.955，超出 0.315 吨 4.48‰）问936 时在 1% 内平账，现 1‰ 下超出——待核 0.315、已计 1.640
  const phi8z = B([inn('RK-8', '2026-09-01', C8, 70.28, 3202), out('SJTH-A', '2026-09-05', C8, 27.445, 3600), out('SJTH-B', '2026-09-10', C8, 35.315, 3600), out('SJTH-C', '2026-09-15', C8, 5.88, 3600), out('SJTH-TEST-008', '2026-09-20', C8, 1.955, 3600)]);
  const x8z = find(phi8z, 'SJTH-TEST-008'), d8z = F.coilDiffs(phi8z)[0];
  ok(x8z && x8z.pendMilli === 0 && x8z.okMilli === 1955 && d8z.pendMilli === 0 && d8z.excessMilli === 315 && !F.coilBalancedNote(d8z), tag + ' 问973 原 Φ8 单：0.315 吨（4.48‰）问1166 照计，待核 0、已计 1.955 吨、不出平账说明');
  // 一、盘螺此前没有入库：仍待核（不能当磅差）
  const nb = find(B([out('O-1', '2026-09-05', C8, 5, 3500), inn('RK-1', '2026-09-06', C8, 10, 3000)]), 'O-1');
  ok(nb.pendMilli === 5000 && nb.okMilli === 0, tag + ' 盘螺先出后进（此前无入库）：5 吨仍待核');
  // 三、借货补还：SJTH-202609-019
  const b19 = B([inn('RK20260901-001', '2026-09-01', S12, 2.597, 3000), out('SJTH-202609-019', '2026-09-05', S12, 5.194, 3500), inn('RK20260912-001', '2026-09-12', S12, 10, 3162)]);
  const x19 = find(b19, 'SJTH-202609-019');
  const bw = x19.allocs.filter(a => a.kind === 'BORROW');
  ok(x19.pendMilli === 0 && x19.okMilli === 5194, tag + ' 019：待核 0、已计 5.194 吨（实得 ' + [x19.pendMilli, x19.okMilli] + '）');
  const costExp = Math.round(2.597 * 3000 * 100) + Math.round(2.597 * 3162 * 100);
  ok(bw.length === 1 && bw[0].milli === 2597 && /RK20260912-001/.test(bw[0].lot || bw[0].ref) && Math.abs(x19.okCogsFen - costExp) <= 2, tag + ' 019：2.597 吨按 RK20260912-001 的 3162 计成本，合计 ' + (x19.okCogsFen / 100) + ' 元（手算 ' + costExp / 100 + '）');
  const left = F.fifoLayerLeft(b19).filter(L => /RK20260912-001/.test(L.id))[0];
  ok(left && left.left === 7403, tag + ' RK20260912-001 可用量减 2.597：剩 7.403 吨（实得 ' + (left && left.left) + '）');
  ok(F.fifoLeft(b19)[S12].milli === 7403, tag + ' 该规格在库 7.403 吨（10 − 2.597）');
  // 三、之后没有入库的卖超仍待核
  const ov = find(B([inn('RK-1', '2026-09-01', S12, 3, 3000), out('O-1', '2026-09-05', S12, 5, 3500)]), 'O-1');
  ok(ov.pendMilli === 2000 && ov.okMilli === 3000, tag + ' 卖超且之后无入库：缺的 2 吨仍待核、配上的 3 吨照计');
  // 二、守恒：已计＋待核＝整行（毫吨、分）
  [phi8, w1, b19].forEach((R, i) => R.outs.forEach(X => {
    if (!(X.okMilli + X.pendMilli === X.milli && X.okSaleFen + X.pendSaleFen === X.saleFen)) ok(false, tag + ' 守恒破：' + X.code);
  }));
  ok(true, tag + ' 守恒：每行 已计＋待核＝整行（毫吨与收入分，三组样本逐行核）');
  return { phi8, b19 };
}

(async () => {
  const F = loadFifo();
  console.log('\n【d6461】引擎：legacy 与 booking 两条路径');
  engineSuite(F, '[legacy]', false);
  engineSuite(F, '[booking]', true);

  // 反证：门槛放成 0 → 磅差断言要红；借货关掉 → 019 断言要红
  console.log('\n【d6461】反证');
  const redCount = (mut, booking) => { const o = console.log, k = bad, nn = n; console.log = () => {}; let r = 0; try { const F2 = loadFifo(mut); const b0 = bad; engineSuite(F2, '', booking); r = bad - b0; } finally { console.log = o; bad = k; n = nn; } return r; };
  const M_TOL = [['const within = true;', 'const within = false;']];   // 问1166：门槛已撤，反证改为把「一律照计」关掉
  const M_BORROW = [['if (lots[i].dayNo > X.dayNo) {', 'if (false) {'], ['(borrowQ[X.key] = borrowQ[X.key] || []).push({ X, a });', '[].push({ X, a });']];
  [['磅差超出一律照计关掉（超出都待核）', M_TOL], ['借货补还关掉', M_BORROW]].forEach(([nm, mu]) => {
    [false, true].forEach(bk => { const r = redCount(mu, bk); ok(r > 0, '反证：' + nm + (bk ? '（booking）' : '（legacy）') + ' → 断言变红 ' + r + ' 条'); });
  });

  // 看板、周报、导出、日报、AI 五处：同一份数据，已计＋待核＝整行
  console.log('\n【d6461】五处守恒与磅差注明');
  const K = require(ROOT + '/miniprogram/utils/kpi.js'), BM = require(ROOT + '/cloudfunctions/dailyExportMail/brief.js'), core = require(ROOT + '/cloudfunctions/ai/core.js');
  const W = require(ROOT + '/cloudfunctions/api/weeklyreport.js');
  const EX = require(ROOT + '/cloudfunctions/export/index.js')._t;
  const mkIn = (id, d, spec, w, p) => Object.assign(inn(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, logs: [] });
  const mkOut = (id, d, spec, w, p) => Object.assign(out(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, totalSale: w * p, logs: [] });
  // 非盘螺：入 10；O1 4 全配上；O2 10 只配上 6（缺 4，之后无入库）
  const SP = 'Φ16×9000';
  const ORD = [mkIn('I1', '2026-09-07', SP, 10, 3000), mkOut('O1', '2026-09-08', SP, 4, 3500), mkOut('O2', '2026-09-09', SP, 10, 3500)];
  const A = '2026-09-07', Bd = '2026-09-13', D = '2026-09-09';
  const kw = K.periodKpi(ORD, [], A, Bd);
  ok(kw.gSale === 35000 && kw.noAvgW === 4 && kw.pendSale === 14000 && kw.sale === 49000 && kw.gSale + kw.pendSale === kw.sale, '看板：已计 35000＋待核收入 14000＝整行 49000，待核 4 吨');
  const src = rows => ({ rows, complete: true, stable: true });
  const rep = W.build({ today: '2026-09-14', asOfMs: Date.parse('2026-09-14T02:00:00Z'), period: { kind: 'custom', start: A, end: Bd }, comparePeriod: ['2026-08-31', '2026-09-06'],
    sources: { orders: src(ORD), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  ok(rep.ready === true && rep.summary.quantityMilli === 10000 && rep.summary.pendingMilli === 4000 && rep.summary.quantityMilli + rep.summary.pendingMilli === 14000 && rep.summary.saleFen === 3500000, '经营报告：已计 10.000 吨＋待核 4.000 吨＝整行 14.000 吨，已计销售额 35000 元');
  const ex = EX.sfcRows(ORD, [], A, Bd), outW = ex.rows.reduce((s, r) => s + (r.outW || 0), 0);
  ok(Math.abs(outW + (ex.over[SP] || 0) - 14) < 0.0005 && Math.abs((ex.over[SP] || 0) - 4) < 0.0005, '导出：出库列 ' + outW + ' 吨＋缺的 ' + (ex.over[SP] || 0) + ' 吨＝整行 14 吨');
  const bd = BM.buildBrief(ORD, [], {}, D);
  ok(near(bd.out.gSale, 21000) && near(bd.out.pendW, 4) && near(bd.out.sale, 35000) && near(bd.out.gSale + bd.out.pendW * 3500, bd.out.sale), '日报：当日已计 21000＋待核 4 吨×3500＝整行 35000');
  const bwin = core.bizWindow(ORD, [], A, Bd, null, ORD);
  ok(bwin.ready !== false && near(bwin.gSale + bwin.pendSale, bwin.sale) && near(bwin.noAvgW, 4) && near(bwin.gSale, 35000), 'AI：已计 35000＋待核 14000＝整行 49000，待核 4 吨');

  // Φ8 单走五处的磅差注明
  const P8 = [mkIn('RK-8', '2026-09-01', C8, 70.28, 3202), mkOut('SJTH-A', '2026-09-05', C8, 27.445, 3600), mkOut('SJTH-B', '2026-09-10', C8, 35.315, 3600), mkOut('SJTH-C', '2026-09-15', C8, 5.88, 3600), mkOut('SJTH-TEST-008', '2026-09-20', C8, 2.355, 3600)];
  const k8 = K.periodKpi(P8, [], '2026-09-01', '2026-09-30');
  ok(k8.noAvgW === 0 && k8.noAvgCoil === '' && near(k8.outCost, 70.995 * 3202), '看板：磅差 0.715 吨照计不待核、无尾巴，出库成本 70.995 吨×3202（实得 ' + k8.outCost + '，尾巴「' + k8.noAvgCoil + '」）');
  const stockWxml = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.wxml'), 'utf8');
  ok(/data-k="pend"[^>]*><text class="kbcl">缺进价或售价（吨）<\/text><text class="kg3n">\{\{kpi\.noAvg\}\}/.test(stockWxml) && !/data-k="pend"[^>]*><text class="kbcl">待核/.test(stockWxml), '看板短标「缺进价或售价（吨）」接 kpi.noAvg，不再写「待核」（问1166）');
  const r8 = W.build({ today: '2026-10-01', asOfMs: Date.parse('2026-10-01T02:00:00Z'), period: { kind: 'custom', start: '2026-09-01', end: '2026-09-30' }, comparePeriod: ['2026-08-01', '2026-08-31'],
    sources: { orders: src(P8), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  const pr = (r8.detail && r8.detail.pendRows || [])[0] || {};
  ok(r8.ready === true && r8.summary.pendingMilli === 0 && !(r8.detail && r8.detail.pendRows || []).length && !pr.note, '经营报告：磅差照计，待核 0、无待核单、无磅差注（问1166，注「' + pr.note + '」）');
  const ex8 = EX.sfcRows(P8, [], '2026-09-01', '2026-09-30');
  ok(ex8.coil.length === 1 && ex8.coil[0].pendMilli === 0 && ex8.coil[0].excessMilli === 715 && Math.abs(ex8.coil[0].permille - 10.17) < 0.005, '导出：磅差汇总 待核 0、超出 0.715 吨照计、10.17‰');
  const bd8 = BM.buildBrief(P8, [], {}, '2026-09-20');
  ok(!bd8.alerts.some(t => /磅差|待核/.test(t)), '日报：提示里不再有磅差、待核说明（问1166）');
  const bw8 = core.bizWindow(P8, [], '2026-09-01', '2026-09-30', null, P8);
  ok(bw8.noAvgW === 0 && !(bw8.coilNotes || []).length, 'AI：磅差 0.715 吨照计、缺进价或售价 0，不出磅差说明（问1166-03）');
  // 未超 1‰：注明但不待核
  const PW = [mkIn('RK-1', '2026-09-01', C8, 100, 3000), mkOut('O-1', '2026-09-05', C8, 100.08, 3500)];
  const kz = K.periodKpi(PW, [], '2026-09-01', '2026-09-30');
  ok(kz.noAvgW === 0 && kz.noAvgCoil === '' && near(kz.outCost, 300240), '看板：未超 1‰ 不待核、无尾巴、出库成本 100.08 吨×3000＝300,240（旧 100.2 吨 300,600）');
  const bz = BM.buildBrief(PW, [], {}, '2026-09-05');
  ok(!bz.alerts.some(t => /磅差|待核/.test(t)), '日报：未超 1‰ 也不再出磅差、待核提示（问1166）');
  const rz = W.build({ today: '2026-10-01', asOfMs: Date.parse('2026-10-01T02:00:00Z'), period: { kind: 'custom', start: '2026-09-01', end: '2026-09-30' }, comparePeriod: ['2026-08-01', '2026-08-31'],
    sources: { orders: src(PW), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  const dz = [].concat.apply([], Object.values(rz.specs).map(s => s.details));
  ok(rz.summary.pendingMilli === 0 && dz.some(d => /按最后一批进价计入毛利/.test(d.label)) && !dz.some(d => /磅差|待核/.test(d.label)), '经营报告：未超 1‰ 明细注明按最后一批进价计入，不出磅差、待核字样，待核 0');

  // 019 走看板
  const O19 = [mkIn('RK20260901-001', '2026-09-01', S12, 2.597, 3000), mkOut('SJTH-202609-019', '2026-09-05', S12, 5.194, 3500), mkIn('RK20260912-001', '2026-09-12', S12, 10, 3162)];
  const k19 = K.periodKpi(O19, [], '2026-09-01', '2026-09-30');
  ok(k19.noAvgW === 0 && near(k19.outCost, 2.597 * 3000 + 2.597 * 3162), '看板：019 待核 0，成本 ' + k19.outCost + '（2.597×3000＋2.597×3162）');

  // 四、库存页同日待核与引擎一致
  const P = require(ROOT + '/miniprogram/utils/price.js');
  const k12 = P.specKey('Φ12×12000');
  const i12 = (c, d, w, p) => ({ code: c, date: d, mode: 'in', items: [{ spec: 'Φ12×12000', weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: Math.round(w * p * 100) / 100 }] });
  const o12 = (c, d, w) => ({ code: c, date: d, mode: 'out', wxStatus: 'done', items: [{ spec: 'Φ12×12000', weight: w, salePrice: 3500, saleAmount: Math.round(w * 3500 * 100) / 100 }] });
  const s4a = P.stockRemain([i12('R1', '2026-09-01', 10, 3000), o12('C1', '2026-09-02', 4.688), i12('R2', '2026-09-02', 10, 3100)], [])[k12] || {};
  ok(s4a.dayAssumedW === 0, '同日待核：出库 4.688 吨由更早的 R1 扣，引擎没用同日层 → 不标（实得 ' + s4a.dayAssumedW + '）');
  const s4b = P.stockRemain([i12('R2', '2026-09-02', 10, 3100), o12('C1', '2026-09-02', 4.688)], [])[k12] || {};
  ok(s4b.dayAssumedW === 4.688, '同日待核：只有同日层可扣 → 标 4.688（实得 ' + s4b.dayAssumedW + '）');
  const PSRC = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/price.js'), 'utf8');
  ok(/al\.kind === 'SAME_DAY'\) touch\(X\.key\)\.dayAssumed/.test(PSRC), '同日待核取自引擎分配的 SAME_DAY 类型');

  // 禁止拦截：写盘螺磅差超限的出库不被拒（事后只能记）
  ok(!/COIL_TOL[^\n]*(throw|拒绝|不允许)/.test(fs.readFileSync(path.join(ROOT, 'shared/fifo.js'), 'utf8')), '引擎只记不拦：磅差超限没有抛错或拒绝');

  const dj = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/report/detail.js'), 'utf8');
  ok(!/'\\n磅差 ' \+ pm/.test(dj) && !/x\.cust \+ '　' \+ x\.note/.test(dj) && /缺进价或售价（吨）/.test(dj), '经营报告缺项逐单：不再有「磅差 X‰」行，客户列不拼接，列头写「缺进价或售价（吨）」（问1166）');
  ok(/data-k="pend"[^>]*><text class="kbcl">缺进价或售价（吨）<\/text><text class="kg3n">\{\{kpi\.noAvg\}\}/.test(fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.wxml'), 'utf8')) && !/吨出库待核\{\{kpi\.noAvgCoil\}\}，不计入毛利/.test(fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.wxml'), 'utf8')), '看板缺项改可点短标「缺进价或售价（吨）」（问1093-12／问1166），原整句灰字已去');
  console.log(bad ? '\n❌ d6461 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d6461 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d6461 异常', e); process.exit(2); });
