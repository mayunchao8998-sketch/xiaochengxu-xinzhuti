// d498 · 2026-10-03 代码：A2-4 分页读全、读不全明确失败（审核 V1-1 剩余 A2 六条第 4 条，改动清单 202）
// 一  readAll：999 / 1000 / 1001 条读全、读次数对；200000 条读全（201 次：200 页＋探一条）、200001 条抛 tooMany＋readDown；聚合 999 组照出、1000 组抛
// 二  下推：业务经理、分公司领导本人 / 本单位的单排在第 1001 条（计划第 201 条、开票第 501 条）以后照样看得到——qFlow、qEditedSince、qPlans（待办档读全、历史档下推）、qSaleInvoiceDone
// 三  总入口：读不全回「暂时办不了」不回部分；看板聚合 1000 组回「暂时办不了」、999 组照出
// 四  别的云函数（翻页上限按比例缩到 2 页验边界，源码里的上限是 200 页）：settle 库房对账、dailyExportMail changesSince 和凭证、export 名录 / 同月序号、AI 今日用量
// 桩：get() 不带 limit 只回 100 条、带 limit 最多 1000 条、多个 orderBy 第一个为主（同真机）；聚合 limit(1000) 只回前 1000 组
// 五  清单 202 尾巴（审核 cb686b3 核后）：AI data.all _id 游标上限、非字符串 _id；库原生错误回「暂时办不了」；api readAll 非字符串 _id 整次失败
// 反证：子进程里改源码（D498_PATCH），各自对应的条必须红
// 用法：node lab/d498_a24_readall_failclosed.js        （D498_CHILD=1 不跑反证）
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const FAKE_MAILER = { createTransport: () => ({ sendMail: async () => ({ messageId: 'lab' }) }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };

// 源码改写：EXTRA 是演练自己的接线（导出内部函数、注入台账、缩翻页上限），D498_PATCH 是反证
const PS = process.env.D498_PATCH ? JSON.parse(process.env.D498_PATCH) : [];
let EXTRA = [];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.concat(EXTRA).forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const API_RE = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$', EXP_RE = '[\\\\/]cloudfunctions[\\\\/]export[\\\\/]index\\.js$';
const SET_RE = '[\\\\/]cloudfunctions[\\\\/]settle[\\\\/]index\\.js$', MAIL_RE = '[\\\\/]cloudfunctions[\\\\/]dailyExportMail[\\\\/]index\\.js$';
const EVI_RE = '[\\\\/]cloudfunctions[\\\\/]dailyExportMail[\\\\/]evidence\\.js$', AI_RE = '[\\\\/]cloudfunctions[\\\\/]ai[\\\\/]index\\.js$';
const TAIL = '\nmodule.exports.__t = { readAll: readAll, aggFull: aggFull, sortByField: sortByField, emptyUnlessTooMany: emptyUnlessTooMany };\n';
EXTRA = [[API_RE, '\nfunction emptyUnlessTooMany(', TAIL + 'function emptyUnlessTooMany(']];
EXTRA.push([EXP_RE, 'async function loadPeople() {', 'module.exports.__readById = function () { return readById.apply(null, arguments); };\nasync function loadPeople() {'],
  [EXP_RE, '  for (let pg = 0; pg < 200; pg++) {\n    const d = ((await q(1000))', '  for (let pg = 0; pg < (global.__D498_RBP || 200); pg++) {\n    const d = ((await q(1000))']);   // 翻页上限可缩（x3 用 2 页验边界）
const H = require('./h83_common');
const { S, U, seed, call, stub, api, ex } = H;
const T = api.__t;
EXTRA = [[API_RE, 'const READ_ALL_PAGES = 200;', 'const READ_ALL_PAGES = 1;']];   // 第二份 api：一页就到顶，验总入口
const api1 = require('./load').load('cloudfunctions/api/index.js');
EXTRA = [[SET_RE, "      var sheets = await readSheets(event.fileID);\n      var ledger = parseWarehouseLedger(sheets);", "      var sheets = global.__D498_SHEETS || await readSheets(event.fileID);\n      var ledger = parseWarehouseLedger(sheets);"],
  [SET_RE, 'if (oi >= 200) {', 'if (oi >= 2) {'], [SET_RE, 'if (ci >= 200) {', 'if (ci >= 2) {']];
const settle = require('./load').load('cloudfunctions/settle/index.js');
EXTRA = [[MAIL_RE, 'if (pg >= 200) {', 'if (pg >= 2) {'], [EVI_RE, 'if (skip >= 20000) {', 'if (skip >= 2000) {']];
const mail = require('./load').load('cloudfunctions/dailyExportMail/index.js');
EXTRA = [];
const ai = require('./load').load('cloudfunctions/ai/index.js');
const AID_RE = '[\\\\/]cloudfunctions[\\\\/]ai[\\\\/]data\\.js$';
EXTRA = [[AID_RE, 'const ALL_PAGES = 200;', 'const ALL_PAGES = 2;']];   // 第二份 AI data：翻页上限缩到 2 页验边界（清单 202 尾巴 1）
const aiData2 = require('./load').load('cloudfunctions/ai/data.js');
EXTRA = [];
const CHILD = !!process.env.D498_CHILD;

// 桩贴近真机：get() 不带 limit 回 100 条，带了最多 1000 条；数每个集合读了几次
const Q = Object.getPrototypeOf(stub.database().collection('orders'));
const get0 = Q.get, READS = {}, FAIL = {};
Q.get = function () {
  READS[this.name] = (READS[this.name] || 0) + 1;
  if (FAIL[this.name]) return Promise.reject(Object.assign(new Error('DB_TIMEOUT -502001 collection ' + this.name), { errCode: -502001 }));   // 库的原生错误（尾巴 2 用）
  const o = this.opt || {}, lim = o.limit == null ? 100 : Math.min(o.limit, 1000);
  // 2026-10-03 3703595 起共用桩已改成第一个键为主（同真机）。原先这里为绕旧桩把 order 倒过来套，桩改后反成「最后一个键为主」，
  //   p4（公司领导已驳回最近 200 张）因此翻车。不是放宽期望：倒装去掉、期望值一字未改。
  return get0.call(new this.constructor(this.name, this.w, Object.assign({}, o, { limit: lim })));
};
const reads = c => READS[c] || 0, zero = () => Object.keys(READS).forEach(k => { delete READS[k]; });

let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const pad = (i, w) => String(i).padStart(w || 6, '0');
const SPEC = 'Φ14×9000';
const it = w => [{ spec: SPEC, pieces: 1, weight: w || 2.6 }];
const DOWN = '暂时办不了，请稍后再试';

// 二十万条的假集合：按 _id 升序现生成，不占内存里的桩（桩每次读都全表过滤排序，二十万条太慢）
function bigColl(N) {
  const id = i => 'k' + pad(i, 7);
  const lastOf = w => { if (!w) return ''; if (w._id && w._id.v !== undefined) return w._id.v; if (Array.isArray(w.v)) { for (const x of w.v) { const l = lastOf(x); if (l) return l; } } return ''; };
  const c = { reads: 0, where(w) { const last = lastOf(w); const q = { lim: 100, orderBy() { return q; }, field() { return q; }, limit(k) { q.lim = Math.min(k, 1000); return q; },
    async get() { c.reads++; const from = last ? Number(last.slice(1)) + 1 : 0; const out = []; for (let i = from; i < N && out.length < q.lim; i++) out.push({ _id: id(i) }); return { data: out }; } }; return q; } };
  return c;
}

function users() {
  S.users.push(U('bE', 'boss', { orgUnit: '贸易分公司' }), U('bP', 'boss', { orgUnit: '集采分公司' }), U('s2', 'sales', { orgUnit: '公司领导' }), U('sE', 'sales', { orgUnit: '贸易分公司' }));
}
const ord = (i, x) => Object.assign({ _id: 'x' + pad(i), code: 'SJTH-T-' + pad(i), mode: 'out', date: '2026-09-' + pad(1 + (i % 28), 2), createTime: new Date(Date.UTC(2026, 8, 1) + i * 60000),
  voided: false, items: it(), totalWeight: 2.6, salesOpenid: 'o-s2', salesManager: '人s2', orgUnit: '公司领导', party: '客户' + (i % 7) }, x || {});

(async () => {
  console.log('\n【d498】A2-4 分页读全、读不全明确失败');

  console.log('\n一 · readAll 边界');
  for (const N of [999, 1000, 1001]) {
    seed(); S.orders = []; for (let i = 0; i < N; i++) S.orders.push(ord(i));
    zero();
    const r = await T.readAll('orders', { voided: false });
    const ids = new Set(r.data.map(d => d._id));
    const want = N < 1000 ? 1 : 2;
    ok('r' + N, r.data.length === N && ids.size === N && reads('orders') === want, N + ' 条：读回 ' + r.data.length + '、不重 ' + ids.size + '、读 ' + reads('orders') + ' 次（应 ' + want + '）');
  }
  {
    const b0 = bigColl(200000), r0 = await T.readAll(b0, {});
    ok('r200000', r0.data.length === 200000 && r0.data[199999]._id === 'k0199999' && b0.reads === 201, '200000 条读全（' + r0.data.length + ' 条，读 ' + b0.reads + ' 次：200 页＋探一条）');
    const b1 = bigColl(200001);
    let e1 = null; try { await T.readAll(b1, {}); } catch (e) { e1 = e; }
    ok('r200001', !!e1 && e1.tooMany === true && e1.readDown === true && b1.reads === 201, '200001 条抛 tooMany＋readDown（' + (e1 ? e1.message : '没抛') + '），不回前二十万条');
    let e2 = null; try { T.aggFull({ list: new Array(999).fill({}) }, 'x'); } catch (e) { e2 = e; }
    let e3 = null; try { T.aggFull({ list: new Array(1000).fill({}) }, 'x'); } catch (e) { e3 = e; }
    ok('g999', !e2 && !!e3 && e3.tooMany && e3.readDown, '聚合 999 组照出、1000 组抛 tooMany＋readDown');
    const so = T.sortByField([{ _id: 'b', d: '1' }, { _id: 'a', d: '1' }, { _id: 'c', d: '2' }], 'd', 'desc').map(x => x._id).join('');
    ok('sort', so === 'cab', '同值按 _id 升序（' + so + '）');
  }

  console.log('\n二 · 本人 / 本单位的单在第 1001 条以后');
  // 2.1 qFlow：别人的 1500 张更新、本人 / 本单位的各一张最早
  seed(); users();
  S.orders = []; for (let i = 0; i < 1500; i++) S.orders.push(ord(i + 10));
  S.orders.push(ord(1, { _id: 'MINE', salesOpenid: 'o-s', createTime: new Date(Date.UTC(2026, 7, 1)) }));
  S.orders.push(ord(2, { _id: 'UNITE', salesOpenid: 'o-sE', orgUnit: '贸易分公司', createTime: new Date(Date.UTC(2026, 7, 1)) }));
  let r = await call('o-s', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
  ok('f1', r.ok && (r.data || []).length === 1 && r.data[0]._id === 'MINE', '业务经理 qFlow 第一页：本人那张（第 1502 条）在（' + (r.ok ? (r.data || []).map(x => x._id).join(',') : r.msg) + '）');
  r = await call('o-bE', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
  ok('f2', r.ok && (r.data || []).length === 1 && r.data[0]._id === 'UNITE', '贸易分公司领导 qFlow：本单位那张在、别单位的不出（' + (r.ok ? (r.data || []).map(x => x._id).join(',') : r.msg) + '）');
  r = await call('o-bt', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok('f3', r.ok && (r.data || []).length === 20, '公司领导 qFlow 照常一页 20 张');
  // 2.2 qEditedSince
  S.orders.forEach(o => { o.editCount = 1; o.lastEdit = { at: '2026-09-15T08:00:00.000Z', by: '人s2' }; });
  r = await call('o-s', { action: 'qEditedSince' });
  ok('e1', r.ok && ((r.data || {}).list || []).some(x => x.id === 'MINE') && ((r.data || {}).list || []).every(x => x.id === 'MINE'), '业务经理 qEditedSince：本人改过的那张（第 1502 条）在、别人的不出（' + (r.ok ? ((r.data || {}).list || []).length + ' 条' : r.msg) + '）');
  r = await call('o-bE', { action: 'qEditedSince' });
  ok('e2', r.ok && ((r.data || {}).list || []).length === 1 && r.data.list[0].id === 'UNITE', '贸易分公司领导 qEditedSince：只本单位那张');
  r = await call('o-bt', { action: 'qEditedSince' });
  ok('e3', r.ok && ((r.data || {}).list || []).length === 1502, '公司领导 qEditedSince 读全 1502 张（' + (r.ok ? ((r.data || {}).list || []).length : r.msg) + '）');
  // 2.3 qPlans：待审 1200 张别人的 + 本人一张；已驳回（历史档）300 张别单位更新 + 本单位一张更早
  const pl = (i, x) => Object.assign({ _id: 'p' + pad(i), code: 'JH-' + pad(i), status: 'pending', salesOpenid: 'o-s2', orgUnit: '公司领导', createTime: new Date(Date.UTC(2026, 8, 1) + i * 60000), trucks: [], direction: 'out' }, x || {});
  S.orders = [];   // 问1081-26 提速：本段只考计划分页，2.1 留下的 1502 张单不参与；留着会让公司领导每张待审计划各做一次库存聚合、每次整表深拷贝 1502 张单（占整份演练 91% 时间，单进程 138 秒）。判据一字未动
  S.plans = []; for (let i = 0; i < 1200; i++) S.plans.push(pl(i + 10));
  S.plans.push(pl(1, { _id: 'PMINE', salesOpenid: 'o-s', createTime: new Date(Date.UTC(2026, 7, 1)) }));
  for (let i = 0; i < 300; i++) S.plans.push(pl(5000 + i, { status: 'rejected' }));
  S.plans.push(pl(2, { _id: 'PUNIT', status: 'rejected', salesOpenid: 'o-sE', orgUnit: '集采分公司', stockOwner: '集采分公司', createTime: new Date(Date.UTC(2026, 7, 1)) }));
  r = await call('o-s', { action: 'qPlans', status: 'pending' });
  ok('p1', r.ok && (r.data || []).length === 1 && r.data[0]._id === 'PMINE', '业务经理待审计划：本人那张（第 1201 条）在（' + (r.ok ? (r.data || []).map(x => x._id).join(',') : r.msg) + '）');
  r = await call('o-bt', { action: 'qPlans', status: 'pending' });
  ok('p2', r.ok && (r.data || []).length === 1201, '公司领导待审计划读全 1201 张（' + (r.ok ? (r.data || []).length : r.msg) + '）');
  r = await call('o-bP', { action: 'qPlans', status: 'rejected' });
  ok('p3', r.ok && (r.data || []).length === 1 && r.data[0]._id === 'PUNIT', '集采分公司领导（计划按货主单位下推；贸易分公司领导看全部自营计划，不能当单位对照）已驳回（历史档，最近 200 张）：本单位那张（全公司第 301 张）在');
  r = await call('o-bt', { action: 'qPlans', status: 'rejected' });
  ok('p4', r.ok && (r.data || []).length === 200 && r.data.every(p => p._id !== 'PUNIT'), '公司领导已驳回只显示最近 200 张（历史档口径不变）（' + (r.ok ? r.data.length + ' 张，含 PUNIT ' + r.data.some(p => p._id === 'PUNIT') : r.msg) + '）');
  // 2.4 qSaleInvoiceDone：别人开过票的 600 张更新 + 本人一张更早
  S.orders = []; for (let i = 0; i < 600; i++) S.orders.push(ord(i + 10, { saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP' + pad(i), saleInvoiceDate: '2026-09-' + pad(1 + (i % 28), 2), saleInvoiceTotal: 100 }));
  S.orders.push(ord(1, { _id: 'IMINE', salesOpenid: 'o-s', saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FPMINE', saleInvoiceDate: '2026-08-01', saleInvoiceTotal: 100 }));
  S.orders.push(ord(2, { _id: 'IUNIT', salesOpenid: 'o-sE', orgUnit: '贸易分公司', saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FPUNIT', saleInvoiceDate: '2026-08-01', saleInvoiceTotal: 100 }));
  r = await call('o-s', { action: 'qSaleInvoiceDone' });
  ok('i1', r.ok && (r.data || []).length === 1 && r.data[0].no === 'FPMINE', '业务经理已开票：本人那张票（第 601 张）在（' + (r.ok ? (r.data || []).map(x => x.no).join(',') : r.msg) + '）');
  r = await call('o-bE', { action: 'qSaleInvoiceDone' });
  ok('i2', r.ok && (r.data || []).length === 1 && r.data[0].no === 'FPUNIT', '贸易分公司领导已开票：本单位那张在');

  console.log('\n三 · 总入口：读不全回「暂时办不了」');
  // 3.1 看板聚合 999 / 1000 组
  for (const N of [999, 1000]) {
    seed(); S.orders = []; for (let i = 0; i < N; i++) S.orders.push(ord(i, { mode: 'in', items: [{ spec: 'Φ' + pad(i, 4) + '×9000', pieces: 1, weight: 1 }] }));
    r = await call('o-bt', { action: 'qStock' });
    if (N === 999) ok('s999', r.ok === true, '看板 999 个规格照出');
    else ok('s1000', r.ok === false && r.msg === DOWN, '看板 1000 个规格（聚合只回前 1000 组）回「' + (r.msg || 'ok') + '」，不拿截掉的出数');
  }
  // 3.2 一页到顶的那份 api：1000 张照出（探一条为空），1001 张回暂时办不了
  for (const N of [1000, 1001]) {
    seed(); S.plans = []; for (let i = 0; i < N; i++) S.plans.push(pl(i));
    H.as('o-bt'); r = await api1.main({ action: 'qPlans', status: 'pending' });
    if (N === 1000) ok('t1000', r.ok && r.data.length === 1000, '上限 1 页：1000 张照出（探下一条没有）');
    else ok('t1001', r.ok === false && r.msg === DOWN, '上限 1 页：1001 张回「' + (r.msg || 'ok') + '」，不回前 1000 张');
  }

  console.log('\n四 · 别的云函数（翻页上限缩到 2 页验边界）');
  // 4.1 settle 库房对账：系统单 2000 张照对、2001 张整次失败
  const sheets = { '出库明细': [['山晋国际-承岳库出库明细'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注'], [1, '2026-09-18', '晋L65338', '螺纹钢', '16*12', 5, 12.325, '']] };
  for (const N of [2000, 2001]) {
    seed(); S.orders = []; for (let i = 0; i < N; i++) S.orders.push(ord(i));
    global.__D498_SHEETS = sheets; H.as('o-k');
    S.__env = 'cloud-test';
    r = await settle.main({ action: 'warehouseRecon', fileID: 'cloud://cloud-test.bucket/settle/test.xlsx' });
    if (N === 2000) ok('w2000', r.ok === true, '库房对账：系统单 2000 张（满 2 页、探一条为空）照对（' + (r.msg || 'ok') + '）');
    else ok('w2001', r.ok === false && r.msg === DOWN, '库房对账：2001 张回「' + (r.msg || 'ok') + '」，不拿前 2000 张报「系统没有」');
  }
  {
    seed(); S.orders = [ord(1)]; S.customer_stock_jobs = []; for (let i = 0; i < 2001; i++) S.customer_stock_jobs.push({ _id: 'j' + pad(i), status: 'completed', direction: 'out', truck: '晋测' + i, rows: [] });
    S.__env = 'cloud-test';
    H.as('o-k'); r = await settle.main({ action: 'warehouseRecon', fileID: 'cloud://cloud-test.bucket/settle/test.xlsx' });
    ok('w2001j', r.ok === false && r.msg === DOWN, '库房对账：客户存货车 2001 车回「' + (r.msg || 'ok') + '」');
    S.customer_stock_jobs.pop(); r = await settle.main({ action: 'warehouseRecon', fileID: 'cloud://cloud-test.bucket/settle/test.xlsx' });
    ok('w2000j', r.ok === true, '客户存货车 2000 车照对');
  }
  delete global.__D498_SHEETS;
  // 4.2 dailyExportMail：changesSince 老单 2000 张照算、2001 张记「没算出来」；凭证窗口 2000 张照打包、2001 张记「凭证打包失败」
  const runMail = async (N, field) => {
    seed(); S.users = []; S.plans = []; S.exports = []; S.customer_stock_ledger = []; S.customer_stock_jobs = []; S.__uploads = [];
    ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]);
    S.orders = [];
    for (let i = 0; i < N; i++) S.orders.push(field === 'old' ? ord(i, { date: '2020-01-01' }) : ord(i, { date: new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) }));
    S.__openid = '';
    const r2 = await mail.main({ Type: 'Timer' });   // 没有上一批：changesSince 从 0 算，照样读全
    if (!r2 || r2.ok !== true) return ['调用没跑通：' + JSON.stringify(r2)];   // 跑不通不许当「没记 notes」算过
    return (r2 && r2.notes) || [];
  };
  let nt = await runMail(2000, 'old');
  ok('c2000', nt.indexOf('changesSince 没算出来') < 0, 'changesSince：老单 2000 张照算（notes：' + (nt.join('；') || '无') + '）');
  nt = await runMail(2001, 'old');
  ok('c2001', nt.indexOf('changesSince 没算出来') >= 0, 'changesSince：老单 2001 张记「没算出来」');
  nt = await runMail(2000, 'new');
  ok('v2000', nt.indexOf('凭证打包失败') < 0, '凭证：窗口内 2000 张照打包');
  nt = await runMail(2001, 'new');
  ok('v2001', nt.indexOf('凭证打包失败') >= 0, '凭证：窗口内 2001 张记「凭证打包失败」（水位不前进）');
  // 4.3 export：名录 / 同月序号按 _id 读全
  seed(); S.users = []; for (let i = 0; i < 2500; i++) S.users.push(U('n' + pad(i), 'sales', { orgUnit: '贸易分公司' }));
  const ru = await ex.__readById('users', null, { _id: true, name: true });
  ok('x1', ru.length === 2500 && new Set(ru.map(u => u._id)).size === 2500, 'export readById 名录 2500 人读全（原 limit 1000）');
  S.orders = []; for (let i = 0; i < 1300; i++) S.orders.push(ord(i, { date: '2026-09-15' }));
  const ro = await ex.__readById('orders', { voided: stub.database().command.neq(true), mode: 'out', date: '2026-09-15' }, { _id: true, date: true, code: true });
  ok('x2', ro.length === 1300, 'export 同月出库单 1300 张读全（原 limit 500，序号算错）');
  global.__D498_RBP = 2;
  S.users = S.users.slice(0, 2000);
  const r3a = await ex.__readById('users', null, { _id: true }).then(d => d.length, e => 'err:' + e.message);
  S.users.push(U('zz', 'sales'));
  let e3x = null; await ex.__readById('users', null, { _id: true }).catch(e => { e3x = e; });
  delete global.__D498_RBP;
  ok('x3', r3a === 2000 && !!e3x && e3x.tooMany === true, 'export readById 上限缩到 2 页：2000 条读全（' + r3a + '）、2001 条抛 tooMany（' + (e3x ? e3x.message : '没抛') + '）');
  // 4.4 AI 今日用量：1500 条留痕全加（原只加前 1000 条，少算放行）
  seed(); S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  S.ailogs = []; for (let i = 0; i < 1500; i++) S.ailogs.push({ _id: 'l' + pad(i), openid: 'o-bt', day: today, tokens: 10 });
  H.as('o-bt'); r = await ai.main({ action: 'aiConfig' });
  ok('a1', r.ok && r.data.tokensToday === 15000, 'AI 今日用量 1500 条全加：' + (r.ok ? r.data.tokensToday : r.msg) + '（应 15000）');

  console.log('\n五 · 清单 202 尾巴（审核 cb686b3 核后）');
  // 5.1 尾巴 1：AI data.all 按 _id 游标，上限缩到 2 页：2000 条读全、2001 条 strict 抛、非 strict 回已读；_id 非字符串抛
  seed(); S.ailogs = []; for (let i = 0; i < 2000; i++) S.ailogs.push({ _id: 'l' + pad(i), day: today, tokens: 1 });
  zero();
  const ad1 = await aiData2.all('ailogs', { day: today }, { tokens: true }).then(d => d, e => e);
  ok('ad2000', Array.isArray(ad1) && ad1.length === 2000 && new Set(ad1.map(x => x._id)).size === 2000 && reads('ailogs') === 3, 'AI data.all 上限 2 页：2000 条读全（' + (Array.isArray(ad1) ? ad1.length + ' 条、读 ' + reads('ailogs') + ' 次' : ad1.message) + '）');
  S.ailogs.push({ _id: 'l' + pad(2000), day: today, tokens: 1 });
  const ad2 = await aiData2.all('ailogs', { day: today }, { tokens: true }).then(d => d, e => e);
  ok('ad2001', ad2 instanceof Error && /超过 2000 条/.test(ad2.message), 'AI data.all 2001 条 strict 抛（' + (ad2 instanceof Error ? ad2.message : '回了 ' + ad2.length + ' 条') + '），不拿前 2000 条当全量');
  const ad3 = await aiData2.all('ailogs', { day: today }, { tokens: true }, false).then(d => d.length, e => 'err:' + e.message);
  ok('ad2001s', ad3 === 2000, 'AI data.all 非 strict 照旧回已读的 2000 条（' + ad3 + '）');
  S.ailogs = [{ _id: 'l1', day: today, tokens: 1 }, { _id: 7, day: today, tokens: 1 }];
  const ad4 = await aiData2.all('ailogs', { day: today }, { tokens: true }).then(d => d, e => e);
  ok('ad_id', ad4 instanceof Error && /非字符串 _id/.test(ad4.message), 'AI data.all 有数字 _id 抛（' + (ad4 instanceof Error ? ad4.message : '回了 ' + ad4.length + ' 条') + '）');
  // 5.2 尾巴 2：库的原生错误标 readDown，总入口回「暂时办不了」，不回集合名、错误码
  seed(); S.plans = [pl(1)]; FAIL.plans = 1;
  r = await call('o-bt', { action: 'qPlans', status: 'pending' });
  ok('nd1', r.ok === false && r.msg === DOWN, 'readAll 读计划库报错：回「' + (r.msg || 'ok') + '」');
  delete FAIL.plans; S.orders = [ord(1, { editCount: 1, lastEdit: { at: '2026-09-15T08:00:00.000Z', by: '人s2' } })]; FAIL.orders = 1;
  r = await call('o-bt', { action: 'qEditedSince' });
  ok('nd2', r.ok === false && r.msg === DOWN, 'qEditedSince 读单据库报错：回「' + (r.msg || 'ok') + '」');
  r = await call('o-bt', { action: 'qLastIn' });
  ok('nd3', r.ok === false && r.msg === DOWN, 'qLastIn（全公司那支）读单据库报错：回「' + (r.msg || 'ok') + '」');
  delete FAIL.orders;
  r = await call('o-bt', { action: 'qLastIn' });
  ok('nd4', r.ok === true, 'qLastIn 库正常照出');
  // 5.3 尾巴 3：api readAll 有非字符串 _id 整次失败（游标按字符串比，数字 _id 那页之后会漏）
  seed(); S.orders = [ord(1), ord(2, { _id: 12345 })];
  const ni = await T.readAll('orders', { voided: false }).then(d => d, e => e);
  ok('ni1', ni instanceof Error && ni.readDown === true && /非字符串 _id/.test(ni.message), 'readAll 有数字 _id 抛 readDown（' + (ni instanceof Error ? ni.message : '回了 ' + ni.data.length + ' 条') + '）');
  S.plans = [pl(1), pl(2, { _id: 99 })];
  r = await call('o-bt', { action: 'qPlans', status: 'pending' });
  ok('ni2', r.ok === false && r.msg === DOWN, '计划里有数字 _id：qPlans 回「' + (r.msg || 'ok') + '」，不回部分');
  // 清单 205（审核 ec3d46a 核后必改）：数字 _id 的错同置 tooMany，经 emptyUnlessTooMany 包装的调用点（openReconExceptions）不吞成空
  S.recon_exceptions = [{ _id: 're1', status: 'open', dir: 'inn', kind: 'w' }, { _id: 123, status: 'open', dir: 'out', kind: 'w' }];
  r = await call('o-k', { action: 'qReconExceptions' });
  ok('ni3', r.ok === false && r.msg === DOWN, '对账异常里有数字 _id：qReconExceptions（emptyUnlessTooMany）回「' + (r.msg || ('ok ' + (r.data || []).length + ' 条')) + '」，不吞成空列表');
  // 2026-10-04 O4 补核（d745）：qReconExceptions 改成读失败一律照抛、不再经 emptyUnlessTooMany——N20 的探针另挂一处仍经它包装的列表（qTempGrants）
  seed(); S.plans = [pl(1, { tempGrant: { to: 'o-k', from: 'o-s' } }), pl(2, { _id: 77, tempGrant: { to: 'o-k', from: 'o-s' } })];
  r = await call('o-a', { action: 'qTempGrants' });
  ok('ni3b', r.ok === false && r.msg === DOWN, '临时授权里有数字 _id：qTempGrants（emptyUnlessTooMany）回「' + (r.msg || ('ok ' + ((r.data && r.data.items) || []).length + ' 条')) + '」，不吞成空列表');
  // qTempGrants现已直接抛读错，另直接核仍被其他调用点使用的真实吞空包装器。
  const wrapped = await T.readAll('plans', {}).catch(T.emptyUnlessTooMany).then(x => x, e => e);
  ok('ni3c', wrapped instanceof Error && wrapped.tooMany === true, 'readAll→emptyUnlessTooMany：数字_id仍抛，不吞成空');
  S.recon_exceptions = [{ _id: 're1', status: 'open', dir: 'inn', kind: 'w' }];
  r = await call('o-k', { action: 'qReconExceptions' });
  ok('ni4', r.ok === true && (r.data || []).length === 1, 'qReconExceptions 全是字符串 _id 照出（' + ((r.data || []).length) + ' 条）');

  if (!CHILD) {
    console.log('\n反证（子进程里改源码，必须红）');
    const CASES = [
      ['N1 去掉探一条', ['r200001'], [[API_RE, "  const more = ((await page(last, 1)) || {}).data || [];\n  if (!more.length) return { data: all };", '  return { data: all };']]],
      ['N2 qFlow 不下推归属', ['f1'], [[API_RE, 'base = _.and([w, sIn ? _.or([{ salesOpenid: _.in(ownSalesIds(me)) }, { mode: \'in\' }]) : { salesOpenid: _.in(ownSalesIds(me)) }]);', 'base = w;']]],   // 2026-10-10 F 路：qFlow 改游标后下推条件落在 base 上；G1：业务经理另看入库流水，下推条件随之改写
      ['N3 qFlow 不下推单位', ['f2'], [[API_RE, "base = _.and([w, orderUnitQ(unitScope(me))]);", 'base = w;']]],
      ['N4 qEditedSince 回 limit 500', ['e1', 'e3'], [[API_RE, "  if (salesScope(me)) w.salesOpenid = _.in(ownSalesIds(me));\n  const r = await readAll(ORDERS, unitScope(me) ? _.and([w, orderUnitQ(unitScope(me))]) : w, {", '  const r = await db.collection(ORDERS).where(w).limit(500).get(); if (0) ({']]],
      ['N5 qPlans 待办档回 limit 200', ['p1', 'p2'], [[API_RE, ': await readAll(PLANS, wq);', ': await db.collection(PLANS).where(w).limit(200).get();']]],
      ['N6 qPlans 历史档不下推单位', ['p3'], [[API_RE, 'const wq = psU && psU.indexOf(PS.SELF_BOOK_UNIT) < 0 ?', 'const wq = wq0; const wqOld = psU && psU.indexOf(PS.SELF_BOOK_UNIT) < 0 ?']]],
      ['N7 qSaleInvoiceDone 不下推归属', ['i1'], [[API_RE, "  if (me.role === 'sales') wq.salesOpenid = _.in(ownSalesIds(me));\n", '']]],
      ['N8 看板聚合不核满', ['s1000'], [[API_RE, "aggFull(agg, '库存按规格');", '']]],
      ['N9 库房对账满页不探', ['w2001'], [[SET_RE, "          if (!op1 || (op1.data || []).length) return { ok: false, msg: '暂时办不了，请稍后再试' };\n", '']]],
      ['N10 changesSince 满页不探', ['c2001'], [[MAIL_RE, "          if ((p1.data || []).length) throw new Error('changesSince 超过二十万条没读全');\n", '']]],
      ['N12 库房对账客户存货车满页不探', ['w2001j'], [[SET_RE, "          if (!cp1 || (cp1.data || []).length) return { ok: false, msg: '暂时办不了，请稍后再试' };\n", '']]],
      ['N13 凭证满页不探', ['v2001'], [[EVI_RE, "      if (((p1 && p1.data) || []).length) throw new Error('凭证窗口超过 20000 张单没读全');\n", '']]],
      ['N14 export readById 满页不探', ['x3'], [[EXP_RE, "  if ((((await q(1)) || {}).data || []).length) { const err = new Error(coll + ' 超过二十万条没读全'); err.tooMany = true; throw err; }\n", '']]],
      ['N11 AI 用量回前 1000 条', ['a1'], [[AI_RE, '  return (await data.all(C.logs, { openid: me._openid, day: today() }, { tokens: true })).reduce(', '  return (((await aiColl(C.logs).where({ openid: me._openid, day: today() }).field({ tokens: true }).limit(1000).get()) || {}).data || []).reduce(']]],
      ['N15 AI data.all 满页不探（当读全）', ['ad2001'], [[AID_RE, "  const more = ((await page(last, 1)) || {}).data || [];", '  const more = [];']]],
      ['N16 AI data.all 不核 _id 类型', ['ad_id'], [[AID_RE, "    if (d.some(x => !x || typeof x._id !== 'string')) throw new Error(coll + ' 有非字符串 _id，游标读不全');\n", '']]],
      ['N17 readAll 原生错误不标 readDown', ['nd1', 'nd2'], [[API_RE, 'return q.limit(n).get().catch(readDownErr);', 'return q.limit(n).get();']]],
      ['N18 qLastIn 原生错误不标 readDown', ['nd3'], [[API_RE, ".orderBy('date', 'desc').limit(1).field({ date: true }).get().catch(readDownErr);", ".orderBy('date', 'desc').limit(1).field({ date: true }).get();"]]],
      ['N19 readAll 不核 _id 类型', ['ni1', 'ni2'], [[API_RE, "    if (d.some(function (x) { return !x || typeof x._id !== 'string'; })) {", '    if (0) {']]],
      ['N20 数字 _id 不置 tooMany（被 emptyUnlessTooMany 吞空）', ['ni3c'], [[API_RE, 'err.tooMany = true; err.readDown = true; throw err; }   // 清单 205', 'err.readDown = true; throw err; }   // 清单 205']]]
    ];
    // 问1081-26 提速／拆份：二十个反证子进程互不相干，改成最多 D498_JOBS（默认 4）个并行跑，结果仍按 CASES 顺序逐条判、逐条记；
    //   D498_CASES=N3,N4 只跑点名的反证（runall 要拆多份时用）；不设则全跑。每条的判据（红的是哪几条、必须命中 want）一字未动
    const pick = process.env.D498_CASES ? process.env.D498_CASES.split(',').map(x => x.trim()) : null;
    // 问1169（审核裁，限时 300 秒不放宽）：二十个反证拆两份跑——本文件默认只跑 N1～N10（D498_PART=A），N11～N20 在 d8023_q1169_d498_partB.js（D498_PART=B）；
    //   D498_PART=ALL 全跑。正向断言两份都跑，反证一条不少、判据一字未动
    const PART = process.env.D498_PART || 'A', numOf = c => Number(c[0].split(' ')[0].slice(1));
    const inPart = c => PART === 'ALL' || (PART === 'A' ? numOf(c) <= 10 : numOf(c) > 10);
    const todo = CASES.filter(c => (!pick || pick.indexOf(c[0].split(' ')[0]) >= 0) && (pick || inPart(c)));
    if (pick && todo.length !== pick.length) { ok('cases', false, 'D498_CASES 里有不认识的反证编号：' + pick.join(',')); }
    const runOne = ([name, want, p]) => new Promise(res => {
      const kid = cp.spawn(process.execPath, [__filename], { env: Object.assign({}, process.env, { D498_CHILD: '1', D498_PATCH: JSON.stringify(p) }) });
      let so = '', se = ''; kid.stdout.on('data', d => { so += d; }); kid.stderr.on('data', d => { se = (se + d).slice(-4000); });
      kid.on('close', status => res({ name, want, status, stdout: so, stderr: se }));
    });
    const jobs = Math.max(1, Number(process.env.D498_JOBS) || 4), out = new Array(todo.length);
    let nxt = 0;
    await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async () => { while (nxt < todo.length) { const k = nxt++; out[k] = await runOne(todo[k]); } }));
    for (const o of out) {
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(s => s.slice(2));
      const hit = o.want.every(id => red.indexOf(id) >= 0);
      ok(o.name.split(' ')[0], o.status !== 0 && hit, o.name + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + (hit ? '' : '（应红 ' + o.want.join(',') + '）'));
    }
  }
  console.log(bad === 0 ? '\n✅ d498 全部通过（' + n + ' 条）' : ('\n❌ d498 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
