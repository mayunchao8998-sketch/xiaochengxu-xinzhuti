// d7014 问953-B7 getReconEx 库房对账异常：未处理／已处理计数、台账吨对系统吨的差；只给两类领导（公司级）和运维；没记录不说「全对得上」。
// 反证：撤掉岗位闸、撤掉状态筛选、撤掉日期筛选、撤掉「差」计算，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/reconex.js', "const ROLES = ['boss', 'admin'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest', 'purchase'];"],
  status: ['cloudfunctions/ai/reconex.js', "(st === 'all' || String(x.status || 'open') === st)", "true"],
  span: ['cloudfunctions/ai/reconex.js', "(!sp || (ymd(x.date) >= sp.a && ymd(x.date) <= sp.b))", "true"],
  diff: ['cloudfunctions/ai/reconex.js', "t3(Number(x.systemW || 0) - Number(x.ledgerW || 0))", "t3(x.systemW)"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const R = require('../cloudfunctions/ai/reconex.js');
const rows = [
  { _id: 'a', status: 'open', kind: 'x', kindText: '状态与台账不一致', dir: 'out', date: '2026-11-10', truck: '晋A1', ledgerW: 30, systemW: 32.5 },
  { _id: 'b', status: 'open', kind: 'wxLate', kindText: '迟到上传', dir: 'out', date: '2026-11-05', truck: '晋A2', ledgerW: 0, systemW: 0 },
  { _id: 'c', status: 'resolved', kind: 'x', kindText: '状态与台账不一致', dir: 'inn', date: '2026-10-01', truck: '', ledgerW: 10, systemW: 10 }
];
const env = { reconEx: async () => rows };
(async () => {
  const q = (me, a, e) => R.answer(me, a || {}, '2026-11-12', e || env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await q(boss);
  L.ok(r.data.n === 2 && /未处理的库房对账异常 2 条/.test(r.text) && /状态与台账不一致 1/.test(r.text) && /迟到上传 1/.test(r.text), '1 默认只数未处理：2 条，分类计数：' + r.text);
  L.ok(r.table[0].日期 === '2026-11-10' && r.table[0]['差（吨）'] === '2.500' && r.table[0]['台账（吨）'] === '30.000', '2 最近在前，差＝系统－台账（吨 3 位）：' + JSON.stringify(r.table[0]));
  const rs = await q(boss, { status: 'resolved' });
  L.ok(rs.data.n === 1 && rs.table[0].状态 === '已处理', '3 已处理筛选');
  const al = await q(boss, { status: 'all' });
  L.ok(al.data.n === 3, '4 全部 3 条');
  const sp = await q(boss, { status: 'all', from: '2026-11-01', to: '2026-11-30' });
  L.ok(sp.data.n === 2, '5 日期筛选：11 月 2 条');
  const bad = await q(boss, { status: 'zzz' });
  L.ok(!bad.data && /未处理|状态/.test(bad.text), '6 不认的状态提示');
  const none = await q(boss, {}, { reconEx: async () => [] });
  L.ok(/没有未处理的/.test(none.text) && !/全部对得上|都对得上/.test(none.text), '7 没记录：只说没有未处理的，不说全部对得上：' + none.text);
  const down = await q(boss, {}, { reconEx: async () => { throw new Error('x'); } });
  L.ok(/查不到/.test(down.text) && !down.data, '8 读不到不报没异常');
  const adm = await q({ role: 'admin', name: '运' });
  L.ok(adm.data && adm.data.n === 2, '9 运维可看');
  for (const me of [{ role: 'sales', name: 'x' }, { role: 'keeper', name: 'x' }, { role: 'guest' }, { role: 'purchase', name: 'x' }, { role: 'boss', name: '分', orgUnit: '某分公司' }]) {
    const x = await q(me);
    L.ok(x.refused === true && !JSON.stringify(x).includes('晋A1'), '10 ' + me.role + (me.orgUnit && me.orgUnit !== '公司领导' ? '（分公司）' : '') + ' 被拒，不见车牌');
  }
  const tool = A.TOOLS.getReconEx, KW = require('../cloudfunctions/ai/toolsel.js').KW.getReconEx;
  L.ok(tool && tool.intent === 'reconEx' && /对不上/.test(tool.description) && ['账上库存和实物对得上吗', '库存对不上', '对账有没有异常'].every(x => KW.test(x)), '11 工具描述和选工具词表');
  L.done(__filename, { gate: 1, status: 1, span: 1, diff: 1 });
})();
