// -*- coding: utf-8 -*-
// d3702 · 2026-10-25 问108-28：通知带金额数格
//   压库（aged）：在库货值（万元，3 位，FIFO 有价层剩余成本）＋资金成本（元，2 位千分位，0.45 元/吨/天 × 层库龄 × 层剩余吨）；金额只给公司领导与运维，库管、物采只收原副行
//   缺货信号（oos）：缺口（吨，3 位）＋缺口金额（万元，3 位，缺口 × 该规格最近一次售价）；没有售价只给吨；询价不超过可售不带数
//   下发：qNotices 的 cells 只在 aged／oos 行出现；前端 row() 带 cells，wxml 数格渲染
const L = require('./lib_d313x');
const { ok } = L;
const path = require('path'), vm = require('vm'), Module = require('module');
const MUTS = {
  cost: ['cloudfunctions/api/aiwatch.js', 'Number(todayNo) - n) * 45', 'Number(todayNo) - n) * 54'],
  val: ['cloudfunctions/api/aiwatch.js', 'fen = (fen || 0) + L.leftFen;', 'fen = (fen || 0) + L.leftFen * 2;'],
  money: ['cloudfunctions/api/index.js', "if (role === 'boss' || role === 'admin') moneyTo[id] = true;", 'moneyTo[id] = true;'],
  gap: ['cloudfunctions/api/aiwatch.js', 'if (!(gapMilli > 0)) return [];', 'if (!(gapMilli > -1e12)) return [];'],
  px: ['cloudfunctions/api/aiwatch.js', 'gapMilli * price * 100 / 1000 / 1e6', 'gapMilli * price / 1e6'],
  out: ['cloudfunctions/api/index.js', "(r.aiKind === 'aged' || r.aiKind === 'oos' || r.aiKind === 'oosOff') && Array.isArray(r.cells)", "false && Array.isArray(r.cells)"],
  reg: ['cloudfunctions/api/fieldreg.js', "cells: { c: 'D', only: TASK_ROLES }", "cells: { c: 'S' }"],
  // 2026-10-29 问155-01 新口径反证：业务经理视图改回全体合计／全体最近售价，下面的「各人只得本人数」必须红
  own: ['cloudfunctions/api/index.js', 'if (buyerIds.indexOf(o) < 0) {', 'if (false) {'],
  ownpx: ['cloudfunctions/api/index.js', '(ownPx[o] && ownPx[o][g.key]) || 0', 'lastPx[g.key] || 0'],
  front: ['miniprogram/pages/notices/index.js', 'cells: Array.isArray(x.cells) ? x.cells : []', 'cells: []']
};
L.mutate(MUTS);
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { agedSweep: agedSweep, oosSweep: oosSweep, apwSweep: apwSweep, runTimerSweeps: typeof runTimerSweeps === "function" ? runTimerSweeps : null };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const H = 3600e3;
function reset(now) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('ub', 'boss', { orgUnit: '某分公司' }), U('tb', 'boss', { orgUnit: '贸易分公司' }), U('s', 'sales'), U('p', 'purchase'), U('a', 'admin'), U('k', 'keeper'), U('g', 'guest')];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
}

