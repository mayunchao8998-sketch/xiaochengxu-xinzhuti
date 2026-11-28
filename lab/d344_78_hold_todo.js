// d344 · 2026-09-26 代码：第 78 条（规格-78）d338 之外的代码侧断言——待办那一行、宿主拦截、待核再点、不入必填原因、建单失败回退、
// B1-6 迟到上传记差异、confirmCustStock 占单失手 / 台账撞主键不卡死
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const sdb = require('wx-server-sdk').database();
const MP = p => fs.readFileSync(path.join(__dirname, '../miniprogram', p), 'utf8');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
const OLD = ev => Object.assign({ _fv: undefined }, ev);
const NEW = ev => Object.assign({ _fv: 2 }, ev);
const msgOf = r => r ? (r.ok ? 'ok' + (r.data && r.data.already ? '·already' : '') : r.msg) : 'undefined';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const SP = 'Φ16×9000';
const A = '山西立昂钢铁有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('k2', 'keeper'), U('admin', 'admin'), U('s', 'sales', { orgUnit: '公司领导' }),
    U('w', 'wenxi'), U('bb', 'boss', { orgUnit: '运城分公司' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  S.reqResults = []; S.diff_cases = []; S.recon_exceptions = []; S.inbound_holds = [];
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.switches = [{ _id: 'newGate', open: true }];
  S.__sent = [];
}
const INO = photos => ({ mode: 'in', date: '2026-09-24', party: '建龙', truck: '晋A00009', ticketNo: '', photos: photos || ['cloud://in/p1.jpg'], items: [{ spec: SP, cat: '螺纹钢', weight: 30, pieces: 15 }] });
const hold0 = () => (S.inbound_holds || [])[0] || {};
const todoRow = async (who, fe) => { as(who); const r = await api.main((fe || NEW)({ action: 'qTodo' })); return (((r.data || {}).mine) || []).filter(x => x.go === 'inboundHold')[0] || null; };

(async () => {
  console.log('\n【d344】第 78 条 · 旧版登记待核的待办、宿主、回退；B1-6 记差异；确认入账占单');

  console.log('\n① 待办那一行（审核 5eb ③）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const r2 = await todoRow('o-k2');
  ok(!!r2 && r2.label === '旧版登记待核' && r2.n === 1 && r2.weight === 30 && r2.chain === 'buy' && r2.hint === '' && (r2.items || [])[0] && r2.items[0].code === '晋A00009' && r2.items[0].party === 'k · 30 吨' && r2.items[0].photos.length === 1,
    '78-T1 另一位库管的待办：「旧版登记待核」1 笔 · 30 吨，items 带车号、提交人 · 吨、明细和照片（' + JSON.stringify(r2 && { n: r2.n, w: r2.weight, it: (r2.items || [])[0] && r2.items[0].party }) + '）');
  ok(!(await todoRow('o-k')), '78-T2 原提交人的待办里不出这一条（一条不剩整张卡不出）');
  ok(!!(await todoRow('o-boss')) && !!(await todoRow('o-admin')), '78-T3 公司领导、运维的待办里有');
  ok(!(await todoRow('o-bb')) && !(await todoRow('o-s')) && !(await todoRow('o-w')), '78-T4 分公司领导、业务经理、闻喜库的待办里没有');
  ok(!(await todoRow('o-k2', OLD)), '78-T5 旧前端不下发（认不得新 go）');

  console.log('\n② 待核再点、不入必填原因');
  await call('o-k', OLD({ action: 'addOrder', order: INO(['cloud://in/p1.jpg', 'cloud://in/p2.jpg']) }));
  ok((S.inbound_holds || []).length === 1 && hold0().seen === 2 && JSON.stringify(hold0().order.photos) === JSON.stringify(['cloud://in/p1.jpg', 'cloud://in/p2.jpg']),
    '78-H1 同一登记再点、多带一张照片：仍 1 条，seen 2，照片取并集（' + JSON.stringify(hold0().order && hold0().order.photos) + '）');
  const rn = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hold0()._id, pass: false, reason: '' }));
  ok(!rn.ok && hold0().status === 'open', '78-H2 「不入」没写原因：拒，仍待核（' + msgOf(rn) + '）');
  const rw = await call('o-w', OLD({ action: 'addOrder', order: INO() }));
  ok(!rw.ok && (S.inbound_holds || []).length === 1, '78-H3 闻喜库的旧前端入库登记不进待核（' + msgOf(rw) + '）');
  const rsl = await call('o-s', OLD({ action: 'addOrder', order: INO() }));
  ok(!rsl.ok && (S.inbound_holds || []).length === 1, '78-H4 业务经理的旧前端入库登记不进待核（' + msgOf(rsl) + '）');

  console.log('\n③ 建单失败回退成待核');
  const C0 = sdb.collection;
  sdb.collection = function (n) { const c = C0.call(this, n); if (n === 'orders') c.add = async () => { const e = new Error('database request timeout (d344)'); e.errCode = -501001; throw e; }; return c; };
  const rf = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hold0()._id, pass: true }));
  sdb.collection = C0;
  ok(!rf.ok && hold0().status === 'open' && !hold0().orderId && S.orders.length === 0, '78-H5 核「入库」建单失败：待核那条回退成待核，不留「已入却没单」（' + msgOf(rf) + '，现 ' + hold0().status + '）');
  const rg = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hold0()._id, pass: true }));
  const o1 = S.orders[0] || {};
  ok(rg.ok && hold0().status === 'done' && hold0().orderId === o1._id && o1.source === 'oldHold' && o1.holdId === hold0()._id && o1._openid === 'o-k' && o1.operator === 'k' && /旧版登记，k 提交/.test(JSON.stringify(o1.logs)),
    '78-H6 回退后再核：建 1 张，单上记 source oldHold、holdId、登记人是原提交人，日志写「旧版登记，k 提交，… 核后入库」（' + msgOf(rg) + '）');
  ok(!(await todoRow('o-k2')), '78-H7 核完：待办这一行不再出');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const rcc = await Promise.all([call('o-k2', NEW({ action: 'reviewInboundHold', id: hold0()._id, pass: true })), call('o-admin', NEW({ action: 'reviewInboundHold', id: hold0()._id, pass: true }))]);
  ok(S.orders.length === 1 && rcc.filter(x => x.ok).length === 1 && hold0().status === 'done', '78-H8 待核那条还开着时两人并发点「入库」：条件更新占住只放一个，1 张（' + rcc.map(msgOf).join(' / ') + '）');

  console.log('\n④ B1-6 迟到上传记差异（审核回第 61 条）');
  seed();
  S.orders = [{ _id: 'O1', code: 'SJTH-O1', mode: 'out', voided: false, date: '2026-09-24', party: A, truck: '晋B11111', exported: true, wbRequired: true, wenxiBills: [], warehouseBills: [], salesOpenid: 'o-s', orgUnit: '公司领导',
    items: [{ spec: SP, cat: '螺纹钢', weight: 20, pieces: 10, truck: '晋B11111', salePrice: 3000, saleAmount: 60000 }], totalWeight: 20, totalPieces: 10, totalSale: 60000, logs: [] }];
  const WX = pcs => OLD({ action: 'uploadWenxiBill', id: 'O1', truck: '晋B11111', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: pcs }] });
  await call('o-w', WX(9));
  await call('o-k', NEW({ action: 'uploadWarehouseBill', id: 'O1', files: ['cloud://x/k.jpg'], billNo: 'CK-9', truck: '晋B11111', rows: [{ spec: SP, weight: 19.2, pieces: 10 }] }));
  const rl = await call('o-w', WX(8));
  const rx = (S.recon_exceptions || []).filter(x => x._id === 'wxlate_O1_晋B11111');
  ok(!rl.ok && rl.msg === '库管已改过这车的出库单，已转库管核' && rx.length === 1 && rx[0].status === 'open' && rx[0].seen === 1 && ((rx[0].last || {}).rows || [])[0].pieces === 8,
    '78-L1 迟到上传：回「库管已改过这车的出库单，已转库管核」，recon_exceptions 记 1 条（稳定 _id、原样实发 8 件）（' + msgOf(rl) + '）');
  await call('o-w', WX(7));
  const rx2 = (S.recon_exceptions || []).filter(x => x._id === 'wxlate_O1_晋B11111');
  ok(rx2.length === 1 && rx2[0].seen === 2 && rx2[0].last.rows[0].pieces === 7, '78-L2 同一车再来：仍 1 条，seen 2，留最后一次内容');
  S.orders[0].retakes = [{ truck: '晋B11111', status: 'agreed', groups: ['bill', 'stamp', 'head', 'tail'] }];
  const rr = await call('o-w', OLD({ action: 'uploadWenxiBill', id: 'O1', truck: '晋B11111', bill: ['b2'], stamp: ['s2'], head: ['h2'], tail: ['t2'], pieces: [{ spec: SP, pieces: 9 }] }));
  ok(rr.ok, '78-L3 库管同意重拍的照旧能传（正路）（' + msgOf(rr) + '）');

  console.log('\n⑤ confirmCustStock 占单');
  const CSJ = x => Object.assign({ _id: 'C2', code: 'KH-C2', direction: 'in', truck: '晋A70001', customerOpenid: 'o-g', customerName: '张客户', company: A, companyKey: A,
    rows: [{ spec: SP, cat: '螺纹钢', pieces: 9, weight: 23.427 }], logs: [], date: '2026-09-24', status: 'keeper_confirm', rev: 3, actualRows: [{ spec: SP, pieces: 9, weight: 23.427 }] }, x || {});
  seed(); S.customer_stock_jobs = [CSJ()];
  const lk = require(path.join(__dirname, '../cloudfunctions/api/custstock.js')).lineKeyOf('in', SP, '', '');
  S.customer_stock_ledger = [{ _id: 'cc_C2_' + lk + '_v3', jobId: 'C2', spec: SP, weight: 1, pieces: 1, direction: 'in' }];
  const rc = await call('o-k', NEW({ action: 'confirmCustStock', id: 'C2' }));
  const jc = S.customer_stock_jobs[0];
  ok(!rc.ok && rc.msg === '这笔业务刚被处理过，请刷新' && jc.status === 'keeper_confirm' && S.customer_stock_ledger.length === 1,
    '78-K1 台账行撞固定 _id：整个事务回滚（单仍待确认、台账不多），回中文不回主键冲突（' + msgOf(rc) + '）');
  S.customer_stock_ledger = [];
  const rc2 = await call('o-k', NEW({ action: 'confirmCustStock', id: 'C2' }));
  ok(rc2.ok && S.customer_stock_jobs[0].status === 'completed' && S.customer_stock_ledger.length === 1 && /_v4$/.test(S.customer_stock_ledger[0]._id),
    '78-K2 占单后没办成不卡死：再确认重新读版本、重新占，办成（台账 _id ' + (S.customer_stock_ledger[0] || {})._id + '）（' + msgOf(rc2) + '）');
  seed(); S.customer_stock_jobs = [CSJ({ rev: undefined })];
  delete S.customer_stock_jobs[0].rev;
  const rc3 = await call('o-k', NEW({ action: 'confirmCustStock', id: 'C2' }));
  ok(rc3.ok && S.customer_stock_ledger.length === 1 && /_v0$/.test(S.customer_stock_ledger[0]._id), '78-K3 老单没 rev：按 0 占单、办成（' + msgOf(rc3) + '）');

  console.log('\n⑥ 前端宿主');
  const hosts = ['pages/mine/index', 'pages/add/index', 'pages/add-tool/index'];
  ok(hosts.every(h => /"inbound-hold-sheet": "\/pages\/add-tool\/sheets\/inbound-hold-sheet\/index"/.test(MP(h + '.json')) && /<inbound-hold-sheet show="\{\{ihOpen\}\}"/.test(MP(h + '.wxml'))),
    '78-F1 三个宿主（我的、入库、入库工具页）都挂了 inbound-hold-sheet');
  ok(/ds\.go === 'inboundHold'\) \{ this\.setData\(\{ ihOpen: true/.test(MP('pages/mine/index.js')) && /ds\.go === 'inboundHold'\) \{ this\.setData\(\{ ihOpen: true/.test(MP('pages/add-tool/logic.js')),
    '78-F2 宿主 goTodo 在 goTodoNav 之前拦下 inboundHold，就地开弹层');
  ok(/inboundHold:\s*'\/pages\/mine\/index'/.test(MP('utils/todonav.js')), '78-F3 todonav 兜底登了 inboundHold');
  const cw = MP('pages/add-tool/sheets/inbound-hold-sheet/index.wxml');
  ok(/title="旧版登记待核"/.test(cw) && /mask-close="\{\{false\}\}"/.test(cw) && />不入</.test(cw) && /'入库'/.test(cw), '78-F4 弹层：标题「旧版登记待核」、遮罩不关、「不入」「入库」两个按钮');

  console.log('\n' + (bad ? '❌ d344 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d344 全部通过（' + good + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
