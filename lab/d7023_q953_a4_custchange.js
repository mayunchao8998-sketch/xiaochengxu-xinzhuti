// d7023 问953-A4 getCustChange：新客户／久未下单／月度客户数；首单日期按调用人看得到的成交单算；只给领导、运维、业务经理；不含金额。
// 反证：撤掉岗位闸、改用全库订单（不走 ownOrders）、撤掉作废过滤、首单改成末单、撤掉久未下单阈值，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/custchange.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest', 'purchase'];"],
  scope: ['cloudfunctions/ai/custchange.js', "typeof env.ownOrders === 'function' ? await env.ownOrders() : await env.orders()", "await env.orders()"],
  void: ['cloudfunctions/ai/custchange.js', "const isDeal = o => !!o && !o.voided && ", "const isDeal = o => !!o && "],
  first: ['cloudfunctions/ai/custchange.js', "if (d < c.first) { c.first = d;", "if (d > c.first) { c.first = d;"],
  idle: ['cloudfunctions/ai/custchange.js', ".filter(x => x.since >= days)", ".filter(x => x.since >= 0)"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const R = require('../cloudfunctions/ai/custchange.js');
const S = 'Φ18×9000';
const out = (code, date, c, w, extra) => Object.assign({ _id: code, code, mode: 'out', date, customerName: c, items: [{ spec: S, weight: w || 10, salePrice: 3500, saleAmount: (w || 10) * 3500 }] }, extra || {});
const mine = [
  out('A1', '2026-09-10', '甲公司'), out('A2', '2026-10-20', '甲公司'), out('A3', '2026-11-05', '甲公司'),
  out('B1', '2026-11-03', '乙公司', 20),
  out('C1', '2026-11-10', '丙公司', 5, { mode: 'direct' }),
  out('D1', '2026-08-15', '丁公司'), out('D2', '2026-09-01', '丁公司'),
  out('E1', '2026-11-02', '戊公司', 10, { voided: true }),
  out('F1', '2026-11-04', '己公司', 10, { channel: 'internal' })
];
const all = mine.concat([out('Z1', '2026-11-06', '别人的客户')]);   // 只在 env.orders（全库）里，不在调用人范围里
const env = { ownOrders: async () => mine, orders: async () => all };
(async () => {
  const q = (me, a) => R.answer(me, a || {}, '2026-11-12', env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const nw = await q(boss, { start: '2026-11-01', end: '2026-11-12' });
  const names = (nw.data.rows || []).map(x => x.name).sort().join(',');
  L.ok(nw.data.n === 2 && names === '丙公司,乙公司', '1 本月新客户＝乙、丙两家（甲首单在 9 月、丁在 8 月、作废和内部单不算）：' + nw.text + names);
  L.ok(nw.table.length === 2 && nw.table[0].客户 === '丙公司' && nw.table[0].首单日期 === '2026-11-10' && nw.table[0].首单单号 === 'C1', '2 按首单日期新到旧，带首单日和单号');
  L.ok(!/别人的客户/.test(JSON.stringify(nw)), '3 不出调用人范围外的客户');
  L.ok(/第一张成交单/.test(nw.text) && !/元|万/.test(nw.table.map(r => Object.keys(r).join('')).join('')), '4 交代新客户口径，表里没有金额列：' + nw.text);
  const first = await q(boss, { start: '2026-09-01', end: '2026-09-30' });
  L.ok(first.data.n === 1 && first.data.rows[0].name === '甲公司', '5 9 月新客户＝甲（首单 9-10），不是 11-05 的末单：' + first.text);
  const id = await q(boss, { view: 'idle', days: 30 });
  L.ok(id.data.n === 1 && id.data.rows[0].name === '丁公司' && id.data.rows[0].since === 72, '6 超过 30 天没下单＝丁（72 天）：' + id.text);
  const id8 = await q(boss, { view: 'idle', days: 8 });
  L.ok(id8.data.n === 2 && id8.data.rows[0].name === '丁公司' && id8.data.rows[1].name === '乙公司', '7 超过 8 天＝丁、乙（9 天），最久的排前：' + JSON.stringify(id8.data.rows));
  const none = await q(boss, { view: 'idle', days: 365 });
  L.ok(none.data.n === 0 && /没有/.test(none.text), '8 没有则如实说没有');
  const mo = await q(boss, { view: 'monthly', months: 3 });
  const rr = (mo.data.rows || []).map(x => [x.ym, x.active, x.fresh, x.lost].join('/')).join(' ');
  L.ok(rr === '2026-09/2/1/0 2026-10/1/0/1 2026-11/3/2/0', '9 近三个月：下单客户／新客户／上月下过本月没下：' + rr);
  L.ok(mo.table.length === 3 && mo.table[0].月份 === '2026-09' && /本月（2026-11）只算到今天/.test(mo.text), '10 月度表三行，交代本月只算到今天');
  const emp = await R.answer(boss, {}, '2026-11-12', { ownOrders: async () => [] });
  L.ok(emp.data.n === 0 && /还没有客户/.test(emp.text), '11 范围内没单子不编');
  for (const me of [{ role: 'keeper', name: 'x' }, { role: 'guest' }, { role: 'purchase', name: 'x' }, { role: 'wenxi', name: 'x' }]) {
    const x = await q(me, { view: 'idle' });
    L.ok(x.refused === true && !x.data, '12 ' + me.role + ' 被拒');
  }
  const ok = await q({ role: 'sales', name: '业务' }, { view: 'idle', days: 30 });
  L.ok(!ok.refused && ok.data.n === 1, '13 业务经理可用（范围由 ownOrders 收窄）');
  const tool = A.TOOLS.getCustChange, KW = require('../cloudfunctions/ai/toolsel.js').KW.getCustChange;
  L.ok(tool && tool.intent === 'custChange' && ['本月新客户有几个', '这个月新客户有几个', '本月新客护几个', '多久没下单的老客户有哪些', '哪些老客户很久没下单了', '久未下单的老客户', '近三个月客户数变化', '最近三个月客户数变化', '近三月客户数变动'].every(x => KW.test(x)), '14 工具与选工具词覆盖 48、49、148 的九种说法');
  L.ok(!KW.test('客户张三欠多少钱') && !KW.test('本月毛利多少'), '15 不抢别的题');
  L.done(__filename, { gate: 1, scope: 1, void: 1, first: 1, idle: 1 });
})();
