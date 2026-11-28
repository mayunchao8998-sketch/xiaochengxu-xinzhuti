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
  // 2026-10-11 用户令①（运维看和改都放开）：原负例 ['keeper','purchase','sales','admin'] 里的 admin 移出——运维现在能记（见下方「运维能记」）；其余三岗仍被拒，反证不丢；
  // 另补分公司领导（boss 且单位非全）作负例：公司领导才算 fundSeeOk，分公司领导照旧不行
  S.users.push({ _id: 'u-bossBr', _openid: 'o-bossBr', name: 'bossBr', role: 'boss', orgUnit: 'branch-x', status: 'active' });
  for (const r of ['keeper', 'purchase', 'sales']) {
    as(r);
    const res = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 1000000 });
    ok(!res.ok && /公司领导/.test(res.msg || ''), r.padEnd(9) + ' 记不了：' + res.msg);
  }
  as('boss');
  let r1 = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 1000000, note: '第一批' });
  ok(r1.ok, '领导记第一批 100 万' + (r1.ok ? '' : '：' + r1.msg));
  let r2 = await apiFn.main({ action: 'addFundBatch', date: '2026-09-10', amount: 500000, note: '第二批' });
  ok(r2.ok, '领导记第二批 50 万');
  eq('总额度＝两批之和', r2.data.fundLimit, 1500000);
  // 2026-10-11 用户令①：原「admin 记不了」翻成「运维能记」（记完删掉，不扰后面批次数）
  as('admin');
  const rAd = await apiFn.main({ action: 'addFundBatch', date: '2026-08-15', amount: 1, note: '运维能记' });
  ok(rAd.ok, '运维能记（2026-10-11 用户令①）' + (rAd.ok ? '' : '：' + rAd.msg));
  if (rAd.ok) { const dAd = await apiFn.main({ action: 'delFundBatch', id: rAd.data.batch.id }); ok(dAd.ok, '运维能删'); }

  console.log('\n══ ② 日期自己填，不强制今天；金额要有 ══');
  as('boss');
  let bad = await apiFn.main({ action: 'addFundBatch', date: '2026-13-40', amount: 100 });
  ok(!bad.ok && /日期/.test(bad.msg || ''), '假日期被拦：' + bad.msg);
  bad = await apiFn.main({ action: 'addFundBatch', date: '2026-09-01', amount: 0 });
  ok(!bad.ok, '金额 0 被拦：' + bad.msg);
  const back = await apiFn.main({ action: 'addFundBatch', date: '2026-08-20', amount: 1, note: '补录' });
  ok(back.ok, '可以补录更早日期的打款');
  await apiFn.main({ action: 'delFundBatch', id: back.data.batch.id });

  console.log('\n══ ③ 批次明细只给领导、运维（2026-09-29 用户令：预付额度只给领导、运维） ══');
  // 2026-10-11 用户令①：原只验 boss；运维也看得到（原在下面「拿不到」名单，翻到这里）
  for (const r of ['boss', 'admin']) {
    as(r);
    const g = await apiFn.main({ action: 'getConfig' });
    ok(g.ok && g.data.canSeeBatch && g.data.fundBatches.length === 2 && g.data.fundLimit === 1500000, r.padEnd(9) + ' 看得到两批和总额度');
  }
  as('sales');
  let g2 = await apiFn.main({ action: 'getConfig' });
  // 2026-11-11 问954：问736（11-07）业务经理全部金额放开——额度只读可看；写仍只领导、运维（下面 addFundBatch 等拦截断言不变）
  ok(g2.ok && g2.data.canSeeBatch === true && g2.data.fundBatches.length === 2, '业务经理看得到批次明细（问736 只读）');
  eq('业务经理看得到总额度（问736 只读）', g2.data.fundLimit, 1500000);
  for (const r of ['keeper', 'purchase', 'bossBr']) { as(r); const g3 = await apiFn.main({ action: 'getConfig' }); ok(g3.ok && !g3.data.canSeeBatch && g3.data.fundBatches.length === 0 && g3.data.fundLimit === undefined, r.padEnd(9) + ' 额度、批次都拿不到（2026-10-04 起；2026-10-11 用户令①：运维放开，分公司领导顶替 admin 作负例）'); }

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
  a = allocFundBatches(batches.concat([{ id: 'b3', date: '2026-09-11', amount: -200000, kind: 'reverse', of: 'b1', reason: '演练录错回冲', note: '冲销' }]),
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
  // 2026-10-03 V1-1 A2-3 口径变更带出（审核「V1-1剩余」A2-3）：原断言「额度页用 allocFundBatches」改为——额度页、qUnitCost fb 用事件模型 allocFundEvents，
  // 看板（冻结）仍用 allocFundBatches。只看代码行，不看注释
  const code = s0 => s0.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');
  const stockJs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'stock', 'index.js'), 'utf8');
  const apiJs = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(/allocFundEvents\(/.test(code(js)) && !/allocFundBatches/.test(code(js)), '预付额度页用事件模型 allocFundEvents（A2-3 口径变更）');
  ok(/FBATCH\.allocFundEvents\(/.test(code(apiJs)) && !/FBATCH\.allocFundBatches\(/.test(code(apiJs)), 'qUnitCost fb 同用 allocFundEvents');
  ok(/allocFundBatches\(/.test(code(stockJs)), '看板（冻结）仍用 allocFundBatches');
  ok(/addFundBatch/.test(js) && /delFundBatch/.test(js), '页面能记一笔、能删一条');
  ok(/mode="date"/.test(wx0) && /bindchange="onFbDate"/.test(wx0), '打款日期可自己选');
  // 2026-10-28 问150：问108-P P5（f73ae50d）把这行改成数格（标签「周转（天）」在上、数在下），断言随写法换，并收严为必须挂在 doneDate 这一行里
  ok(/wx:if="\{\{item\.doneDate\}\}"[^\n]*<view class="hk">周转（天）<\/view><view class="hn">\{\{item\.turnDays\}\}<\/view>/.test(wx0), '用完的批次显示周转天数（数格，只在用完的批次行）');
  ok(/canSeeBatch && hasBatches/.test(wx0), '批次块只给看得见的那几岗');

  console.log(FAIL ? `\nd62 不通过：${FAIL} 项` : '\nd62 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
