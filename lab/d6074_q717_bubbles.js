// -*- coding: utf-8 -*-
// d6074 · 问733 → 问766 反向：智能体首页气泡直出清单（云函数 action:'bubbles'）已整体删除（用户原话「把气泡删了吧，不留了」）。
//   本演练保留文件，断言改成「气泡不存在」：
//   1 cloudfunctions/ai/bubbles.js 文件不存在；index.js 不再 require 它、不再放行／免额度 'bubbles'
//   2 任何岗位（运维、公司领导、业务经理、分公司领导、物采、库管、客户、闻喜库）调 action:'bubbles' 都被拒（未知操作），回包里没有 bubbles 数据
//   3 伪造 role／orgUnit 也一样被拒（身份只认服务端查到的本人，这一条随气泡一起变成“没有这个入口”）
//   4 仍在的东西照旧钉着：场景表里「预付额度还剩多少」直出 getCredit、追问胶囊同字（问736）；「哪些客户还没提货」按客户合吨数（8，已批未提）与三本账隔离
// 撤修反证（把气泡加回去，演练必须变红）：m1 index.js 加回 bubbles 动作 → 2／3 红；m2 index.js 加回 require('./bubbles.js') 静态痕迹 → 1 红；
//   m3 场景问句改一个字 → 4 红；m4 已批未提不分客户汇总 → 4 红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
const IDX = 'cloudfunctions/ai/index.js', SCN = 'cloudfunctions/ai/scenes.js', OVW = 'cloudfunctions/ai/overview.js';
L.mutate({
  m1: [IDX, "const action = String(e.action || '');", "const action = String(e.action || ''); if (action === 'bubbles') return { ok: true, data: { bubbles: [{ id: 'x', text: '气泡', ask: '先处理哪个规格', kind: 'ask' }], rotateSec: 5 } };"],
  m2: [IDX, "exports.main = async (event) => {", "const BB_BACK = () => require('./bubbles.js');\nexports.main = async (event) => {"],
  m3: [SCN, "S('credit', 'getCredit', [", "S('credit', 'getCreditX', ["],
  m5: ['cloudfunctions/ai/followups.js', "ask('预付额度还剩多少', '预付额度还剩多少', 'credit'", "ask('额度够不够', '额度够不够', 'credit'"],
  m4: [OVW, "const k = CN.custOf(p) || '—'; const o = by[k]", "const k = String(Math.random()); const o = by[k]"]
});
const { ok } = L;
const Q = require('./q628_fixture');
const { S, as } = Q;
const path = require('path');
const FP = require('./load').ROOT;

function seedAll() {
  Q.seed();
  const base = S.orders.find(x => x._id === 'iZZS');
  S.users.push(Q.U('g', 'guest', { company: '甲家商贸有限公司' }), Q.U('w', 'wenxi', { orgUnit: '贸易分公司' }), Q.U('top', 'boss', { orgUnit: '公司领导' }));
  // 在库最大的规格：Φ18×9000 在库 80 吨；当日指导价 3400
  S.orders.push(Object.assign({}, base, { _id: 'iBig', code: 'RK-BIG', date: '2026-10-20', items: [{ spec: 'Φ18×9000', weight: 80, unitPrice: 3300, costPrice: 3297, price: 3300 }], totalWeight: 80 }));
  const td = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  let pd = new Date(td + 'T00:00:00Z'); while ([0, 6].indexOf(pd.getUTCDay()) >= 0) pd = new Date(pd.getTime() - 86400000);   // 周末不认价，取最近的工作日
  S.prices = [{ _id: 'pq', date: pd.toISOString().slice(0, 10), spread: 103, diameter: 18, category: '螺纹钢', mill: 3400, createTime: new Date() }];
  // 已批准未提的计划：甲家 30 吨、乙家 12.5 吨、甲家再 10 吨（甲家合 40 吨排第一）
  const p0 = S.plans.find(x => x._id === 'pZZS');
  const ap = (id, party, w) => Object.assign({}, p0, { _id: id, schemeCode: 'JH-' + id, status: 'approved', exported: false, customerName: party, customer: party, party, totalWeight: w, planDate: td });
  S.plans.push(ap('na1', '甲家商贸有限公司', 30), ap('na2', '乙家物资有限公司', 12.5), ap('na3', '甲家商贸有限公司', 10));
  S.market_quotes = [];
}

