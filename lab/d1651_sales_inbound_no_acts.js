// d1651 · F2（10-10，审核代定 10-10 第 50 条存疑 2）：业务经理（公司领导单位，isFullUnit）看得到入库单，但对入库单没有任何动作键、调改单接口被拒；
//   分公司业务经理看不到入库单。待办（qTodo）里不出现入库单，qFlow／qOrderDoc 里能看但 acts 为空。
// 用法：node lab/d1651_sales_inbound_no_acts.js
//   撤修：D1651_REVERT=pt（放开 permtable 的 sales own 范围对入库单）或 D1651_REVERT=api（放开 actApplyRequest 对入库单的拒绝）——内存里换，盘上不动，必须红
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const MODE = process.env.D1651_REVERT || '';
const UNDO = [
  ['pt', 'permtable.js', "if (scope === 'own') return me.role !== 'sales' ||", "if (scope === 'own') return me.role !== 'sales' || (!!doc && doc.mode === 'in') ||"],
  ['pt', 'permtable.js', "(r === 'sales' ? doc.mode !== 'in' : true)", "(r === 'sales' ? true : true)"],
  ['api', 'cloudfunctions/api/index.js', "if (salesScope(me) && (order.mode === 'in' || !ownsSales(me, order))) {", "if (salesScope(me) && (!ownsSales(me, order) && order.mode !== 'in')) {"]
].filter(u => u[0] === MODE);
if (UNDO.length) {
  const swap = (t, f) => { for (const u of UNDO) if (String(f).replace(/\\/g, '/').endsWith(u[1])) { if (t.indexOf(u[2]) < 0) { console.log('撤修锚点没找到：' + u[1]); process.exit(3); } t = t.split(u[2]).join(u[3]); } return t; };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); if (typeof f !== 'string') return s; const t = swap(String(s), f); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { const t = swap(orig.call(fs, filename, 'utf8'), filename); mod._compile(t, filename); };
}
const C = require('./d1500_common'); const { seed, raw, has, S, U } = C; const ok = (c, m) => C.ok('d1651', c, m);
const PT = require('../miniprogram/utils/permtable.js');
const STATES_IN = ['purchase_settle', 'completed', 'canceled', 'exception', 'keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending'];
(async () => {
  console.log('\n【d1651】业务经理对入库单没有动作键' + (MODE ? '（撤修模式 ' + MODE + '）' : ''));
  seed();
  const inDocs = [{ _id: 'i1', mode: 'in', salesOpenid: '', orgUnit: '公司领导' }, { _id: 'i1', mode: 'in', salesOpenid: 'o-s', mine: true, orgUnit: '公司领导' }, { _id: 'i1', mode: 'in', verified: false, voided: false, settleStatus: 'unsettled' }];
  // ① PT.actionsFor：表层面，所有状态都不给
  const all = [];
  for (const who of ['s', 'e']) for (const d of inDocs) for (const st of STATES_IN) {
    const doc = Object.assign({}, d, { stCode: st });
    for (const r of PT.RULES.filter(r => r.kind === 'order' && r.states.indexOf(st) >= 0)) if (PT.can(U[who], 'order', doc, r.action, {})) all.push(who + ':' + r.action + '@' + st);
    PT.actionsFor(U[who], 'order', doc, {}).forEach(a => all.push(who + ':' + a.action));
  }
  ok(all.length === 0, '① PT.actionsFor／PT.can：业务经理（公司领导单位、分公司）对入库单任何状态、任何归属写法都没有动作键' + (all.length ? '：' + all.slice(0, 4).join(',') : ''));
  // ② 服务端各读口：看得到，但 acts 为空
  let r = await raw('s', 'qOrderDoc', { id: 'i1' });
  ok(r.ok && has(r, 'RK-G1'), '② 业务经理 qOrderDoc 看得到入库单');
  ok(r.ok && Array.isArray(r.data.acts || []) && (r.data.acts || []).length === 0 && !((r.data.order || {}).acts || []).length, '② qOrderDoc 回的 acts 为空');
  r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  const inRows = JSON.stringify(r.data || {});
  ok(r.ok && has(r, 'RK-G1') && !/"acts":\["/.test(inRows), '② 业务经理 qFlow 有入库行，且没有带动作键的 acts');
  r = await raw('s', 'qOrders', {});
  const rowIn = ((r.data || {}).rows || r.data || []).find ? (r.data.rows || r.data).find(o => o.code === 'RK-G1') : null;
  ok(r.ok && has(r, 'RK-G1') && (!rowIn || !(rowIn.acts || []).length), '② 业务经理 qOrders 入库行 acts 为空');
  r = await raw('s', 'qTodo', {});
  ok(r.ok && !has(r, 'RK-G1'), '② 业务经理待办（qTodo）里没有入库单');
  // ③ 改单接口：各类申请、各个单据动作都被拒，库里没动
  const snap = JSON.stringify(S.orders), reqN = S.requests.length;
  let accepted = [];
  for (const type of ['edit', 'void', 'unsettle', 'unseal', 'unvoid', 'correct', 'uncorrect']) {
    const x = await raw('s', 'applyRequest', { orderId: 'i1', type, reason: '演练改单', changes: { fields: { remark: 'x' } } });
    if (x.ok) accepted.push('applyRequest/' + type);
  }
  for (const rule of PT.RULES.filter(r => r.kind === 'order' && r.roles.sales)) {
    const x = await raw('s', rule.action, { id: 'i1', orderId: 'i1', reason: '演练改单', type: 'edit' });
    if (x.ok) accepted.push(rule.action);
  }
  ok(!accepted.length, '③ 业务经理对入库单调 applyRequest 各类型、表里所有 sales 能做的单据动作：全拒' + (accepted.length ? '（放行了：' + accepted.join(',') + '）' : ''));
  ok(JSON.stringify(S.orders) === snap && S.requests.length === reqN, '③ 被拒后入库单原样、没有生成改单申请');
  // ④ 分公司业务经理：看不到入库单
  seed(); S.orders.find(o => o._id === 'o1').orgUnit = '电商分公司'; S.orders.find(o => o._id === 'o1').salesOpenid = 'o-e';
  r = await raw('e', 'qOrderDoc', { id: 'i1' }); ok(!r.ok && !has(r, 'RK-G1'), '④ 分公司业务经理 qOrderDoc 取不到入库单');
  r = await raw('e', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 }); ok(r.ok && !has(r, 'RK-G1'), '④ 分公司业务经理 qFlow 没有入库行');
  r = await raw('e', 'qTodo', {}); ok(r.ok && !has(r, 'RK-G1'), '④ 分公司业务经理待办没有入库单');
  r = await raw('e', 'applyRequest', { orderId: 'i1', type: 'edit', reason: '演练改单', changes: { fields: { remark: 'x' } } }); ok(!r.ok, '④ 分公司业务经理调改单接口被拒');
  C.done('d1651');
})();
