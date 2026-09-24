// d190 · 2026-09-23 返修 B3（线上 bug，用户 13:06 真机）：领导批锁价计划 JH-202609-020 失败「第 1 辆车（）：第 1 行规格不对」。
// 根因：盘螺 / 高线行提交时已存成落库形态「盘螺Φ6」，批准时 normPlanTrucks → normPlanRows 再洗一遍不剥品类前缀，/^Φ\d+/ 不过。
// 多车方案以来含盘螺 / 高线的计划全都批不了。钉住：① 照线上那张的形态真批一遍能过；② 单车老形态也过；③ 洗几遍结果一样（幂等）；
// ④ 螺纹钢缺定尺、乱写的规格照样拦（修的是前缀，不是放宽校验）
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };

(async () => {
  console.log('\n【d190】B3 盘螺 / 高线计划批不了');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: '盘螺Φ6', weight: 100 }, { spec: '高线Φ8', weight: 100 }, { spec: 'Φ16×12000', weight: 100 }] }];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
  // 线上 JH-202609-020 的形态：锁价、多车，行上已是落库形态（盘螺Φ6 / 高线Φ8 带品类前缀）
  const row = (cat, spec, w) => ({ cat: cat, spec: spec, weight: w, pieces: 0, quotePrice: 3300 });
  S.plans = [
    { _id: 'pLock', schemeCode: 'JH-演练-020', status: 'pending', lockMode: true, _openid: 'o-g', byRole: 'guest', customerName: '演练客户', salesOpenid: 'o-s', salesManager: '业务',
      planDate: '2026-09-23', createTime: new Date(), totalWeight: 30,
      rows: [row('盘螺', '盘螺Φ6', 10), row('高线', '高线Φ8', 10), row('螺纹钢', 'Φ16×12000', 10)],
      trucks: [{ truckNo: '', driver: '', rows: [row('盘螺', '盘螺Φ6', 10), row('高线', '高线Φ8', 10)] }, { truckNo: '', driver: '', rows: [row('螺纹钢', 'Φ16×12000', 10)] }] },
    { _id: 'pOne', schemeCode: 'JH-演练-021', status: 'pending', _openid: 'o-s', byRole: 'sales', customerName: '演练客户', salesOpenid: 'o-s', salesManager: '业务',
      planDate: '2026-09-23', truckNo: '晋A00001', driver: '司机', driverPhone: '13000000000', createTime: new Date(), totalWeight: 5,
      rows: [row('高线', '高线Φ8', 5)] }
  ];

  console.log('\n① 照线上形态真批');
  let r = await call('o-b', { action: 'reviewPlan', id: 'pLock', pass: true });
  ok(r.ok, '锁价多车、含盘螺 / 高线的计划：领导批准能过' + (r.ok ? '' : '：' + r.msg));
  const p = S.plans.find(x => x._id === 'pLock');
  ok(p.status === 'locked' || p.status === 'approved', '批完状态往下走了：' + p.status);
  const specs = JSON.stringify(p.trucks || p.rows);
  ok(/"盘螺Φ6"/.test(specs) && /"高线Φ8"/.test(specs) && !/盘螺盘螺|高线高线/.test(specs), '落库规格仍是「盘螺Φ6 / 高线Φ8」，没洗成双前缀');
  // 审核补：混装多车批完生成的出库单，规格落库形态对（盘螺Φ6 / 高线Φ8 / Φ16×12000，不带双前缀、不丢前缀）
  const outs = S.orders.filter(o => o.planId === 'pLock');
  const osp = outs.map(o => (o.items || []).map(it => it.spec).join('+')).join(' | ');
  ok(p.status === 'locked' || outs.length > 0, '锁价计划批完进锁定（锁价的出库单在「出提货单」时才建）：' + p.status + '，出库单 ' + outs.length + ' 张');
  if (outs.length) ok(/盘螺Φ6/.test(osp) && /高线Φ8/.test(osp) && /Φ16×12000/.test(osp) && !/盘螺盘螺|高线高线/.test(osp), '出库单规格对：' + osp);
  r = await call('o-b', { action: 'reviewPlan', id: 'pOne', pass: true });
  ok(r.ok, '单车老形态（只有 rows）含高线：也能批' + (r.ok ? '' : '：' + r.msg));
  const o1 = S.orders.filter(o => o.planId === 'pOne');
  ok(o1.length >= 1 && o1.every(o => (o.items || []).every(it => it.spec === '高线Φ8')), '非锁价批完当场生成出库单，规格「高线Φ8」：' + o1.map(o => (o.items || []).map(it => it.spec).join('+')).join(' | '));
  // 锁价那张：出提货单（锁货转提货）再走一遍二次清洗
  S.plans.find(x => x._id === 'pLock').trucks.forEach((t, i) => { t.truckNo = '晋A0000' + (i + 5); t.driver = '司机'; t.driverPhone = '13000000000'; t.driverIdNo = '000000000000000000'; });
  r = await call('o-s', { action: 'issuePickup', id: 'pLock' });   // 只有提的人和对应业务经理能出提货单
  const o2 = S.orders.filter(o => o.planId === 'pLock');
  const s2 = o2.map(o => (o.items || []).map(it => it.spec).join('+')).join(' | ');
  ok(r.ok && /盘螺Φ6/.test(s2) && /高线Φ8/.test(s2) && /Φ16×12000/.test(s2) && !/盘螺盘螺|高线高线/.test(s2), '锁价计划出提货单（又洗一遍）：出库单规格对：' + (r.ok ? s2 : r.msg));

  console.log('\n② 幂等 + 该拦的照拦');
  const n = api._t && api._t.normPlanRows;
  if (n) {
    const once = n([{ cat: '盘螺', spec: 'Φ6', weight: 1 }, { cat: '螺纹钢', spec: 'Φ16×12000', weight: 1 }]);
    const twice = n(once.rows), thrice = n(twice.rows);
    ok(!once.errs.length && JSON.stringify(once.rows) === JSON.stringify(twice.rows) && JSON.stringify(twice.rows) === JSON.stringify(thrice.rows), '洗一遍、两遍、三遍结果一模一样');
    ok(n([{ cat: '螺纹钢', spec: 'Φ16', weight: 1 }]).errs.length === 1, '螺纹钢缺定尺照拦');
    ok(n([{ cat: '盘螺', spec: '盘螺八号', weight: 1 }]).errs.length === 1, '乱写的规格照拦（修的是前缀，不是放宽）');
  } else {
    // 没导出就走真路径：业务经理提一张带品类前缀的，再改一次
    r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23',
      trucks: [{ truckNo: '晋A00002', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [row('盘螺', '盘螺Φ6', 3)] }] });
    ok(r.ok, '提交时行上已带品类前缀也收（幂等）' + (r.ok ? '' : '：' + r.msg));
    r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23',
      trucks: [{ truckNo: '晋A00003', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [row('螺纹钢', 'Φ16', 3)] }] });
    ok(!r.ok && /定尺/.test(r.msg || ''), '螺纹钢缺定尺照拦：' + r.msg);
  }

  console.log(bad ? '\n❌ d190 有 ' + bad + ' 处不对' : '\n✅ d190 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
