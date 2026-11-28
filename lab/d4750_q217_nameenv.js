// -*- coding: utf-8 -*-
// d4750 问217／218-1／221-1：认名层接真名单。先红后绿——
//  ① 9 个按名字查的工具（getReceivables、getUnbilled、getCustOverview、getPlanProgress、getCustomer、getPriceCheck、getMargin、getSales、getOutbound）：
//     员工重名（李杰×2）→ 追问带选项；员工名与客户名同时命中（张伟既是业务经理又是客户）→ 追问带选项，选项里员工、客户都有；
//     名册里唯一的员工、没有同名客户 → 不追问（不误拦）；普通客户名 → 不追问
//  ② 供应商名：运维问客户类工具查入库单的供货方 → 直说「供货方，不是客户」；同名客户优先按客户；
//  ③ 隔离：业务经理的客户名单只含自己名下的；分公司领导只含本单位；客户岗位、闻喜库为空；库管无员工名册；分公司领导、分公司业务经理无供应商名单
//  ④ 反证：把认名层摘掉（check 返回空）→ ①②变红
// 本机桩，不连线上、不调真模型。
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const NE = require('../cloudfunctions/ai/nameenv.js');
const TS = require('../cloudfunctions/ai/toolsel.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '贸易分公司' }, extra || {});
const OUT = (id, party, who, unit) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d(2), party: party, truck: '晋A' + id, salesOpenid: 'o-' + who, salesManager: who, orgUnit: unit || '公司领导', totalWeight: 20, items: [{ spec: 'Φ16×9000', weight: 20, salePrice: 3300, saleAmount: 66000 }] });
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('lj1', '李杰', 'sales'), U('lj2', '李杰', 'sales', '集采'), U('zw', '张伟', 'sales', '公司领导'), U('wz', '王志', 'sales', '公司领导'),
      U('bb', '分公司领导', 'boss', '集采分公司'), U('s2', '业务乙', 'sales', '公司领导'));
    S2.orders.push(OUT('z1', '张伟', 'zw'), OUT('c1', '丙客户有限公司', 'sA'), OUT('c2', '乙客户有限公司', 's2'), OUT('c3', '集采客户有限公司', 'bb', '集采分公司'));
    S2.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', voided: false, date: d(9), party: '太原供货钢厂', truck: '晋M00002', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }], totalWeight: 100 });
  });
}
const CAT = t => TS.CATALOG[t] || t;
async function ask(tool, party, uid) {
  mk(); as(uid || 'o-ad'); fake([{ call: tool, args: { party: party } }, { say: '好的。' }], {});
  return JSON.stringify(await ai.main({ action: 'assistant', question: party + '的' + CAT(tool).replace(/业务经理/g, '销售') }));
}
(async () => {
  const NAMES = NE.NAME_TOOLS;
  ok(NAMES.length === 9, '名字类工具 9 个');
  for (const t of NAMES) {
    let r = await ask(t, '李杰');
    ok(/不止一位|哪一位/.test(r) && /李杰/.test(r), t + '：员工重名李杰→追问');
    r = await ask(t, '张伟');
    ok(/既是员工名又是客户名|哪个|两种可能/.test(r) && /业务经理/.test(r) && /("|「)张伟("|」)/.test(r.replace(/\\"/g, '"')) || /既是员工名又是客户名/.test(r), t + '：张伟既是业务经理又是客户→追问');
    r = await ask(t, '丙客户有限公司');
    ok(!/不止一位|既是员工名/.test(r), t + '：普通客户名不追问');
  }
  // 唯一员工、没有同名客户：王志——不由本层拦（getOutbound 等照旧转按业务员）
  for (const t of NAMES) { const r = await ask(t, '王志'); ok(!/既是员工名又是客户名|不止一位/.test(r), t + '：唯一员工且无同名客户不误拦'); }
  // 程序直查「X卖了多少／X的毛利」：getSales／getMargin 要认 sales 参数，不能掉成全公司
  for (const [qq, tl] of [['业务乙卖了多少', 'getSales'], ['业务乙的毛利', 'getMargin']]) {
    mk(); as('o-ad'); fake([{ say: '好的。' }], {});
    const rr = JSON.stringify(await ai.main({ action: 'assistant', question: qq }));
    ok(/业务乙/.test(rr) && !/丙客户有限公司/.test(rr) && !/张伟/.test(rr), tl + '：' + qq + '→只含业务乙名下，不掉成全公司');
  }
  // ② 供应商
  let r = await ask('getReceivables', '太原供货钢厂');
  ok(/供货方/.test(r) && /不是客户/.test(r), '②运维问供货方名→直说供货方不是客户');
  r = await ask('getReceivables', '太原供货钢厂', 'o-bb');
  ok(!/供货方/.test(r), '②分公司领导看不到入库供应商→不提示供货方');
  // ③ 隔离（直接测 sources）。问1276：问1085 撤销电商分公司，本单位夹具改用集采分公司，断言（只含本单位客户、无供应商）不变
  mk();
  const envFor = (me) => ({ staff: async () => S.users, ownOrders: async () => require('../cloudfunctions/ai/data.js').scopedOrders(me), orders: async () => require('../cloudfunctions/ai/data.js').ordersAll() });
  const who = id => S.users.find(u => u._id === id);
  const src = async (id, o) => NE.sources(who(id), envFor(who(id)), o);
  let s1 = await src('zw', { unitScope: null, fullUnit: true });
  ok(s1.custNames.length === 1 && s1.custNames[0] === '张伟', '③业务经理只含自己名下客户（张伟）：' + JSON.stringify(s1.custNames));
  s1 = await src('bb', { unitScope: '集采分公司', fullUnit: false });
  ok(s1.custNames.length === 1 && s1.custNames[0] === '集采客户有限公司' && s1.suppliers.length === 0, '③分公司领导只含本单位客户、无供应商：' + JSON.stringify(s1));
  s1 = await src('ad', { unitScope: null, fullUnit: true });
  ok(s1.custNames.indexOf('张伟') >= 0 && s1.suppliers.indexOf('太原供货钢厂') >= 0 && s1.staff.length >= 5, '③运维：全部客户＋供应商＋名册');
  s1 = await NE.sources({ role: 'guest', _openid: 'g' }, envFor({ role: 'guest' }), {});
  ok(!s1.staff.length && !s1.custNames.length && !s1.suppliers.length, '③客户岗位全空');
  s1 = await NE.sources({ role: 'wenxi', _openid: 'w' }, envFor({ role: 'wenxi' }), {});
  ok(!s1.staff.length && !s1.custNames.length && !s1.suppliers.length, '③闻喜库全空');
  s1 = await NE.sources(Object.assign({}, who('ad'), { role: 'keeper' }), envFor(who('ad')), { unitScope: null });
  ok(s1.staff.length === 0, '③库管没有员工名册');
  s1 = await src('zw', { unitScope: null, fullUnit: false });
  ok(s1.suppliers.length === 0, '③分公司业务经理（非公司领导单位）无供应商名单');
  // ④ 反证：摘掉认名层
  const orig = NE.check; NE.check = () => null;
  r = await ask('getReceivables', '张伟');
  ok(!/既是员工名又是客户名/.test(r), '④反证：摘掉认名层→不再追问（变红证明①有效）');
  r = await ask('getReceivables', '李杰');
  ok(!/不止一位/.test(r), '④反证：摘掉认名层→重名也不追问');
  NE.check = orig;
  console.log(bad ? '红 ' + bad : 'd4750 全绿'); process.exit(bad ? 1 : 0);
})();