async function suite() {
  seedAll();
  const ai = Q.fresh('cloudfunctions/ai/index.js');
  const call = async (id, extra) => { as('o-' + id); return ai.main(Object.assign({ action: 'bubbles' }, extra || {})); };
  const modOf = f => { const c = require.cache[path.join(FP, 'cloudfunctions/ai/' + f)]; return c ? c.exports : Q.fresh('cloudfunctions/ai/' + f); };
  const td = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

  // 1 文件与接线都没了（静态读取走 L.src，反证改写会传到这里）
  ok(!L.fs.existsSync(path.join(FP, 'cloudfunctions/ai/bubbles.js')), '1 cloudfunctions/ai/bubbles.js 不存在');
  const idxSrc = L.src(IDX);
  ok(!/bubbles/.test(idxSrc), "1 index.js 没有 'bubbles'／bubbles.js 的任何痕迹（动作、放行、免额度、require）");

  // 2 每个岗位调 bubbles 都被拒，没有气泡数据
  for (const [id, nm] of [['a', '运维'], ['top', '公司领导'], ['sb', '业务经理'], ['bt', '分公司领导'], ['pb', '物采'], ['kb', '库管'], ['g', '客户'], ['w', '闻喜库']]) {
    const x = await call(id);
    ok(x && x.ok !== true && !(x.data && x.data.bubbles) && !JSON.stringify(x).includes('rotateSec'), '2 ' + nm + '：调 bubbles 被拒、没有气泡数据（' + JSON.stringify(x).slice(0, 70) + '）');
  }
  // 3 伪造身份
  const forged = await call('sb', { role: 'boss', orgUnit: '山晋国贸', openid: 'o-a' });
  ok(forged && forged.ok !== true && !(forged.data && forged.data.bubbles), '3 业务经理伪造 role:boss 调 bubbles：同样被拒');
  const kForged = await call('kb', { role: 'boss' });
  ok(!kForged.ok, '3 库管伪造 role:boss：被拒');

  // 4 还在的东西：额度场景直出、追问胶囊同字
  const SC = modOf('scenes.js');
  const cm = SC.match('boss', '预付额度还剩多少', ['getCredit'], false);
  ok(cm && cm.tool === 'getCredit', '4 场景表命中「预付额度还剩多少」→ getCredit（问736）');
  const cs = SC.match('sales', '预付额度还剩多少', ['getCredit'], false);
  ok(cs && cs.tool === 'getCredit', '4 业务经理问「预付额度还剩多少」→ getCredit 直出（问736）');
  ok(/S\('credit', 'getCredit', \[[^\]]*'预付额度还剩多少'/.test(L.src(SCN)), '4 场景源码里「预付额度还剩多少」挂在 getCredit 上');
  const fu = L.src('cloudfunctions/ai/followups.js');
  ok(/预付额度还剩多少/.test(fu) && !/额度够不够'/.test(fu), '4 追问胶囊标签＝「预付额度还剩多少」（不再是「额度够不够」）');

  // 8 已批未提：按客户合吨数
  as('o-sb');
  const AA = modOf('assistant.js');
  const env = ai._t.envLazy(Q.meOf('sb'));
  const nr = await AA.answer(Q.meOf('sb'), 'planProgress', { status: '已批未提' }, td, env);
  const firstRow = ((nr && nr.table) || [])[0] || {};
  ok(/已批准、还没提货的计划 3 张，共 52.500 吨，涉及 2 个客户/.test(String(nr && nr.text)) && /甲家/.test(firstRow['客户']) && String(firstRow['未提吨']) === '40.000', '8 已批未提：先甲家 40.000 吨，共 3 张 52.500 吨（' + String(nr && nr.text) + '｜' + JSON.stringify(firstRow) + '）');
  const sm = SC.match('sales', '哪些客户还没提货', ['getPlanProgress'], false);
  ok(sm && sm.tool === 'getPlanProgress' && sm.args.status === '已批未提', '5 场景表命中带上 status=已批未提');
  as('o-sh');
  const nh = await AA.answer(Q.meOf('sh'), 'planProgress', { status: '已批未提' }, td, ai._t.envLazy(Q.meOf('sh')));
  ok(!/甲家|乙家/.test(JSON.stringify(nh)), '8 本部业务经理问没提货：看不到自营客户（' + String(nh && nh.text) + '）');
}
(async () => {
  await suite();
  L.done(__filename, { m1: 1, m2: 1, m3: 1, m4: 1, m5: 1 });
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
