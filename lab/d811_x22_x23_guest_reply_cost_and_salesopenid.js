// d811 · 2026-10-04 X-22 + X-23（B-01）：客户账号回包
// X-22：现货（qGuestStock）、我的计划（myPlans）、计划详情、出库单详情回包里，没有成本价类字段（costPrice / cost / avgCost / purchasePrice / mill / profit / margin）与内部成本数值
// X-23：本家业务经理的 salesOpenid（以及任何 o- 形 openid）不在客户回包里；业务经理姓名按设计可见，所以不查姓名
// 样本 FAKE_ 前缀，本地桩
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const COSTKEY = /"(costPrice|cost|avgCost|unitCost|purchasePrice|buyPrice|inPrice|mill|profit|margin|gross|grossProfit|salesOpenid|byOpenid|handlerOpenid|_openid|openid)"/;
(async () => {
  console.log('\n【d811】X-22 / X-23 客户回包不带成本与业务经理 openid');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [mu('s', 'sales', { name: 'FAKE_经理甲', orgUnit: '公司领导' }), mu('k', 'keeper'), mu('g', 'guest', { company: 'FAKE_甲', companyKey: 'fakejia', companyRole: 'owner' })];
  for (const c of ['counters', 'oplogs', 'requests']) S[c] = [];
  const SP = 'Φ14×9000';
  S.plans = [{ _id: 'PA', _openid: 'o-g', salesOpenid: 'o-s-SECRET', salesManager: 'FAKE_经理甲', schemeCode: 'FA-A-1', customerName: 'FAKE_甲', companyKey: 'fakejia', status: 'confirmed', createTime: new Date(), date: '2026-09-27',
    rows: [{ spec: SP, weight: 20, pieces: 8, price: 3500, costPrice: 2987 }], totalWeight: 20, trucks: [{ truck: '晋测A0001', driver: '司机', driverPhone: '13800000001' }], logs: [], orderIds: ['OA1'] }];
  S.orders = [{ _id: 'OA1', mode: 'out', status: 'done', orderNo: 'CK-A-1', planId: 'PA', createTime: new Date(), date: '2026-09-27', truck: '晋测A0001', _openid: 'o-s-SECRET', salesOpenid: 'o-s-SECRET', salesManager: 'FAKE_经理甲', customerName: 'FAKE_甲', companyKey: 'fakejia',
      items: [{ spec: SP, weight: 20, pieces: 8, price: 3500, costPrice: 2987 }], logs: [] },
    { _id: 'OI1', mode: 'in', status: 'done', verified: true, orderNo: 'RK-1', createTime: new Date(), date: '2026-09-20', items: [{ spec: SP, weight: 500, pieces: 200, costPrice: 2987 }], _openid: 'o-k' }];
  S.prices = [{ _id: 'P1', date: '2026-09-26', items: [{ diameter: 14, category: '螺纹钢', mill: 3300 }] }];
  const go = async ev => { as('o-g'); return api.main(ev); };
  const chk = async (label, ev) => {
    const r = await go(ev); const s = JSON.stringify(r);
    ok(r.ok, label + '：客户能取到');
    ok(!COSTKEY.test(s) && !/2987|SECRET/.test(s), label + '：没有成本类字段、成本数值、业务经理 openid' + (COSTKEY.test(s) ? '（命中 ' + COSTKEY.exec(s)[1] + '）' : ''));
    return r;
  };
  const st = await chk('现货 qGuestStock', { action: 'qGuestStock' });
  ok(JSON.stringify(st.data || '').indexOf(SP) >= 0 || (st.data && JSON.stringify(st.data).length > 2), '现货回包非空，检查不是空转');
  const mp = await chk('我的计划 myPlans', { action: 'myPlans' });
  ok(JSON.stringify(mp.data).indexOf('FA-A-1') >= 0, '我的计划回包里有本家计划，检查不是空转');
  await chk('计划详情 qPlanDoc', { action: 'qPlanDoc', id: 'PA' });
  const od = await go({ action: 'qOrderDoc', id: 'OA1' });
  if (od.ok) { const s = JSON.stringify(od); ok(!COSTKEY.test(s) && !/2987|SECRET/.test(s), '出库单详情 qOrderDoc：没有成本类字段与业务经理 openid'); }
  else console.log('  ℹ qOrderDoc 对客户：' + od.msg + '（客户不走此入口，按白名单拒）');
  const qq = await chk('行情 qGuestQuotes', { action: 'qGuestQuotes' });
  console.log(bad ? '\n❌ d811 有 ' + bad + ' 项不过' : '\n✅ d811 全部通过');
  process.exit(bad ? 1 : 0);
})();
