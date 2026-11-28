// d1760 · 「未来单不算在库」之三：日期在今天之后的出库单不减结存（d1506 口径不动），但**占用**同规格的货——否则同一堆货能被再卖一次。
// 样本（纸笔）：今天 2026-10-10。10-01 入 10 吨。计划 A 6 吨 planDate 10-12，批准后出库单 date=10-12（未来）。
//   ① 结存仍 10 吨；② 占用 6 吨，可用 4：计划 C 提 5 吨被提交闸拦、计划 B（A 批前已提交）批准时被批准闸拦，提 4 吨放行；
//   ③ 钟拨到 10-12：结存 10−6＝4、占用 0、可用仍 4（不双算）；④ 出库单作废：占用放回，可用 10；⑤ excludeId 传 A 的计划 id：不挡自己；
//   ⑥ 反证：把占用里的未来出库那一段撤掉，② 的占用变 0、可用 10（②的断言会红）。
// 用法：node lab/d1760_future_out_occupies.js
const C = require('./g2_future_common');
const { ok, near, T } = C;
const { load, S, as } = require('./load');
const sdk = require('wx-server-sdk');
const SA = require('../cloudfunctions/api/stockagg.js');
const api = load('cloudfunctions/api/index.js');
const SPEC = 'Φ20×12000';
const call = async (who, ev) => { as(who); return api.main(ev); };
const DOWN = '暂时办不了';
const avail = async (sa, exclude) => {
  const db = sdk.database();
  const st = (await sa.stockBySpec(db)).filter(x => x.key === sa.key(SPEC))[0] || { inW: 0, outW: 0 };
  const rv = (await sa.reservedBySpec(db, exclude))[sa.key(SPEC)] || { w: 0 };
  return { left: st.inW - st.outW, res: rv.w, can: st.inW - st.outW - rv.w };
};
(async () => {
  console.log('\n【d1760】未来出库单占用');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-10-01', voided: false, items: [{ spec: SPEC, weight: 10, pieces: 0 }], totalWeight: 10 }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
  const sub = (w, n) => call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-10-12',
    trucks: [{ truckNo: '晋A0000' + n, driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }] });
  const a = await sub(6, 1), b = await sub(5, 2);
  ok(a.ok && b.ok, 'A 6 吨、B 5 吨都能提（待批不占货）' + (a.ok && b.ok ? '' : '：' + a.msg + '｜' + b.msg));
  let r = await call('o-b', { action: 'reviewPlan', id: a.data.id, pass: true });
  ok(r.ok, '批 A：通过' + (r.ok ? '' : '：' + r.msg));
  const outs = S.orders.filter(o => o.mode === 'out' && o.voided !== true);
  ok(outs.length === 1 && outs[0].date === '2026-10-12' && String(outs[0].planId) === String(a.data.id), '批 A 生成未来出库单（date=10-12，planId 指向 A）');

  const x = await avail(SA);
  ok(near(x.left, 10), '① 未来出库单不减结存：结存仍 10 吨（实得 ' + x.left + '）');
  ok(near(x.res, 6) && near(x.can, 4), '② 未来出库单计入占用：占用 6、可用 4（实得 ' + x.res + '／' + x.can + '）');
  const n0 = S.plans.length;
  const c = await sub(5, 3);
  ok(!c.ok && /库存不够|库存不足/.test(c.msg || '') && S.plans.length === n0, '② 提交闸：C 提 5 吨被拦（' + (c.msg || 'ok') + '）');
  r = await call('o-b', { action: 'reviewPlan', id: b.data.id, pass: true });
  ok(!r.ok && /库存不够|库存不足/.test(r.msg || '') && S.plans.find(p => p._id === b.data.id).status === 'pending', '② 批准闸：B 5 吨被拦、仍待审批（' + (r.msg || 'ok') + '）');
  const d = await sub(4, 4);
  ok(d.ok, '② 4 吨（刚好可用）放行' + (d.ok ? '' : '：' + d.msg));
  S.plans = S.plans.filter(p => p._id !== (d.data && d.data.id));

  // ⑤ 排除自己
  const ex = await avail(SA, a.data.id);
  ok(near(ex.res, 0) && near(ex.can, 10), '⑤ excludeId＝A 的计划 id：A 的未来出库单不挡自己（占用 ' + ex.res + '）');
  const ex2 = await avail(SA, 'someOtherPlan');
  ok(near(ex2.res, 6), '⑤ 排除别的计划：A 的占用照挡（' + ex2.res + '）');

  // ③ 日期到了
  T.set('2026-10-12');
  const y = await avail(SA);
  ok(near(y.left, 4) && near(y.res, 0) && near(y.can, 4), '③ 钟拨到 10-12：结存 4、占用 0、可用 4（不双算；实得 ' + [y.left, y.res, y.can].join('／') + '）');
  ok(near(x.can, y.can), '③ 到日前后可用不变（' + x.can + ' → ' + y.can + '）');
  T.set(T.today);

  // date 缺失：只进结存，不进占用
  S.orders.push({ _id: 'nd', code: 'CK-ND', mode: 'out', voided: false, planId: 'zz', items: [{ spec: SPEC, weight: 1, pieces: 0 }] });
  const nd = await avail(SA);
  ok(near(nd.left, 9) && near(nd.res, 6), 'date 缺失的出库单：照旧只进结存（结存 ' + nd.left + '、占用 ' + nd.res + '）');
  S.orders = S.orders.filter(o => o._id !== 'nd');

  // ⑥ 反证
  const mut = C.mutant('cloudfunctions/api/stockagg.js', "mode: 'out', date: _.gt(today)", "mode: '__none__', date: _.gt(today)");
  const mm = await avail(mut);
  ok(near(mm.res, 0) && near(mm.can, 10), '⑥ 反证：撤掉未来出库占用，② 的占用变 0、可用 10（② 的断言会红；实得 ' + mm.res + '／' + mm.can + '）');

  // ④ 作废后占用放回
  S.orders.find(o => o._id === outs[0]._id).voided = true;
  const v = await avail(SA);
  ok(near(v.res, 0) && near(v.can, 10), '④ 出库单作废：占用放回，可用 10（实得 ' + v.res + '／' + v.can + '）');

  // 读失败：失败关闭
  S.orders.find(o => o._id === outs[0]._id).voided = false;
  S.__aggThrowOn = { orders: 'database request timeout' };
  let thrown = null; try { await SA.reservedBySpec(sdk.database()); } catch (e) { thrown = e; }
  const c2 = await sub(1, 5);
  S.__aggThrowOn = null;
  ok(!!thrown && !c2.ok && new RegExp(DOWN).test(c2.msg || ''), '未来出库读失败：占用照实抛、提交不放行（' + (c2.msg || 'ok') + '）');
  C.done();
})();
