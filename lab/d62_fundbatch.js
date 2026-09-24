// d62 · 预付额度按批次记账（马超 2026-09-13：「增加预付额度调整记录」
//       「第一批额度 100 万，还剩 3 万，第二批 50 万，还剩多少」「都要在看板显示」
//       「只在领导和库管、物采、运维可以看见」「比如第一批就剩 3 万，但是第二批进的货 3 万不够」）
const path = require('path'), fs = require('fs'), Module = require('module');
console.log('读的根路径：' + path.join(__dirname, '..'));
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + got + ' / 期 ' + want);

// 前端那份分摊算法（utils/fundbatch.js）——它 require('./price.js')，price 又 require api，
// 演练里给个最小 wx 桩就能直接 require 真本
globalThis.wx = globalThis.wx || { cloud: { callFunction: async () => ({ result: {} }) }, getStorageSync: () => '', setStorageSync: () => {} };
globalThis.getApp = globalThis.getApp || (() => ({ globalData: {} }));
const { allocFundBatches } = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'fundbatch.js'));

['keeper', 'purchase', 'sales', 'boss', 'admin'].forEach(r =>
  S.users.push({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active' }));
const as = r => sdk.__setOpenid('o-' + r);

// 已结算的入库单：lineCost 直接取 costAmount，不依赖指导价表
const buy = (id, date, amount) => ({ _id: id, mode: 'in', voided: false, date: date,
  code: 'RK-' + id, party: '山西建龙实业', totalWeight: 30,
  items: [{ spec: 'Φ12×9000', weight: 30, settled: true, costAmount: amount, costPrice: amount / 30 }] });

(async () => {
  console.log('\n【d62】预付额度按批次记账');

  console.log('\n══ ① 谁能记这一笔 ══');
  for (const r of ['keeper', 'purchase', 'sales']) {
    as(r);
    const res = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 1000000 });
    ok(!res.ok && /领导或运维/.test(res.msg || ''), r.padEnd(9) + ' 记不了：' + res.msg);
  }
  as('boss');
  let r1 = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 1000000, note: '第一批' });
  ok(r1.ok, '领导记第一批 100 万' + (r1.ok ? '' : '：' + r1.msg));
  let r2 = await apiFn.main({ action: 'addFundBatch', date: '2026-09-10', amount: 500000, note: '第二批' });
  ok(r2.ok, '领导记第二批 50 万');
  eq('总额度＝两批之和', r2.data.fundLimit, 1500000);

  console.log('\n══ ② 日期自己填，不强制今天；金额要有 ══');
  as('admin');
  let bad = await apiFn.main({ action: 'addFundBatch', date: '2026-13-40', amount: 100 });
  ok(!bad.ok && /日期/.test(bad.msg || ''), '假日期被拦：' + bad.msg);
  bad = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 0 });
  ok(!bad.ok, '金额 0 被拦：' + bad.msg);
  const back = await apiFn.main({ action: 'addFundBatch', date: '2026-08-20', amount: 1, note: '补录' });
  ok(back.ok, '可以补录更早日期的打款');
  await apiFn.main({ action: 'delFundBatch', id: back.data.batch.id });

  console.log('\n══ ③ 批次明细只给领导、库管、物采、运维 ══');
  for (const r of ['boss', 'admin', 'keeper', 'purchase']) {
    as(r);
    const g = await apiFn.main({ action: 'getConfig' });
    ok(g.ok && g.data.canSeeBatch && g.data.fundBatches.length === 2, r.padEnd(9) + ' 看得到两批');
  }
  as('sales');
  let g2 = await apiFn.main({ action: 'getConfig' });
  ok(g2.ok && !g2.data.canSeeBatch && g2.data.fundBatches.length === 0, '业务经理看不到批次明细（总额度照给）');
  eq('业务经理仍拿得到总额度', g2.data.fundLimit, 1500000);

  console.log('\n══ ④ 马超的例子：第一批剩 3 万，第二批进的货 3 万不够 → 拆着扣 ══');
  const batches = [
    { id: 'b1', date: '2026-09-01', amount: 1000000, note: '第一批' },
    { id: 'b2', date: '2026-09-10', amount: 500000, note: '第二批' }
  ];
  let a = allocFundBatches(batches, [buy('x1', '2026-09-05', 970000)], []);
  eq('第一批已用 97 万', a.batches[0].used, 970000);
  eq('第一批还剩 3 万', a.batches[0].remain, 30000);
  eq('第二批没动', a.batches[1].used, 0);
  eq('剩余合计 53 万', a.remain, 530000);

  a = allocFundBatches(batches, [buy('x1', '2026-09-05', 970000), buy('x2', '2026-09-12', 80000)], []);
  eq('第一批被扣光', a.batches[0].remain, 0);
  eq('第一批已用 100 万', a.batches[0].used, 1000000);
  eq('第二批接着扣 5 万', a.batches[1].used, 50000);
  eq('第二批剩 45 万', a.batches[1].remain, 450000);
  eq('用完日＝扣光那天', a.batches[0].doneDate, '2026-09-12');
  eq('周转天数 9-01→9-12', a.batches[0].turnDays, 11);
  ok(!a.batches[1].doneDate && a.batches[1].turnDays === 0, '没用完的批次不显示周转天数');
  eq('剩余合计 45 万', a.remain, 450000);
  eq('没有超额', a.over, 0);

  console.log('\n══ ⑤ 全扣光还不够 → 报超额 ══');
  a = allocFundBatches(batches, [buy('x1', '2026-09-05', 1600000)], []);
  eq('超额 10 万', a.over, 100000);
  eq('剩余 0', a.remain, 0);
  // 2026-09-18：用完日不早于打款日（提货单比打款早时算当天用完，周转 0 天，不再出现负数）
  ok(a.batches[1].doneDate === a.batches[1].date && a.batches[1].turnDays === 0,
     '打款前就发生的提货：这批算打款当天用完、周转 0 天：' + a.batches[1].doneDate);

  console.log('\n══ ⑥ 冲销（负数）先从盘子里扣 ══');
  a = allocFundBatches(batches.concat([{ id: 'b3', date: '2026-09-11', amount: -200000, note: '冲销' }]),
                       [buy('x1', '2026-09-05', 900000)], []);
  // 2026-09-18：口径统一成服务端 fundSum 那套（打款净额 / 只算提货占用），
  // 原来大牌子和批次块两个数打架（130 万 vs 150 万）
  eq('总额度＝打款 150 万 − 冲销 20 万', a.total, 1300000);
  eq('已用只算提货 90 万（冲销不算用掉）', a.used, 900000);
  eq('剩余 40 万', a.remain, 400000);

  console.log('\n══ ⑦ 作废单、出库单不占额度 ══');
  const voided = buy('v1', '2026-09-06', 500000); voided.voided = true;
  const out = { _id: 'o1', mode: 'out', voided: false, date: '2026-09-06', totalWeight: 30,
    items: [{ spec: 'Φ12×9000', weight: 30, salePrice: 3200 }] };
  a = allocFundBatches(batches, [buy('x1', '2026-09-05', 100000), voided, out], []);
  eq('只扣了真提的那 10 万', a.used, 100000);

  console.log('\n══ ⑧ 删掉记错的那条 ══');
  as('boss');
  const del = await apiFn.main({ action: 'delFundBatch', id: r2.data.batch.id });
  ok(del.ok, '领导删掉第二批');
  eq('总额度回到 100 万', del.data.fundLimit, 1000000);
  as('purchase');
  const noDel = await apiFn.main({ action: 'delFundBatch', id: r1.data.batch.id });
  ok(!noDel.ok, '物采删不了：' + noDel.msg);

  console.log('\n══ ⑨ 页面接上了 ══');
  const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'climit', 'index.js'), 'utf8');
  const wx0 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'climit', 'index.wxml'), 'utf8');
  ok(/allocFundBatches/.test(js), '预付额度页用的是同一份分摊算法');
  ok(/addFundBatch/.test(js) && /delFundBatch/.test(js), '页面能记一笔、能删一条');
  ok(/mode="date"/.test(wx0) && /bindchange="onFbDate"/.test(wx0), '打款日期可自己选');
  ok(/周转 \{\{item\.turnDays\}\} 天/.test(wx0), '用完的批次显示周转天数');
  ok(/canSeeBatch && hasBatches/.test(wx0), '批次块只给看得见的那几岗');

  console.log(FAIL ? `\nd62 不通过：${FAIL} 项` : '\nd62 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
