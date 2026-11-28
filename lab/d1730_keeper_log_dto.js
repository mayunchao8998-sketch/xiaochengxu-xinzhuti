// d1730 · 2026-10-10 L 路（Codex 终审 P1-1）：库管经操作日志拿到销售结算价
//   用真写入逻辑造数：业务经理调 settleSale（直发单）、issueSaleBill（提货单），日志、单头、行上的钱全由服务端写出，不手捏。
//   needle：结算价 3777／5151、合计 7554／10302、价差 754／…（用不会跟时间戳撞的写法）。
//   l1 库管读每个读口（详情、列表、流水、搜索、看板、待办、结算单、申请、通知、台账、导出）整个 JSON 递归扫，找不到任何 needle，也不出钱字段名
//   l2 日志 DTO：库管详情的 logs 保留动作名、时间、经办标识，钱类事件 note 为空；非钱类白名单动作 note 原样
//   l3 授权岗位（领导、业务经理本人、运维、物采）读到的日志与库里原日志逐条相同
//   l4 库里权威日志未被改（settleSale 的日志 note 仍是原文）
// 撤修再红：D1730_REVERT=1 把本次修复在内存里换回修前原文再跑（盘上不动），必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D1730_REVERT === '1';
const ORIG_NOMONEY = fs.readFileSync(path.join(__dirname, '_d1730_orig_keepernomoney.txt'), 'utf8');
if (REVERT) {
  // 2026-10-23 问092-18：日志 DTO 与 keeperNoMoney 搬进了 cloudfunctions/api/proj.js，撤修改在 proj.js 上做（段尾锚点换成 module.exports；被撤掉的名字补 var 占位，别让导出表先抛错）
  const hit = f => String(f).replace(/\\/g, '/').endsWith('cloudfunctions/api/proj.js');
  const swap = t => {
    const a = t.indexOf('// 2026-10-10 L 路（Codex 终审 P1-1）：岗位日志 DTO'), bEnd = t.indexOf('\nmodule.exports = {');
    if (a < 0 || bEnd < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.slice(0, a) + 'var KEEPER_LOG_NOTE_OK, KEEPER_LOG_ROLE_OK, KEEPER_DEEP_MONEY, keeperLogs, keeperDeep;\n' + ORIG_NOMONEY + '\n' + t.slice(bEnd);
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !hit(f)) return s;
    const t = swap(String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { if (!hit(filename)) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const L = require('./load');
const { load, stub, S, as } = L;
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true }
};
const SPEC = 'Φ16×9000';
// needle：数字前后不是数字或小数点（躲开时间戳毫秒）
const NEEDLES = ['3777', '5151', '7554', '10302', '754', '8888'];
const reOf = n => new RegExp('(?<![\\d.])' + n + '(?![\\d])');
const KEYS = ['"costPrice"', '"costAmount"', '"salePrice"', '"saleAmount"', '"totalSale"', '"saleQuoteTotal"', '"saleDiffAmount"', '"quotePrice"', '"priceDiff"', '"saleSettlePrice"'];
const leak = s => NEEDLES.filter(n => reOf(n).test(s)).concat(KEYS.filter(k => s.indexOf(k) >= 0));
function seed() {
  const T = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', createTime: T, totalPieces: 14, exported: true, payStatus: 'unpaid', logs: [] };
  S.orders = [
    Object.assign({}, base, { _id: 'd1', code: 'ZF-L1', mode: 'direct', truck: '晋A77660', totalWeight: 2, items: [{ spec: SPEC, weight: 2, pieces: 14, salePrice: 3400, quotePrice: 3400 }] }),
    Object.assign({}, base, { _id: 'd2', code: 'TH-L2', mode: 'out', wxStatus: 'done', truck: '晋A77661', totalWeight: 2, items: [{ spec: SPEC, weight: 2, pieces: 14, salePrice: 3400, quotePrice: 3400 }],
      logs: [{ t: T, by: '库管甲', byRole: 'keeper', act: '登记出库单', note: '车号 晋A77661　1 行　合计 2 吨' }] }),
    Object.assign({}, base, { _id: 'd3', code: 'TH-L3', mode: 'out', wxStatus: 'done', truck: '晋A77662', totalWeight: 2, items: [{ spec: SPEC, weight: 2, pieces: 14, salePrice: 3400, quotePrice: 3400, lineId: 'l3' }] })
  ];
  S.orders.push(require('./lossfix').order());   // 问055～057：补带成本底货
  S.plans = []; S.prices = [{ _id: 'pr1', date: '2026-09-01', spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3700, price: 3690 }], createTime: T }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a, _fv: 2 }, d || {})); }
