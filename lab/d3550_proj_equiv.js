// d3550 · 2026-10-23 问092-18（旧待办 N16）：api 纯投影函数搬进 cloudfunctions/api/proj.js，行为逐位不变
//   原文基线：lab/_d3550_orig_snippets.txt = 集成分支 9606ac8b 的 cloudfunctions/api/index.js 里被搬走的 13 段原文（函数 + 常量表，逐字）；
//             文件 sha256 钉死在本文件里，改了基线本演练就红；能取到 9606ac8b 时再对一次 git 原文。
//   e1 23 个函数 + 6 张常量表：多组样例输入下，搬前原文与 proj.js 的返回值逐位一致（util.isDeepStrictEqual，undefined 键、数组空位、Date 都分得清）
//   e2 调用后入参的状态一致（原文改了入参，proj.js 也要同样改；原文没改，proj.js 也不许改）
//   e3 抛错一致（同一输入两边都抛、信息相同）
//   e4 样例数不得少于下限（防止样例被悄悄删薄）
//   撤修反证（本文件内自带，不用环境开关）：在内存里把 proj.js 故意改坏 6 处，每一处 e1 必须变红；红不起来本演练就红
// 用法：node lab/d3550_proj_equiv.js
const fs = require('fs'), path = require('path'), util = require('util'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const PROJ_PATH = path.join(ROOT, 'cloudfunctions/api/proj.js');
const SNIP_SHA = 'bfd29649380d2c99234d4ef306465689ef8a5a57140da54b162d6208f9398651';
const FUNCS = ['maskPhoneS', 'maskIdS', 'maskDrv', 'maskOid', 'maskOidAny', 'ownsSales', 'scrubOrder', 'keeperCut', 'keeperPlanCut',
  'keeperSettleDoc', 'keeperLogs', 'keeperDeep', 'keeperNoMoney', 'maskTel', 'coverPlanView', 'coverQuoteReady', 'handoverView',
  'csHeadPick', 'csHeadDiff', 'csRowsDiff', 'fundStripUc', 'fundBatchLite', 'fundBatchUnit'];
const CONSTS = ['KEEPER_ITEM_MONEY', 'KEEPER_ORDER_MONEY', 'KEEPER_LOG_NOTE_OK', 'KEEPER_LOG_ROLE_OK', 'KEEPER_DEEP_MONEY', 'CS_HEAD'];
let bad = 0; const ok = (c, m) => { console.log('  ' + (c ? '✅' : '❌') + ' ' + m); if (!c) bad++; };

const snipBuf = fs.readFileSync(path.join(__dirname, '_d3550_orig_snippets.txt'));
const snip = snipBuf.toString('utf8');
ok(crypto.createHash('sha256').update(snipBuf).digest('hex') === SNIP_SHA, '基线原文 sha256 与钉死值一致');
{ // 能取到 9606ac8b 就再对一次 git 里的原文（取不到不算红：离线克隆里没有这个提交时跳过，基线 sha 已钉）
  let g = null;
  try { g = cp.execFileSync('git', ['show', '9606ac8b:cloudfunctions/api/index.js'], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'); } catch (e) { g = null; }
  if (g) {
    const L = g.split('\n'), R = [[724, 740], [998, 1001], [1148, 1159], [1261, 1290], [1292, 1350], [4085, 4085], [4768, 4790], [5739, 5739], [12694, 12695], [12704, 12706], [12712, 12726], [17286, 17295], [17297, 17298]];
    ok(R.map(r => L.slice(r[0] - 1, r[1]).join('\n')).join('\n') + '\n' === snip, '基线原文与 git 9606ac8b 的 index.js 对应行逐字相同');
  } else console.log('  （本机取不到 9606ac8b，跳过 git 对照；基线靠 sha256 钉死）');
}

// 把一段源码编成模块：custname 走真文件，别的 require 一律拒（纯函数不该有别的依赖）
function build(code, label) {
  const req = n => { if (n === './custname.js') return require(path.join(ROOT, 'cloudfunctions/api/custname.js')); throw new Error(label + ' 不许 require ' + n); };
  const m = { exports: {} };
  new Function('module', 'exports', 'require', code)(m, m.exports, req);
  return m.exports;
}
const exportsLine = '\nmodule.exports = {' + FUNCS.concat(CONSTS).join(',') + '};';
const ORIG = build("const CN = require('./custname.js');\n" + snip + exportsLine, '原文');

// ───────────── 样例 ─────────────
const D = new Date('2026-10-01T08:00:00Z');
const OID28 = 'o' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n'.slice(0, 27);
const strs = ['', null, undefined, 0, 123, 12345678901, '13800001234', ' 138 0000 1234 ', '138****1234', '0351-1234567', '12345', '123', '1234', 'abcd', '*', '1', true, {}, [], ['13800001234']];
const ids = ['', null, undefined, '140101199001011234', '14010119900101123X', '140101900101123', '12345', '123', '1234', '  14 01 01  ', '12', 123456789012345, '************1234', {}];
const mkItem = x => Object.assign({ spec: 'Φ16×9000', pieces: 14, weight: 2, costPrice: 3122, costAmount: 6244, tax: 1, unitPrice: 3, amount: 9, price: 4, salePrice: 4321, saleAmount: 8642, quotePrice: 4000, guidePrice: 3911, mill: 3800, spread: 103, freight: 93, freightAmount: 186, remark: '备注' }, x || {});
const mkOrder = x => Object.assign({ _id: 'o1', mode: 'out', code: 'CK-1', party: '甲公司', phone: '13800001234', customer: '甲', customerName: '甲公司', projectName: '项目', projectAddress: '地址',
  salesManager: '张三', salesOpenid: 'o-s', salesManagerLbl: '张三标', saleSettlePrice: 4321, saleTotal: 8642, totalSale: 8642, saleQuoteTotal: 8000, saleDiffAmount: 642, scaleDiff: 0.05,
  lossPending: 1, lossConfirm: { by: 'x' }, saleSettleNo: 'XS-1', saleInvoiceNo: 'FP-1', saleInvoiceTotal: 8642, planId: 'p1', totalCost: 6244, freightTotal: 186, invoiceTotal: 1, payAmount: 2, paidAmount: 3, priceDiff: 9, nested: { deep: [{ salePrice: 1, ok: 'x' }] },
  items: [mkItem(), mkItem({ spec: 'Φ20×9000', salePrice: 5000 })], when: D,
  logs: [{ t: D, by: '甲', byRole: 'sales', act: '登记出库单', note: '晋A1 2 行 10 吨' }, { t: D, by: '乙', byRole: 'sales', act: '回填销售结算价', note: '结算价 4321', sign: '审批：贸易 · 张' }, { t: D, by: '库管', byRole: 'keeper', act: '标异常', note: '少 2 件', extra: 1 }, null, 'x'] }, x || {});
const orders = [mkOrder(), mkOrder({ mode: 'in' }), mkOrder({ mode: 'direct' }), mkOrder({ items: undefined }), mkOrder({ items: [] }), mkOrder({ scaleDiff: undefined }), mkOrder({ salesOpenid: '' }), mkOrder({ salesOpenid: 'o-old' }),
  mkOrder({ salesOpenid: 'o-ret' }), mkOrder({ salesOpenid: 7 }), mkOrder({ logs: 'bad' }), mkOrder({ logs: undefined }), {}, null, undefined, 'str', 7, [], mkOrder({ items: [null, mkItem()] })];
const roles = ['keeper', 'admin', 'boss', 'purchase', 'sales', 'guest', 'wenxi', '', undefined, 'unknown'];
const mes = roles.map(r => ({ _openid: 'o-s', role: r }))
  .concat([{ _openid: 'o-x', role: 'sales' }, { _openid: 'o-x', role: 'sales', oldOpenid: 'o-old' }, { _openid: 'o-x', role: 'sales', retiredOpenids: ['o-ret'] }, { _openid: 'o-x', role: 'sales', retiredOpenids: [7] }, { _openid: 'o-x', role: 'sales', retiredOpenids: 'o-ret' },
    { _openid: 'o-x', role: 'sales', oldOpenid: '' }, { _openid: 'o-s', role: 'purchase' }, { role: 'sales' }, {}, null, undefined]);
const plan = {
  _id: 'p1', schemeCode: 'JH-1', status: 'keeper_export', rev: 3, customerName: '甲', projectName: '项', address: '址', planDate: '2026-10-01', totalWeight: 12.5, lockMode: true, mode: 'out', salesManager: '张', truckNo: '晋A1', driver: '李', driverPhone: '13800001234', driverIdNo: '140101199001011234',
  rows: [{ spec: 'Φ16×9000', pieces: 14, weight: 2, quotePrice: 9001, priceDiff: 9013, quoteAmount: 9014, price: 5, nest: { lines: [{ salePrice: 9002 }] } }, null, { spec: 'Φ20', weight: 0, quotePrice: 3 }],
  trucks: [{ truckNo: '晋A1', driver: 'd', driverPhone: '139', driverIdNo: '12345', freight: 9015, totalSale: 9016, rows: [{ spec: 'Φ16×9000', pieces: 14, weight: 2, price: 9003, quotePrice: 7, deep: { saleAmount: 9004 } }] }, null, { truckNo: '晋B2' }],
  st: { kind: 'x', reason: '批注', hist: [1], changedBy: 'z', to: 'boss' }, acts: ['a', 'b'], logs: [{ t: D, by: 's', byRole: 'sales', act: '批准计划', note: '含价 9006' }, { t: D, by: 'b', byRole: 'boss', act: '提交需用计划', note: '编号 x', priceDiff: 9008, extra: { saleAmount: 9017 } }],
  orders: [{ _id: 'o9', logs: [{ act: '回填销售结算价', note: '9011', byRole: 'sales' }], items: [{ salePrice: 9012 }] }], freight: 9, payMode: 'x', reviewNote: '价格 1' };
const plans = [plan, Object.assign({}, plan, { rows: undefined, trucks: undefined }), Object.assign({}, plan, { st: null, acts: undefined, lockMode: false }), Object.assign({}, plan, { rows: [{ spec: 'A', weight: 1 }, { spec: 'B', weight: 2, quotePrice: 3 }] }),
  Object.assign({}, plan, { rows: [{ spec: 'A', weight: 1, quotePrice: 3 }], trucks: [{ rows: [{ spec: 'A', weight: 1 }] }] }), Object.assign({}, plan, { rows: [], trucks: [] }), { _id: 'p0' }, {}];
const covs = [{ name: '代办人', role: 'boss', company: '', orgUnit: '公司领导' }, { name: '客', role: 'guest', company: '甲公司', orgUnit: '' }, { name: '', role: 'sales', company: undefined, orgUnit: '电商分公司' }, { name: '库', role: 'wenxi' }, { name: '运维', role: 'admin', company: 'X', orgUnit: 'Y' }];
const settleDocs = [{ no: 'XS-1', sale: 1, quote: 2, diff: 3, weight: 5, rows: [{ plate: '晋A1', sale: 1, quote: 2, diff: 3, w: 4 }, { plate: '晋A2' }] }, { no: 'XS-2' }, { rows: [] }, { rows: undefined, sale: 9 }, { rows: [null] }];
const bats = [{ id: 'b1', date: '2026-10-01', amount: 100000, note: 'n', byName: '甲', at: D, kind: 'refund', of: 'b0', pairId: 'pp', reason: 'r', payRef: 'ref', extra: 1 }, { id: 'b2', date: '2026-10-02', amount: 5 }, { id: 'b3', kind: '', of: 0, pairId: null, reason: undefined }, { id: 'b4', amount: -3, kind: 'x' }];
const ucs = [{ used: 1, fb: 2, board: { buy: 1, directAll: 2, directOcc: 3, keep: 4 }, week: [1, 2] }, { used: 1 }, { board: null }, { board: 5, fb: 0 }, { board: [] }, {}, null, undefined, 0, 'str', 7, [1], { board: { buy: 1 } }];
const hov = [[{ fromName: 'a', toName: 'b', at: D, kind: 'k', reason: 'r', by: 'oid1', extra: 1 }, { fromName: '', toName: undefined, at: 0 }, null, undefined, 0, { by: 'x' }], [], null, undefined, 'str', {}, [{}]];
const cars = [{ truck: '晋A12345', driver: '李', driverPhone: '13800001234', driverIdNo: '140101199001011234' }, { truckNo: '晋B1', driver: '', driverPhone: '', driverIdNo: '' }, { truck: '', truckNo: '晋C3' }, {}, { driver: '甲', driverPhone: '138****1234' }];
const csEs = [{ truck: '晋A1', driver: '甲', driverPhone: '13800001234', planTime: '10:00', remark: 'r' }, { driverPhone: '138****1234', truck: 'x' }, { truck: 1, driver: null, remark: undefined, planTime: '' }, {}, null, undefined, { driverPhone: '' }, { driverPhone: '*' }];
const csRows = [[{ spec: 'A', pieces: 1, weight: 2 }, { spec: 'B', pieces: 3, weight: 4 }], [{ spec: 'A', pieces: 1, weight: 2 }], [], null, undefined, [{ spec: 'A', pieces: '1', weight: '2' }, null, { spec: 'C' }], 'str', [{ spec: 'A', pieces: 1, weight: 2.5 }, { spec: 'B' }]];
const keeperLogsIn = [
  [{ t: D, by: '库管甲', byRole: 'keeper', act: '标异常', note: '实发异常：少 2 件' }, { t: D, by: '库房', byRole: 'wx', act: '库房上传提货凭证', note: '晋A1 实发 5 件' }, { t: D, by: '经理', byRole: 'sales', act: '回填销售结算价', note: '结算价 3500' },
    { t: D, by: '领导', byRole: 'boss', act: '标异常', note: '价格 3500 有误', sign: '审批：贸易 · 张' }, { t: D, by: '经理', byRole: 'sales', act: '登记出库单', note: '晋A1 2 行 10 吨', extra: 5, sign: 's' }, null, 'x', 5, { act: undefined }, { byRole: undefined, act: '核实到货', note: 'n' }],
  [], null, undefined, 'str', {}, [null], [{}]];
const deepIn = [mkOrder(), plan, { a: { b: { c: { d: { e: { f: { g: { h: { i: { salePrice: 1, ok: 2 } } } } } } } } } }, [mkItem(), [mkItem()]], D, null, undefined, 'x', 7, { logs: [{ act: '回填销售结算价', note: '9', byRole: 'sales' }], salePrice: 1, price: 2, ok: 3, nested: { logs: [{ act: '登记入库单', note: 'n' }] } }, [], {}, { logs: 'not-array', amount: 1 }];

// ───────────── 用例表 ─────────────
function cases() {
  const C = [];
  const add = (name, args) => C.push([name, args]);
  strs.forEach(s => { add('maskPhoneS', [s]); add('maskTel', [s]); add('maskOid', [s]); add('maskOidAny', [s]); });
  ids.forEach(s => add('maskIdS', [s]));
  add('maskPhoneS', []); add('maskIdS', []); add('maskOid', []); add('maskTel', []);
  cars.forEach(c => add('maskDrv', [c]));
  add('maskDrv', [null]); add('maskDrv', [undefined]);
  [{ driverPhone: '13800001234', driverIdNo: '140101199001011234' }, { truck: '晋A1', driver: '李', driverPhone: 13800001234 }, { driverIdNo: '12' }, { driverPhone: ' ', driverIdNo: ' ' }, 'str', 7].forEach(c => add('maskDrv', [c]));
  [[OID28], [{ oid: OID28, from: 'x', at: D }], [[{ oid: OID28 }, { oid: 'abc' }, null, undefined, D]], { oid: undefined }, [[[{ oid: 'abcdefghij' }]]], D, { a: 1 }, { oid: '' }].forEach(v => add('maskOidAny', Array.isArray(v) && v.length === 1 && !Array.isArray(v[0]) ? v : [v]));
  mes.forEach(me => orders.forEach(o => { add('ownsSales', [me, o]); add('scrubOrder', [me, o]); add('keeperCut', [me, o]); }));
  orders.forEach(o => add('keeperNoMoney', [o]));
  mes.forEach(me => plans.forEach(p => add('keeperPlanCut', [me, p])));
  settleDocs.forEach(d => add('keeperSettleDoc', [d]));
  [null, undefined, 'str', { no: 'XS-3', rows: [{ plate: '晋A1', w: 1, extra: 9 }], x: 1 }, 7].forEach(d => add('keeperSettleDoc', [d]));
  keeperLogsIn.forEach(l => add('keeperLogs', [l]));
  deepIn.forEach(v => [0, 1, 2, 8, 9, undefined].forEach(dp => add('keeperDeep', [v, dp])));
  plans.forEach(p => covs.forEach(c => add('coverPlanView', [p, c])));
  plans.forEach(p => add('coverQuoteReady', [p]));
  hov.forEach(h => add('handoverView', [h]));
  add('handoverView', []); add('handoverView', [[{ fromName: 'a', at: D }, { toName: 'b' }]]); add('handoverView', [7]); add('handoverView', [[0, '', false]]);
  csEs.forEach(e => add('csHeadPick', [e]));
  csEs.forEach(a => csEs.forEach(b => add('csHeadDiff', [a || {}, b || {}])));
  csRows.forEach(a => csRows.forEach(b => add('csRowsDiff', [a, b])));
  ucs.forEach(u => add('fundStripUc', [u]));
  bats.concat([null, undefined, {}, 'str', 7]).forEach(b => { add('fundBatchLite', [b]); add('fundBatchUnit', [b]); });
  return C;
}
const MIN_CASES = 1500;

// 跑一个实现：返回每个用例的 {out | err, args}
function runAll(impl) {
  return cases().map(([name, args]) => {
    const a = structuredClone(args);
    let r;
    try { r = { out: impl[name].apply(null, a) }; } catch (e) { r = { err: String(e && e.message) }; }
    r.args = a;
    return r;
  });
}
const same = (x, y) => util.isDeepStrictEqual(x, y);
// 比较两个实现，返回不一致的用例数
function diffCount(impl, label, quiet) {
  const want = runAll(ORIG), got = runAll(impl), cs = cases();
  let n = 0;
  for (let i = 0; i < cs.length; i++) {
    const w = want[i], g = got[i];
    if (!same(w.out, g.out) || w.err !== g.err || !same(w.args, g.args)) { n++; if (!quiet && n <= 5) console.log('     不一致：' + label + ' ' + cs[i][0] + ' ' + util.inspect(cs[i][1], { depth: 2, breakLength: 200 }).slice(0, 160)); }
  }
  return n;
}

const NEW = require(PROJ_PATH);
ok(FUNCS.every(f => typeof NEW[f] === 'function') && CONSTS.every(c => NEW[c] !== undefined), 'proj.js 导出 23 个函数 + 6 张常量表');
ok(Object.keys(NEW).length === FUNCS.length + CONSTS.length, 'proj.js 没有多导出（导出共 ' + Object.keys(NEW).length + ' 项）');
const total = cases().length;
ok(total >= MIN_CASES, 'e4 样例数 ' + total + ' ≥ ' + MIN_CASES);
FUNCS.forEach(f => { const n = cases().filter(c => c[0] === f).length; if (n < 8) ok(false, 'e4 ' + f + ' 样例只有 ' + n + ' 条（至少 8）'); });
ok(CONSTS.every(c => same(NEW[c], ORIG[c])), 'e1 六张常量表与原文逐位相同');
const n0 = diffCount(NEW, 'proj.js');
ok(n0 === 0, 'e1/e2/e3 ' + total + ' 个样例：返回值、入参状态、抛错与原文逐位一致（不一致 ' + n0 + ' 个）');

// 每个导出的函数源码也与原文逐字一致（toString 一比，连注释内联都算）
{ const bad2 = FUNCS.filter(f => NEW[f].toString() !== ORIG[f].toString()); ok(!bad2.length, 'e1 函数源码 toString 与原文逐字一致' + (bad2.length ? '：' + bad2.join('、') : '')); }

// ───────────── 撤修反证：故意改坏 proj.js 的 6 处，e1 必须变红 ─────────────
const projSrc = fs.readFileSync(PROJ_PATH, 'utf8');
const MUTS = [
  ['maskPhoneS 少露一位', "return s.slice(0, 3) + '****' + s.slice(7);", "return s.slice(0, 3) + '****' + s.slice(6);"],
  ['maskIdS 门槛改 14', 'if (s.length >= 15) return', 'if (s.length >= 14) return'],
  ['ownsSales 不认退役微信', "(Array.isArray(me.retiredOpenids) && me.retiredOpenids.indexOf(oid) >= 0)", 'false'],
  ['scrubOrder 库管不裁钱', "if (role === 'keeper') return keeperNoMoney(o);", "if (role === 'keeper') return o;"],
  ['keeperDeep 深度 8 改 9', 'if (depth > 8)', 'if (depth > 9)'],
  ['fundStripUc 少删 fb', 'delete o.used; delete o.fb;', 'delete o.used;']
];
MUTS.forEach(m => {
  const idx = projSrc.indexOf(m[1]);
  if (idx < 0 || projSrc.indexOf(m[1], idx + 1) >= 0) { ok(false, '反证锚点不唯一或找不到：' + m[0]); return; }
  const bad3 = build(projSrc.replace(m[1], m[2]), '改坏版');
  ok(diffCount(bad3, m[0], true) > 0, '反证：' + m[0] + ' → e1 变红');
});
console.log(bad ? 'd3550 ❌ ' + bad + ' 项不过' : 'd3550 ✅ 全过'); process.exit(bad ? 1 : 0);
