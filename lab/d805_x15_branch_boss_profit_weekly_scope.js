// d805 · 2026-10-04 X-15（I-06）：分公司领导看利润（qUnitWeek / qUnitCost 封存快照）与周报，钱只含本单位
// 两个单位各有出库单（天津 10 吨 35000 元、电商 20 吨 72000 元）：天津领导读回的只含天津；整份回包里没有电商的客户名、单号、金额；
// 周报：读的是 scopeKey=unit:物资贸易总部 的封存快照，读不到别单位 / 全公司（role:boss）那份；传 scopeKey 想借全公司那份不生效。
// 对照：公司领导读 qUnitWeek 被拒（本接口只给分公司/科室领导）。样本 FAKE_ 前缀，本地桩
const H = require('./h83_common');
const { S, as, api } = H;
const UCW = require('../cloudfunctions/api/ucweek.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TJ = '物资贸易总部', DS = '集采分公司';
(async () => {
  console.log('\n【d805】X-15 分公司领导看利润、周报只含本单位');
  const wk = UCW.lastFullWeek(new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)), d = wk[0];
  const mu = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
  S.users = [mu('bj', 'boss', TJ), mu('top', 'boss', '公司领导')];
  S.orders = [{ _id: 'in1', mode: 'in', code: 'RK1', voided: false, date: d, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, costPrice: 3000, costAmount: 300000 }], totalWeight: 100, orgUnit: '公司领导' },
    { _id: 'oT', mode: 'out', wxStatus: 'done', code: 'FAKE-TJ', voided: false, date: d, orgUnit: TJ, stockOwner: TJ, party: 'FAKE_天津客户', items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3500, saleAmount: 35000 }], totalWeight: 10, saleSettleStatus: 'settled' },
    { _id: 'oD', mode: 'out', wxStatus: 'done', code: 'FAKE-DS', voided: false, date: d, orgUnit: DS, stockOwner: DS, party: 'FAKE_电商客户', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3600, saleAmount: 72000 }], totalWeight: 20, saleSettleStatus: 'settled' }];
  S.prices = []; S.plans = []; S.millstock = [{ _id: 'CONFIG', fundBatches: [] }];
  const leak = r => /FAKE_电商客户|FAKE-DS|72000|集采分公司/.test(JSON.stringify(r));
  as('o-bj');
  let r = await api.main({ action: 'qUnitWeek' });
  ok(r.ok && r.data.ready && r.data.fifo.pendW === 10 && r.data.fifo.pendSale === 35000, 'qUnitWeek：只有天津的 10 吨 / 35000 元（pendW=' + (r.data && r.data.fifo && r.data.fifo.pendW) + '）');
  ok(!leak(r), 'qUnitWeek 整份回包没有电商的客户名、单号、金额');
  r = await api.main({ action: 'qUnitCost' });
  const fifo = r.ok && r.data.fifo && Object.keys(r.data.fifo).map(k => r.data.fifo[k])[0];
  ok(r.ok && fifo && fifo.pendW === 10 && fifo.pendSale === 35000 && !leak(r), 'qUnitCost：先进先出段同样只含天津，整份回包无电商内容');
  r = await api.main({ action: 'qUnitWeek', unit: DS, orgUnit: DS, scopeKey: 'unit:' + DS });
  ok(r.ok && r.data.fifo.pendW === 10 && !leak(r), 'qUnitWeek 塞 unit / orgUnit / scopeKey 指电商：不生效，仍是天津的数');
  as('o-top'); r = await api.main({ action: 'qUnitWeek' });
  ok(r.ok === false, '公司领导读 qUnitWeek：拒（本接口只给分公司/科室领导）：' + (r.msg || ''));
  // 周报：封存快照按 scopeKey 取
  const snapDoc = (scopeKey, cogs) => ({ _id: 'S-' + scopeKey, scopeKey, revision: 1, snapshotStatus: 'sealed', ready: true, complete: true, calculationVersion: require('../cloudfunctions/api/weeklyreport').VERSION,
    period: { kind: 'lastWeek', current: wk, compare: ['2026-09-14', '2026-09-20'] }, summary: { quantityMilli: 10000, pendingMilli: 0, saleFen: cogs, cogsFen: cogs, fundingFen: 0, grossFen: 0 }, specs: [], blocks: [], bottlenecks: [], managers: [], inventory: { quantityMilli: 0, bookValueFen: 0, fundUsedFen: 0, fundLimitFen: 0 } });
  S.weekly_report_snap = [snapDoc('role:boss', 9990000), snapDoc('unit:' + DS, 7770000)];
  // 问094-6-13（用户定 A）：单位领导本周／本月是按本单位实时现算（不读封存快照），只有上周读封存快照；老断言的 period 'week' 因此改成 'lastWeek'，另加本周实时一条更严的隔离断言
  as('o-bj'); r = await api.main({ action: 'qWeeklyReport', period: { kind: 'week' }, scopeKey: 'role:boss' });
  ok(r.ok && r.data.snapshotStatus === 'preview_not_sealed' && r.data.summary && r.data.summary.saleFen === 0 && !/9990000|7770000|99900|77700|FAKE_电商客户|FAKE-DS|72000|集采分公司/.test(JSON.stringify(r)), '天津领导本周实时：传 scopeKey=role:boss 不生效，本周按本单位实时现算（未封存、本周无单为 0），整份回包没有全公司快照数和电商内容');
  r = await api.main({ action: 'qWeeklyReport', period: { kind: 'lastWeek' }, scopeKey: 'role:boss' });
  ok(r.ok === false || (r.ok && !r.data.ready), '天津领导上周：库里只有全公司与电商两份，一份都读不到（未封存）');
  ok(!/9990000|7770000|99900|77700/.test(JSON.stringify(r)), '天津领导上周：传 scopeKey=role:boss 不生效，回包里没有全公司或电商快照的数');
  ok(r.ok && !r.data.ready && !/9990000|7770000|99900|77700/.test(JSON.stringify(r)), '天津领导周报：库里只有全公司与电商两份，一份都读不到（未封存），传 scopeKey=role:boss 不生效');
  S.weekly_report_snap.push(snapDoc('unit:' + TJ, 3000000));
  r = await api.main({ action: 'qWeeklyReport', period: { kind: 'lastWeek' }, scopeKey: 'unit:' + DS });
  ok(r.ok && r.data.ready && r.data.scopeKey !== 'role:boss' && /30000/.test(JSON.stringify(r.data.summary)) && !/9990000|7770000|99900|77700/.test(JSON.stringify(r)), '天津快照封好后：读到的是天津那份（3000000 分口径），传 scopeKey=电商不生效');
  console.log(bad ? '\n❌ d805 有 ' + bad + ' 条不过' : '\n✅ d805 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
