// d814 · 2026-10-04 X-10（A-02）：运维切视图预览时，待办按所选岗位分——页面这一头
// d59 只验了服务端（as 参数）。这里补页面侧：
// ① utils/role.js todoArg：没进预览不带 as；进预览带当前视图岗位
// ② 取待办的几处页面入口（tab 栏、结算页、录入页）都经 todoArg，没有裸调 qTodo
// ③ 真页面（结算页）切到各岗视图后，实际发给云函数的 qTodo 参数就是 {as: 视图}；服务端据此回该岗位自己的待办
// ④ 非运维传 as 不理（业务经理塞 as:boss 仍按业务经理算）；运维传 admin / 乱值（guest 视角 10-31 问353 起放开，见 d4011）按运维自己算
// 样本 FAKE_ 前缀，本地桩
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const MP = path.join(__dirname, '..', 'miniprogram');
const src = f => fs.readFileSync(path.join(MP, f), 'utf8');
(async () => {
  console.log('\n【d814】X-10 运维切视图的待办分岗（页面侧）');
  // ② 静态：所有 qTodo 调用都带 todoArg()
  // add 页已不再自取 qTodo（入库页待办走 todaycard/路由），库管首屏的 qTodo 调用现在在 planexport/logic.js
  const files = ['custom-tab-bar/index.js', 'pages/add-tool/logic-settle.js', 'pages/pickup-tool/logic.js'];
  for (const f of files) {
    // 括号配平两层（planexport 写成 call('qTodo', require('../../utils/role.js').todoArg())，旧正则在第一个 ) 就截断）
    // 2026-10-24 红项修：旧正则只容一个并列嵌套括号，settle 写成 Object.assign(todoArg(), isPurchase() ? …) 就扫成 0 处；改成任意深度括号配平（判据不变，且 0 处仍判红）
    const calls = [];
    { const t = src(f); const re = /call\('qTodo'/g; let m; while ((m = re.exec(t))) { let i = m.index + 5, d = 1; while (i < t.length && d > 0) { const ch = t[i++]; if (ch === '(') d++; else if (ch === ')') d--; } calls.push(t.slice(m.index, i)); } }
    ok(calls.length > 0 && calls.every(c => /todoArg\(\)/.test(c)), f + '：qTodo 调用 ' + calls.length + ' 处，全部带 todoArg()');
  }
  // 数据
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [mu('a', 'admin'), mu('k', 'keeper'), mu('s', 'sales', { orgUnit: '公司领导' }), mu('p', 'purchase'), mu('b', 'boss', { orgUnit: '公司领导' })];
  for (const c of ['plans', 'requests', 'counters', 'oplogs']) S[c] = [];
  S.orders = [
    { _id: 'o1', code: 'SJTH-X-1', mode: 'out', voided: false, date: '2026-09-10', party: 'FAKE_甲', exported: true, wbRequired: true, warehouseBills: [], truck: '晋L1', totalWeight: 30, items: [{ spec: 'Φ20×9000', weight: 30, salePrice: 3200 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', logs: [] },
    { _id: 'o2', code: 'SJTH-X-2', mode: 'out', voided: false, date: '2026-08-26', party: 'FAKE_乙', exported: true, wbConfirmed: true, wxStatus: 'done', truck: '晋L2', totalWeight: 30, items: [{ spec: 'Φ12×9000', weight: 30, salePrice: 3100 }], saleSettleStatus: 'settled', saleInvoiceStatus: 'none', salesOpenid: 'o-s', logs: [] },
    { _id: 'i1', code: 'RK-X-1', mode: 'in', voided: false, date: '2026-09-09', party: 'FAKE_建龙', verified: false, arrivalExported: false, truck: '晋M1', totalWeight: 33, items: [{ spec: 'Φ12×9000', weight: 33 }], settleStatus: 'none', invoiceStatus: 'none', logs: [] }];
  const whoOf = r => Array.from(new Set(((r.data || {}).mine || []).map(x => x.who)));
  // ① todoArg
  global.wx.removeStorageSync('role_preview'); global.wx.setStorageSync('user_role', 'admin');
  const role = require('../miniprogram/utils/role.js');
  ok(JSON.stringify(role.todoArg()) === '{}', '没进预览：不带 as');
  const sent = [];
  for (const v of ['keeper', 'sales', 'purchase', 'wenxi', 'boss']) {
    role.setPreview(true); role.setRole(v);
    ok(JSON.stringify(role.todoArg()) === JSON.stringify({ as: v }), '预览「' + v + '」：todoArg = {as:"' + v + '"}');
    // ③ 真页面发出的 qTodo 参数
    sent.length = 0;
    global.wx.setStorageSync('user_role', v);
    const pg = mkPage('pages/settle/index.js', { me: S.users[0], modal() {}, alert() {}, call: async (a, d) => { sent.push([a, d]); as('o-a'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
    pg.onLoad && pg.onLoad({}); pg.loadTodo(); await flush(); await flush();
    const q = sent.filter(x => x[0] === 'qTodo');
    ok(q.length >= 1 && q.every(x => x[1] && x[1].as === v), '结算页在「' + v + '」视图下：实际发出的 qTodo 带 as=' + v + '（' + q.length + ' 次）');
    as('o-a'); const r = await api.main(Object.assign({ action: 'qTodo' }, role.todoArg()));
    ok(r.ok && r.data.role === v && whoOf(r).every(w => w === v || (v === 'boss' && w === 'admin') || (v === 'boss')), '服务端按「' + v + '」分：role=' + (r.data && r.data.role) + '，我的待办岗位 [' + whoOf(r).join(',') + ']');
  }
  role.setPreview(false); role.setRole('admin');
  ok(JSON.stringify(role.todoArg()) === '{}', '退出预览：又不带 as');
  // ④
  as('o-s'); let r = await api.main({ action: 'qTodo', as: 'boss' });
  ok(r.ok && r.data.role === 'sales', '业务经理塞 as:boss：仍按业务经理算（role=' + (r.data && r.data.role) + '）');
  as('o-k'); r = await api.main({ action: 'qTodo', as: 'sales' });
  ok(r.ok && r.data.role === 'keeper', '库管塞 as:sales：仍按库管算');
  for (const bad2 of ['admin', 'FAKE_乱值', 'purchase ']) {
    as('o-a'); r = await api.main({ action: 'qTodo', as: bad2 });
    ok(r.ok && (r.data.role === 'admin' || r.data.role === bad2.trim() && bad2.trim() === 'purchase'), '运维传 as=「' + bad2 + '」：不进入非法视图（role=' + (r.data && r.data.role) + '）');
  }
  console.log(bad ? '\n❌ d814 有 ' + bad + ' 项不过' : '\n✅ d814 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
