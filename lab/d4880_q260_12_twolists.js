// -*- coding: utf-8 -*-
// d4880 · 问260-1／260-2 人名两册并查：问句里的名字既是业务经理又是客户时，程序出选项卡，不让模型猜。
// 判什么（整句入口，不是只测工具参数）：
//   ① 运维问「张伟本月卖了多少」「张伟的欠款」「张伟的毛利」：答里必须同时有「业务经理」和「客户」两种选项，且不出现任何金额数字（没猜）；
//   ② 只在业务经理名册里的人（王志）问句不追问；只在客户里的名字不追问（防空判）；
//   ③ 重名业务经理（李杰×2）问句追问带单位；
//   ④ 反证：D4880_MUT=nolist 把认名层的客户名单读空，①必须变红；D4880_MUT=noambig 撤掉补查路径的认名接线，①「张伟的欠款」必须变红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const LD = require('./load');
const MUT = process.env.D4880_MUT || '';
if (MUT === 'noambig') {   // 反证：加载 index.js 时把补查的认名接线撤掉
  const _l = LD.load;
  LD.load = (rel, o) => (/cloudfunctions\/ai\/index\.js$/.test(rel) ? _l(rel, { replace: [{ from: 'if (rt) rt.args = (await ambigArgs(rt)).args;', to: '' }, { from: 'rf.args = (await ambigArgs(rf)).args;', to: '' }] }) : _l(rel, o));
}
const { ai, S, as, d, seed, fake } = require('./d2050_common');
if (MUT === 'nolist') { const NE = require('../cloudfunctions/ai/nameenv.js'); const o = NE.sources; NE.sources = async (...a) => { const r = await o(...a); return Object.assign({}, r, { custNames: [] }); }; }
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '贸易分公司' });
const OUT = (id, party, who) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(2), party: party, truck: '晋A' + id, salesOpenid: 'o-' + who, salesManager: who, orgUnit: '公司领导', totalWeight: 20, items: [{ spec: 'Φ16×9000', weight: 20, salePrice: 3300, saleAmount: 66000 }] });
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('lj1', '李杰', 'sales'), U('lj2', '李杰', 'sales', '集采'), U('zw', '张伟', 'sales', '公司领导'), U('wz', '王志', 'sales', '公司领导'));
    S2.orders.push(OUT('z1', '张伟', 'zw'), OUT('c1', '丙客户有限公司', 'wz'));
  });
}
async function q(text) { mk(); as('o-ad'); fake([{ say: '好的。' }], {}); return JSON.stringify(await ai.main({ action: 'assistant', question: text })).replace(/\\"/g, '"'); }
(async () => {
  for (const t of ['张伟本月卖了多少', '张伟的欠款', '张伟的毛利']) {
    const r = await q(t);
    ok(/业务经理/.test(r) && /客户/.test(r) && /张伟/.test(r), '①' + t + '→两种选项都给');
    ok(!/66[,，]?000|66\.0|20\.000/.test(r), '①' + t + '→没猜出数字');
  }
  let r = await q('王志本月卖了多少');
  ok(!/既是员工名又是客户名|不止一位/.test(r), '②只在业务经理名册的王志不追问');
  r = await q('丙客户有限公司的欠款');
  ok(!/既是员工名又是客户名|不止一位/.test(r), '②只在客户里的名字不追问');
  r = await q('李杰本月卖了多少');
  ok(/不止一位|哪一位/.test(r) && /李杰/.test(r), '③重名业务经理李杰→追问');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