async function sheets(who, ev) {
  as(U[who]._openid);
  const r = await exFn.main(ev);
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', text: '' };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  return { text: JSON.stringify(wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))) };
}
// 真写入：业务经理调 settleSale（直发）与 issueSaleBill（提货单）
async function realWrites() {
  seed();
  const r1 = await raw('s', 'settleSale', { id: 'd1', price: 3777 });
  const r2 = await raw('s', 'issueSaleBill', { id: 'd2', rows: [{ spec: SPEC, weight: 2, price: 5151 }] });
  const r3 = await raw('s', 'applyRequest', { orderId: 'd3', type: 'edit', reason: '客户要求改单', changes: { fields: {}, items: [{ spec: SPEC, weight: 2, pieces: 14, salePrice: 8888, lineId: 'l3' }] } });
  ok('l0', r3 && r3.ok && S.requests.length === 1, '真写入：业务经理提改价申请（价 8888 进申请快照；' + JSON.stringify(r3 && r3.msg) + '）');
  return [r1, r2];
}
async function main() {
  const [w1, w2] = await realWrites();
  ok('l0', w1 && w1.ok && w2 && w2.ok, '真写入：settleSale／issueSaleBill 都成功（' + JSON.stringify([w1 && w1.msg, w2 && w2.msg]) + '）');
  const dump = JSON.stringify(S.orders.map(o => o.logs));
  ok('l0', /3777/.test(dump) && /5151/.test(dump), '库里原日志 note 带结算价（造数是真写入出来的）');
  const saved = JSON.parse(JSON.stringify(S));
  const snap = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); Object.assign(S, JSON.parse(JSON.stringify(saved)), {}); S.orders.forEach(o => { o.createTime = new Date(o.createTime); (o.logs || []).forEach(l => { l.t = new Date(l.t); }); }); };
  const m = sh(-1).slice(0, 7);
  const PROBES = [
    ['qOrderDoc 直发', 'qOrderDoc', { id: 'd1' }], ['qOrderDoc 出库', 'qOrderDoc', { id: 'd2' }], ['qOrderDoc 申请中', 'qOrderDoc', { id: 'd3' }],
    ['qOrders', 'qOrders', {}], ['qOrders 日期', 'qOrders', { dateFrom: sh(-3), dateTo: today }],
    ['qFlow 游标', 'qFlow', { start: sh(-30), end: today, cur: null }], ['qFlow 老翻页', 'qFlow', { start: sh(-30), end: today, page: 0 }], ['qFlow ids', 'qFlow', { ids: ['d1', 'd2'] }],
    ['qSearch 单号', 'qSearch', { kind: 'no', q: 'ZF-L1' }], ['qSearch 出库', 'qSearch', { kind: 'no', q: 'TH-L2' }], ['qSearch 车号', 'qSearch', { kind: 'truck', q: '晋A77660' }], ['qSearch 客户', 'qSearch', { kind: 'cust', q: '客户甲' }], ['qSearch 规格', 'qSearch', { kind: 'spec', q: 'Φ16' }],
    ['qBoot', 'qBoot', { today: today }], ['qPageBoot', 'qPageBoot', { today: today }], ['qPrices', 'qPrices', {}],
    ['qSettleDoc', 'qSettleDoc', { no: 'XS-L2' }], ['qSettleDoc 单号', 'qSettleDoc', { id: 'd2' }], ['qSettled', 'qSettled', { start: sh(-30), end: today }],
    ['qStock', 'qStock', { start: sh(-30), end: today }], ['qLedger', 'qLedger', { start: sh(-30), end: today }], ['qUnitCost', 'qUnitCost', { today: today }], ['qUnitWeek', 'qUnitWeek', { today: today }],
    ['qMonthStats', 'qMonthStats', { month: m }], ['qTodo', 'qTodo', {}], ['qBinder', 'qBinder', { ym: m }], ['qLastIn', 'qLastIn', {}], ['qBatchPnl', 'qBatchPnl', { start: sh(-30), end: today }],
    ['qSaleUnsettled', 'qSaleUnsettled', {}], ['qSaleUninvoiced', 'qSaleUninvoiced', {}], ['qSaleInvoiceDone', 'qSaleInvoiceDone', {}], ['qEditedSince', 'qEditedSince', {}], ['qSealable', 'qSealable', {}],
    ['qTrace', 'qTrace', { code: 'ZF-L1' }], ['qTrace 车', 'qTrace', { truck: '晋A77660' }], ['qVehicle', 'qVehicle', { truck: '晋A77660' }], ['qPendingReq', 'qPendingReq', { id: 'd3' }],
    ['listRequests', 'listRequests', {}], ['listRequests 全', 'listRequests', { status: 'all' }], ['resolveBiz', 'resolveBiz', { bizType: 'order', bizId: 'd1' }], ['resolveBiz 单号', 'resolveBiz', { bizType: 'order', code: 'ZF-L1' }],
    ['qNotices', 'qNotices', {}], ['qNoticeCount', 'qNoticeCount', {}], ['qMyRecentOps', 'qMyRecentOps', {}], ['qPlans', 'qPlans', { status: 'approved' }], ['getConfig', 'getConfig', {}],
    ['qCustHeld', 'qCustHeld', {}], ['qReconExceptions', 'qReconExceptions', {}], ['qWenxiTasks', 'qWenxiTasks', {}], ['qMillStock', 'qMillStock', {}]
  ];
  console.log('l1 库管各读口：递归扫整个返回体');
  const deny = [];
  for (const [name, a, d] of PROBES) {
    snap();
    let x; try { x = await raw('k', a, d); } catch (err) { x = { ok: false, msg: '抛错：' + err.message }; }
    if (!x || !x.ok) { deny.push(name); continue; }
    const l = leak(JSON.stringify(x.data));
    ok('l1', !l.length, '库管 ' + name + (l.length ? ' 漏：' + l.join('、') : ' 无钱'));
  }
  console.log('  （库管被拒或无此口、不算漏：' + deny.join('、') + '）');
  for (const [nm, ev] of [['流水表', { type: 'flow', start: sh(-30), end: today }], ['台账', { type: 'ledger', start: sh(-30), end: today }], ['提货申请单', { type: 'outbill', orderId: 'd2' }],
    ['提货申请单批量', { type: 'pickup', start: sh(-30), end: today }], ['结算单', { type: 'salebill', orderId: 'd2' }], ['资料夹', { type: 'binder', ym: m }]]) {
    snap();
    const k = await sheets('k', ev);
    if (k.err) { console.log('  （库管导' + nm + '被拒：' + k.err + '）'); continue; }
    const l = leak(k.text);
    ok('l1', !l.length, '库管导' + nm + (l.length ? ' 漏：' + l.join('、') : ' 无钱'));
  }
  {
    snap();
    const q = await raw('k', 'qPendingReq', { id: 'd3' });
    const t = JSON.stringify(q.data || null);
    ok('l1', q.ok && /客户要求改单/.test(t), '库管 qPendingReq 确实读到了这条申请（扫描不是空扫）；改价内容 8888 不在其中：' + !/8888/.test(t));
    snap();
    const b = await raw('b', 'qPendingReq', { id: 'd3' });
    console.log('  （参考：公司领导读同一条是否含 8888：' + /8888/.test(JSON.stringify(b.data || null)) + '）');
  }
  // l2 日志 DTO
  console.log('l2 日志 DTO');
  {
    snap();
    const d1 = await raw('k', 'qOrderDoc', { id: 'd1' }), d2 = await raw('k', 'qOrderDoc', { id: 'd2' });
    const lg1 = ((d1.data || {}).order || {}).logs || [], lg2 = ((d2.data || {}).order || {}).logs || [];
    const a1 = lg1.find(l => l.act === '回填销售结算价'), a2 = lg2.find(l => l.act === '开销售结算单'), a3 = lg2.find(l => l.act === '登记出库单');
    ok('l2', !!a1 && !a1.note && !!a1.t && !!a1.by && a1.byRole === 'sales', '结算价日志留动作名、时间、经办标识，note 为空');
    ok('l2', !!a2 && !a2.note && !!a2.t && !!a2.by, '开销售结算单日志同样裁掉 note');
    ok('l2', !!a3 && /1 行\s+合计 2 吨/.test(a3.note), '登记出库单（非钱类白名单）note 原样保留');
  }
  // l3 授权岗位
  console.log('l3 授权岗位日志零变化');
  for (const who of ['b', 'a', 's']) {
    snap();
    const want = JSON.stringify(S.orders.find(o => o._id === 'd1').logs.map(l => [l.act, l.note]));
    const x = await raw(who, 'qOrderDoc', { id: 'd1' });
    const got = JSON.stringify((((x.data || {}).order || {}).logs || []).map(l => [l.act, l.note]));
    ok('l3', x.ok && got === want && /3777/.test(got), U[who].role + ' 读到的结算日志与库里一致（含 3777）');
  }
  {
    snap();
    const x = await raw('b', 'qOrderDoc', { id: 'd2' });
    ok('l3', x.ok && JSON.stringify(x.data).indexOf('priceDiff') >= 0, '公司领导详情行上仍有 priceDiff（授权岗位不裁）');
  }
  // l4 权威日志不动
  console.log('l4 库里原日志不动');
  {
    snap();
    await raw('k', 'qOrderDoc', { id: 'd1' }); await raw('k', 'qFlow', { ids: ['d1', 'd2'] });
    const o = S.orders.find(o => o._id === 'd1');
    ok('l4', (o.logs || []).some(l => l.act === '回填销售结算价' && /3777/.test(l.note)) && o.items[0].priceDiff !== undefined, '库管读过之后库里 note 与 priceDiff 仍在');
  }
  // l5 超深嵌套：钱字段埋在 8 层以下也不下发（审核 10-11 补：原先超过 8 层原样放行）
  console.log('l5 超深嵌套不漏钱');
  {
    snap();
    const o = S.orders.find(o => o._id === 'd1');
    let deep = { salePrice: 3999, keep: 'x' }; for (let i = 0; i < 12; i++) deep = { n: deep };
    o.salesFix = deep;
    const k = await raw('k', 'qOrderDoc', { id: 'd1' }), b = await raw('b', 'qOrderDoc', { id: 'd1' });
    ok('l5a', k.ok && JSON.stringify(k.data).indexOf('3999') < 0, '库管详情里 12 层深的 salePrice 不下发');
    ok('l5b', b.ok && JSON.stringify(b.data).indexOf('3999') >= 0, '公司领导详情里同一处仍在（授权岗位不裁）');
    delete o.salesFix;
  }
  console.log(bad ? ('d1730 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d1730 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
