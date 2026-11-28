// -*- coding: utf-8 -*-
// d3794 问141-07：指导价页「本期价差不是 103」条（新规则 P103）。
//   价差 103 ＝ 93 到太原运费 ＋ 10 让价（用户定）。只提示：不改价、不拦、不写库。
//   只给有调加价权限的 boss、admin；业务经理、客户拒（分公司 boss 与 pages/stock 的 dpCanAdd 同口径，也给）。
//   反证：把 103 改了、去掉岗位闸，断言必须变红。
const C = require('./q141_lead_common');
const K = C.counter(), ok = K.ok;
const run = async opts => {
  const api = C.load('cloudfunctions/api/index.js', opts), o = {};
  const at = async (prices, who) => { C.seed([], prices); return await C.strips(api, who || 'o-b', 'prices'); };
  o.std = await at([C.PRICE(C.ago(1), 103)]); o.off = await at([C.PRICE(C.ago(1), 95)]);
  o.future = await at([C.PRICE(C.ago(1), 103), C.PRICE(C.ago(-10), 90)]);
  o.latest = await at([C.PRICE(C.ago(5), 90), C.PRICE(C.ago(1), 103)]);
  o.none = await at([]);
  o.adm = await at([C.PRICE(C.ago(1), 95)], 'o-a'); o.sales = await at([C.PRICE(C.ago(1), 95)], 'o-s'); o.guest = await at([C.PRICE(C.ago(1), 95)], 'o-g');
  o.before = JSON.stringify(S0()); o.unit = await at([C.PRICE(C.ago(1), 95)], 'o-be'); o.after = JSON.stringify(S0());
  return o;
};
const S0 = () => ({ p: C.S.prices, o: C.S.orders, pl: C.S.plans });
(async () => {
  const R = await run(), s = C.strip(R.off, '141-07');
  ok(!C.strip(R.std, '141-07'), '本期价差正好 103：不出条');
  ok(!!s && s.rule === 'P103' && s.page === 'prices' && s.ai === true && s.tone === '' && /95/.test(s.title) && /103/.test(s.title), '价差 95：出条，规则 P103（' + (s && s.title) + '）');
  ok(!!s && C.cellsTxt(s) === '本期价差（元/吨）:95|标准价差（元/吨）:103|偏离（元/吨）:8', '三数格标签带单位：' + C.cellsTxt(s));
  ok(!C.strip(R.future, '141-07'), '未来生效的价（生效日在今天之后）不算本期');
  ok(!C.strip(R.latest, '141-07'), '本期取生效日最近的一期：老期 90 不干扰，最近一期 103 不出条');
  ok(R.none.ok === true && ids0(R.none) === '', '没有任何价：不出条也不报错');
  ok(!!C.strip(R.adm, '141-07'), '运维：给');
  ok(R.sales.ok === false && R.guest.ok === false, '业务经理、客户：拒');
  ok(R.unit.ok === true && !!C.strip(R.unit, '141-07'), '电商分公司领导（boss）：有调加价权限，同样给（与 pages/stock 的 boss／admin 口径一致）');
  ok(R.before === R.after, '只提示：调用前后价目、订单、计划数据零变化');
  console.log('— 反证');
  const real = C.load('cloudfunctions/api/leadstrip.js');
  const base = [{ date: C.ago(1), spread: 95 }];
  ok(real.spreadOff(base, C.TODAY).length === 1 && real.spreadOff([{ date: C.ago(1), spread: 103 }], C.TODAY).length === 0, '基线：95 出、103 不出');
  const m1 = C.load('cloudfunctions/api/leadstrip.js', { replace: [{ from: 'const STD_SPREAD = 103;', to: 'const STD_SPREAD = 95;' }] });
  ok(m1.spreadOff(base, C.TODAY).length === 0, '反证 M1：标准价差改成 95，95 就不再出条（断言变红）');
  const M2 = await run({ replace: [{ from: "(pg === 'prices' ? !(me.role === 'boss' || me.role === 'admin') : !fundSeeOk(me))", to: 'false' }] });
  ok(M2.sales.ok === true, '反证 M2：去掉岗位闸，业务经理就拿到条（「拒」断言变红）');
  K.end('d3794');
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
function ids0(r) { return C.ids(r); }