const ymd = ago => new Date(Date.now() + 8 * H - ago * 24 * H).toISOString().slice(0, 10);   // 北京日 往前 ago 天
let seq = 0;
const inO = (spec, ago, w, x) => Object.assign({ _id: 'I' + (++seq), code: 'RK' + seq, mode: 'in', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const outO = (spec, ago, w, x) => Object.assign({ _id: 'O' + (++seq), code: 'CK' + seq, mode: 'out', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const SPEC = n => '三级螺纹 ' + n;
const ROLE5 = ['o-b', 'o-k', 'o-p', 'o-a'];
const agedOf = to => S.notices.filter(x => x.to === to && x.aiKind === 'aged');

(async () => {
  console.log('\n【d3702】问108-28 通知金额数格');
  const NOW = Date.parse('2026-10-24T10:00:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  const cellsOf = (to, kind) => { const r = S.notices.filter(x => x.to === to && x.aiKind === kind); return r.length ? r[0].cells : null; };

  console.log('\n① 压库：货值与资金成本只给公司领导与运维');
  reset(NOW);
  const priced = (spec, ago, w, px) => inO(spec, ago, w, { items: [{ spec: spec, weight: w, settled: true, costPrice: px, costAmount: w * px }] });
  S.orders = [priced(SPEC(20), 70, 10, 3000), priced(SPEC(20), 10, 5, 3200)];   // 70 天 10 吨 3000、10 天 5 吨 3200
  await T.agedSweep(Date.now());
  const cb = cellsOf('o-b', 'aged'), ca = cellsOf('o-a', 'aged');
  // 货值 10×3000 + 5×3200 = 46,000 元 → 4.600 万元；资金成本 0.45×(10×70 + 5×10) = 337.50 元
  ok(JSON.stringify(cb) === JSON.stringify([{ k: '在库货值（万元）', v: '4.600' }, { k: '资金成本（元）', v: '337.50' }]), '公司领导：货值 4.600 万元、资金成本 337.50 元（' + JSON.stringify(cb) + '）');
  ok(JSON.stringify(ca) === JSON.stringify(cb), '运维同公司领导');
  ok(JSON.stringify(cellsOf('o-k', 'aged')) === '[]' && JSON.stringify(cellsOf('o-p', 'aged')) === '[]', '库管、物采不带金额格（空数组）');
  ok(JSON.stringify(cellsOf('o-tb', 'aged')) === JSON.stringify(cb), '贸易分公司领导（全口径、role=boss）同公司领导（' + JSON.stringify(cellsOf('o-tb', 'aged')) + '）');
  reset(NOW);
  S.orders = [priced(SPEC(20), 100, 2000, 3000)];   // 大数：2000 吨 × 3000 = 600 万元；资金成本 0.45×2000×100 = 90,000.00 元
  await T.agedSweep(Date.now());
  ok(JSON.stringify(cellsOf('o-b', 'aged')) === JSON.stringify([{ k: '在库货值（万元）', v: '600.000' }, { k: '资金成本（元）', v: '90,000.00' }]), '千分位与 3 位小数（' + JSON.stringify(cellsOf('o-b', 'aged')) + '）');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];   // 无价层：只给资金成本，货值格不出
  await T.agedSweep(Date.now());
  ok(JSON.stringify(cellsOf('o-b', 'aged')) === JSON.stringify([{ k: '资金成本（元）', v: '315.00' }]), '没有取到价的层不凭空给货值，资金成本照给（' + JSON.stringify(cellsOf('o-b', 'aged')) + '）');

  console.log('\n② 缺货信号：缺口吨与缺口金额');
  reset(NOW);
  const day = '2026-10-24';
  const inq = (id, cust, sales, tons, hm) => ({ _id: id, schemeCode: 'JH-' + id, status: 'pending', rev: 1, orgUnit: '', customerName: cust, salesOpenid: sales,
    rows: [{ spec: '三级螺纹 25', weight: tons }], createTime: day + 'T' + hm + ':00+08:00', stCode: 'pending_approval', stAt: day + 'T' + hm + ':00+08:00' });
  // 2026-10-29 问155-01：业务经理只按本人名下吨数、本人订单的售价算（售价订单要带 salesOpenid），sell 加第 5 参数＝归属
  const sell = (spec, ago, w, px, own) => outO(spec, ago, w, { salesOpenid: own || '', items: [{ spec: spec, weight: w, salePrice: px }] });
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '10:25')];
  S.orders = [inO('三级螺纹 25', 5, 30), sell('三级螺纹 25', 3, 5, 3900, 'o-s'), sell('三级螺纹 25', 1, 5, 4000, 'o-s')];   // 结存 20；询价 36 → 缺口 16；最近售价 4000 → 6.400 万元
  S.orders[0].items[0].weight = 30;
  await T.oosSweep(Date.now());
  const co = cellsOf('o-p', 'oos');
  ok(JSON.stringify(co) === JSON.stringify([{ k: '缺口（吨）', v: '16.000' }, { k: '缺口金额（万元）', v: '6.400' }]), '缺口 16.000 吨 × 最近售价 4000 = 6.400 万元（' + JSON.stringify(co) + '）');
  ok(JSON.stringify(cellsOf('o-s', 'oos')) === JSON.stringify(co), '唯一相关业务经理名下 36 吨、本人售价 4000 → 与物采同数（本人吨数 36−20＝16，本人售价 4000）');
  // 2026-10-29 问155-01 新口径：两位业务经理各只得本人名下吨数与本人售价；其余人（物采、领导）仍是合计口径
  // 结存 20−5−5＝10；询价合计 36（o-s 20、o-s2 16）→ 合计缺口 26、最近售价 3800（o-s2 的单最晚）
  //   （缺货信号只发物采与相关业务经理，领导不收）
  //   o-s：本人 20−10＝10.000 吨 × 本人售价 4000＝4.000 万元；o-s2：本人 16−10＝6.000 吨 × 本人售价 3800＝2.280 万元；物采：26.000 吨 × 3800＝9.880 万元
  reset(NOW);
  S.users.push(U('s2', 'sales'));
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s2', 16, '10:25')];
  S.orders = [inO('三级螺纹 25', 5, 20), sell('三级螺纹 25', 3, 5, 4000, 'o-s'), sell('三级螺纹 25', 1, 5, 3800, 'o-s2')];
  await T.oosSweep(Date.now());
  const cT = (g, m) => JSON.stringify([{ k: '缺口（吨）', v: g }, { k: '缺口金额（万元）', v: m }]);
  ok(JSON.stringify(cellsOf('o-p', 'oos')) === cT('26.000', '9.880'), '物采仍合计口径：26.000 吨、9.880 万元（' + JSON.stringify(cellsOf('o-p', 'oos')) + '）');
  ok(JSON.stringify(cellsOf('o-s', 'oos')) === cT('10.000', '4.000'), 'o-s 只得本人名下 10.000 吨、本人售价 4000＝4.000 万元（' + JSON.stringify(cellsOf('o-s', 'oos')) + '）');
  ok(JSON.stringify(cellsOf('o-s2', 'oos')) === cT('6.000', '2.280'), 'o-s2 只得本人名下 6.000 吨、本人售价 3800＝2.280 万元（' + JSON.stringify(cellsOf('o-s2', 'oos')) + '）');
  ok(JSON.stringify(cellsOf('o-s', 'oos')) !== JSON.stringify(cellsOf('o-p', 'oos')) && JSON.stringify(cellsOf('o-s2', 'oos')) !== JSON.stringify(cellsOf('o-p', 'oos')), '业务经理的数都不等于全体合计（不得把合计发给业务经理）');
  ok(S.notices.filter(x => x.aiKind === 'oos' && x.to === 'o-s').length === 1 && S.notices.filter(x => x.aiKind === 'oos' && x.to === 'o-s2').length === 1, '每位业务经理各收一条');
  // 本人没有售价订单 → 不出金额格，只给本人吨数
  reset(NOW);
  S.users.push(U('s2', 'sales'));
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s2', 16, '10:25')];
  S.orders = [inO('三级螺纹 25', 5, 20), sell('三级螺纹 25', 3, 5, 4000, 'o-s'), sell('三级螺纹 25', 1, 5, 3800, 'o-s')];
  await T.oosSweep(Date.now());
  ok(JSON.stringify(cellsOf('o-s2', 'oos')) === JSON.stringify([{ k: '缺口（吨）', v: '6.000' }]), '本人没有售价订单：只给本人吨数、不借别人的售价（' + JSON.stringify(cellsOf('o-s2', 'oos')) + '）');
  reset(NOW);
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '10:25')];
  S.orders = [inO('三级螺纹 25', 5, 30)];   // 没有售价 → 只给吨
  await T.oosSweep(Date.now());
  ok(JSON.stringify(cellsOf('o-p', 'oos')) === JSON.stringify([{ k: '缺口（吨）', v: '6.000' }]), '没有售价只给缺口吨（' + JSON.stringify(cellsOf('o-p', 'oos')) + '）');
  reset(NOW);
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '10:25')];
  S.orders = [inO('三级螺纹 25', 5, 100)];   // 库存够 → 无缺口，不带数
  await T.oosSweep(Date.now());
  ok(JSON.stringify(cellsOf('o-p', 'oos')) === '[]', '库存够不带数（' + JSON.stringify(cellsOf('o-p', 'oos')) + '）');

  console.log('\n③ 下发与前端');
  reset(NOW);
  S.orders = [priced(SPEC(20), 70, 10, 3000)];
  await T.agedSweep(Date.now());
  as('o-b'); const qb = await api.main({ action: 'qNotices' });
  const rb = qb && qb.ok && (qb.data.list || []).find(x => x.kind === 'aged');
  ok(!!rb && Array.isArray(rb.cells) && rb.cells.length === 2 && rb.cells[0].k === '在库货值（万元）', 'qNotices 对公司领导下发 cells（' + JSON.stringify(rb && rb.cells) + '）');
  as('o-k'); const qk = await api.main({ action: 'qNotices' });
  const rk = qk && qk.ok && (qk.data.list || []).find(x => x.kind === 'aged');
  ok(!!rk && (rk.cells === undefined || rk.cells.length === 0), '库管下发行无金额（' + JSON.stringify(rk && rk.cells) + '）');
  ok(!(qb.data.list || []).some(x => x.kind !== 'aged' && x.kind !== 'oos' && x.cells !== undefined), '非主动提醒行不带 cells');
  const nj = L.src('miniprogram/pages/notices/index.js'), nw = L.src('miniprogram/pages/notices/index.wxml');
  ok(/cells: Array\.isArray\(x\.cells\) \? x\.cells : \[\]/.test(nj) && /wx:for="\{\{r\.cells\}\}"/.test(nw) && /\{\{c\.k\}\}/.test(nw) && /\{\{c\.v\}\}/.test(nw), '前端：row() 带 cells，wxml 标签在上、数字在下的数格');
  ok(!/·/.test(nw.slice(nw.indexOf('class="nc"'), nw.indexOf('class="nc"') + 300)), '数格里不用「·」串数字');
  const AW = require('../cloudfunctions/api/aiwatch.js');
  ok(AW.yuan2(123456789) === '1,234,567.89' && AW.yuan2(5) === '0.05' && AW.wan3(1234567) === '1.235', '格式函数：元 2 位千分位、万元 3 位');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
