// AI 贸易 T02 · 完整读取、指纹、按依赖降级、权威盈亏适配（手册 01 T02、02 §3、04 D01～D03、D05；2026-10-03）
// 先红后绿：写在 cloudfunctions/aitrade/source.js、profit.js 之前。
'use strict';
const path = require('path');
const F = require('./fixtures');
const S = F.S;
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const src = () => require(path.join(F.FN_DIR, 'source.js'));
const store = () => require(path.join(F.FN_DIR, 'store.js'));
const id = n => 'R' + String(n).padStart(6, '0');
function seed(coll, n, extra) { S[coll] = []; for (let i = 1; i <= n; i++) S[coll].push(Object.assign({ _id: id(i), date: '2026-09-' + String(1 + (i % 28)).padStart(2, '0'), w: i }, extra || {})); }

T('D01', '分页读全：100/101、1000/1001、20000/20001；越技术上限显式不完整、不截断成「无」', async ck => {
  for (const [n, cap, full] of [[100, 20000, true], [101, 20000, true], [1000, 20000, true], [1001, 20000, true], [20000, 20000, true], [20001, 20000, false], [1001, 1000, false], [1000, 1000, true]]) {
    F.fresh(); seed('orders', n);
    const r = await src().readAll('orders', {}, { maxRows: cap });
    if (full) ck(r.complete === true && r.rows.length === n && r.manifest.countRead === n && !r.code, n + ' 条（上限 ' + cap + '）：完整读到 ' + r.rows.length + ' 条');
    else ck(r.complete === false && r.code === 'SOURCE_OVER_LIMIT' && r.rows.length === cap && r.manifest.complete === false, n + ' 条（上限 ' + cap + '）：显式不完整 SOURCE_OVER_LIMIT，读到 ' + r.rows.length + ' 条（' + r.code + '）');
  }
  F.fresh(); seed('orders', 250);
  let pages = 0; const st = store(), orig = st.biz.page;
  st.biz.page = async function (c, w, after, lim) { pages++; ck(lim === 100 || pages > 3, '每页 100 条（第 ' + pages + ' 页 limit=' + lim + '）'); return orig.apply(this, arguments); };
  const r = await src().readAll('orders', {}, { maxRows: 20000 });
  st.biz.page = orig;
  ck(r.complete && r.rows.length === 250 && pages >= 3, '250 条分 3 页读全（' + pages + ' 次）');
  ck(r.rows.map(x => x._id).join() === S.orders.map(x => x._id).join(), '按 _id 升序、无重无漏');
  F.fresh(); seed('orders', 3); S.orders.push({ _id: 7, w: 1 });
  const bad = await src().readAll('orders', {}, { maxRows: 20000 });
  ck(bad.complete === false && bad.code === 'SOURCE_BAD_ID', '非字符串 _id：游标不可靠，显式不完整（' + bad.code + '）');
  F.fresh(); seed('orders', 5);
  for (const cap of [0, -1, NaN, Infinity, '100', null]) {
    const x = await src().readAll('orders', {}, { maxRows: cap });
    ck(x.complete === false && x.code === 'SOURCE_LIMIT_INVALID', '上限 ' + String(cap) + '：拒绝（不当无限、不当 0 条完整）');
  }
});

T('D02', '页间增删、读取失败、前后指纹变化：不静默漏读；重读最多两次，仍变标不稳定；不称事务快照', async ck => {
  F.fresh(); seed('orders', 150);
  const st = store(), orig = st.biz.page;
  let n = 0;
  st.biz.page = async function () { n++; if (n === 2) S.orders.splice(10, 1); return orig.apply(this, arguments); };   // 第一页读完后删掉一条已读过的
  let r = await src().readAll('orders', {}, { maxRows: 20000 });
  st.biz.page = orig;
  ck(r.manifest.countBefore === 150 && r.manifest.countAfter === 149 && r.rows.length === 149, '页间删除：最终读到的与库一致（计数前 150、后 149）');
  ck(r.stable === true && r.retries === 1, '收集与核验不一致时重读，一次后稳定（retries=' + r.retries + '）');
  ck(r.manifest.fingerprintBefore !== r.manifest.fingerprintAfter || r.retries > 0, '指纹前后都留');
  ck(!/snapshot|快照/i.test(JSON.stringify(r.manifest)), 'manifest 不写「快照」字样');

  F.fresh(); seed('orders', 150);
  n = 0;
  const st2 = store(), orig2 = st2.biz.page;   // fresh() 清了模块缓存，要重取 store 再打桩
  st2.biz.page = async function () { n++; S.orders.push({ _id: 'Z' + String(n).padStart(6, '0'), w: n }); return orig2.apply(this, arguments); };   // 一直在写
  r = await src().readAll('orders', {}, { maxRows: 20000 });
  st2.biz.page = orig2;
  ck(r.stable === false && r.complete === false && r.code === 'SOURCE_UNSTABLE' && r.retries === 2, '持续变化：重读两次仍变 → SOURCE_UNSTABLE、不完整（retries=' + r.retries + '）');

  F.fresh(); seed('orders', 250);
  S.__throwNth = { col: 'orders', skip: 1 };
  r = await src().readAll('orders', {}, { maxRows: 20000 });
  ck(r.complete === false && r.code === 'SOURCE_READ_FAILED' && r.rows.length === 0, '第二页读失败：整源不完整，不交半截（rows=' + r.rows.length + '）');

  F.fresh(); seed('orders', 120);
  const a = await src().readAll('orders', {}, { maxRows: 20000 });
  const b = await src().readAll('orders', {}, { maxRows: 20000 });
  ck(a.manifest.fingerprintAfter === b.manifest.fingerprintAfter && /^[0-9a-f]{64}$/.test(a.manifest.fingerprintAfter), '同内容同指纹（sha256）');
  S.orders[5].w = 999;
  const c = await src().readAll('orders', {}, { maxRows: 20000 });
  ck(c.manifest.fingerprintAfter !== a.manifest.fingerprintAfter, '改一个字段指纹就变');
  ck(['collection', 'countBefore', 'countRead', 'countAfter', 'fingerprintBefore', 'fingerprintAfter', 'completedAt', 'complete'].every(k => k in c.manifest), 'SourceManifest 八个字段齐（02 §3）');

  // 业务字段不能决定读哪个集合
  let thrown = false; try { await src().readAll('counters', {}, { maxRows: 100 }); } catch (e) { thrown = true; }
  ck(thrown, '不在业务只读白名单的集合：拒绝');
});

T('D03', '按依赖降级：prices 失败不出价格 / 盈亏，订单状态照常；orders 失败不当 0 库存；库存 / 成交事实等 A1 → 依赖阻塞', async ck => {
  F.fresh(); seed('orders', 30); seed('plans', 5); seed('prices', 10);
  S.__throwOn = { prices: '读超时' };
  let f = await src().readFacts({ scopeKey: 'role:sales', requiredSources: ['orders', 'plans'], optionalSources: ['prices'] }, {});
  S.__throwOn = null;
  ck(f.complete === true, 'prices 不是必需源：失败不阻断订单 / 计划（complete=' + f.complete + '）');
  ck(f.missing.some(m => m.source === 'prices' && m.code === 'SOURCE_READ_FAILED') && f.market === null, 'prices 失败：market=null、列缺口');
  ck(f.sourceManifest.find(m => m.collection === 'orders').complete === true && f.sourceManifest.find(m => m.collection === 'plans').complete === true, 'orders / plans 照常完整');
  S.__throwOn = { orders: '读超时' };
  f = await src().readFacts({ scopeKey: 'role:boss', requiredSources: ['orders', 'plans'] }, {});
  S.__throwOn = null;
  ck(f.complete === false && f.stock === null && f.trades === null, 'orders 失败：不完整，stock / trades 为 null（不是 []、不是 0）');
  F.fresh(); seed('orders', 3);
  f = await src().readFacts({ scopeKey: 'role:boss', requiredSources: ['orders'] }, {});
  ck(f.stock === null && Array.isArray(f.trades), '仅读orders、未读plans：成交可派生，库存可售因占用源缺失仍null');
  ck(f.missing.some(m => m.source === 'stock' && m.code === 'OCCUPANCY_SOURCE_INCOMPLETE' && m.dep === 'plans'), '库存缺失须说明plans占用源未完整读取');
  ck(f.costStatus === 'VIA_PROFIT_ADAPTER' && f.missing.some(m => m.source === 'cost' && m.code === 'VIA_PROFIT_ADAPTER'), 'costStatus=VIA_PROFIT_ADAPTER：成本只经 profitAdapter 出，FactBundle 不带（V1-2 引擎已定，原期望 FIFO_NOT_READY 随之改）');
  ck(f.asOfBJ === '2026-10-03' && f.scopeKey === 'role:boss', 'asOfBJ 用北京日（固定钟 2026-10-03）');
  ck(!/"w":|"_id":"R0/.test(JSON.stringify(f)), 'FactBundle 不带原始行');
  let bad = false; try { await src().readFacts({ scopeKey: 'x', requiredSources: ['counters'] }, {}); } catch (e) { bad = true; }
  ck(bad, 'requiredSources 只能是登记过的源');
});

// 2026-10-03 V1-2：FIFO 引擎已定（shared/fifo.js，d510），原 D05「未就绪 → FIFO_NOT_READY」随之改为验真实结果（期望变更报审核）。
const PROFIT = () => require(path.join(F.FN_DIR, 'profit.js'));
function seedPnl() {
  F.fresh();
  S.prices = [];
  S.orders = [
    { _id: 'R000001', code: 'RK-1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 80, settled: true, costPrice: 3000, costAmount: 240000 }] },
    { _id: 'R000002', code: 'RK-2', mode: 'in', date: '2026-09-10', items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3100, costAmount: 155000 }] },
    { _id: 'R000003', code: 'CK-1', mode: 'out', wxStatus: 'done', date: '2026-09-15', orgUnit: '集采分公司', items: [{ spec: 'Φ16×9000', weight: 80, salePrice: 3300, saleAmount: 264000 }] },
    { _id: 'R000004', code: 'CK-2', mode: 'out', wxStatus: 'done', date: '2026-09-20', orgUnit: '贸易分公司', items: [{ spec: 'Φ20×9000', weight: 5, salePrice: 3200, saleAmount: 16000 }] }
  ];
}
// 2026-10-03 审核 1635 K2：全公司口径（role:boss）必须带 actor，下面各调用补传公司领导 actor——是输入补齐，期望值不变
const BOSS = { role: 'boss', orgUnit: '公司领导' };
const NUMS = ['quantityMilli', 'pendingMilli', 'saleFen', 'cogsFen', 'grossFen', 'fundingFen', 'knownOtherCostFen', 'contributionFen', 'calculationVersion', 'sourceHash'];

T('D05', '权威盈亏 actual：只走已定 FIFO 引擎；D09 资金 80吨×14天×0.45=50400分；未知费用 null 不当 0', async ck => {
  seedPnl();
  const srcs = await src().readSources(['orders', 'prices'], [], {});
  const a = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: BOSS });
  ck(a.ready === true && a.method === 'FIFO' && a.calculationVersion === 'fifo-c3-1' && /^[0-9a-f]{64}$/.test(a.sourceHash), 'ready、FIFO、版本 fifo-c3-1、sourceHash 64 位');
  ck(a.quantityMilli === 80000 && a.saleFen === 26400000 && a.cogsFen === 24000000 && a.grossFen === 2400000, '80 吨扣最早层 @3000：成本 24,000,000 分、毛利 2,400,000 分（实得 ' + a.cogsFen + ' / ' + a.grossFen + '）');
  ck(a.fundingFen === 50400, 'D09 资金成本 80 吨 × 14 天 × 45 分 = 50,400 分（实得 ' + a.fundingFen + '）');
  ck(a.knownOtherCostFen === null && a.contributionFen === null && a.missing.indexOf('KNOWN_OTHER_COST') >= 0, '已知其他费用没有来源 → null，扣已知费用后收益也 null，不当 0');
  const a0 = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: BOSS, knownOtherCostFen: 0 });
  ck(a0.contributionFen === 2400000 - 50400, '给了已知费用 0 分 → 扣已知费用后收益 = 毛利 − 资金 = ' + (2400000 - 50400) + '（实得 ' + a0.contributionFen + '）');
  ck(a.costStatus === 'settled' && a.amountQuality === 'exact' && a.ageBasis === 'fifo_layer_days', '已结算层：settled / exact');
  ck(!/RK-|#|"date"/.test(JSON.stringify(a.layers)), 'layers 只给按类别的吨数，不带层号 / 入库日 / 逐层成本（防反推进价）');
  const b = await PROFIT().actual({ businessRefs: ['CK-2'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: BOSS });
  ck(b.ready === true && b.pendingMilli === 5000 && b.quantityMilli === 0 && b.saleFen === 0 && b.cogsFen === 0 && b.costStatus === 'pending' && b.amountQuality === 'partial', '此前无货 → 5 吨待核，数量 / 收入 / 成本 / 毛利同组移出');
  const nf = await PROFIT().actual({ businessRefs: ['CK-9'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: BOSS });
  ck(nf.ready === false && nf.code === 'REF_NOT_FOUND' && NUMS.every(k => nf[k] === null), '单号不存在 → REF_NOT_FOUND、数字全 null');
  const fs = require('fs');
  const code = fs.readFileSync(path.join(F.FN_DIR, 'profit.js'), 'utf8');
  ck(!/calcPL|avgAsOf|fifoRemain|avgCost/.test(code.replace(/\/\/.*$/gm, '')), 'profit.js 不调旧 calcPL / avgAsOf / fifoRemain / 均价');
  ck(/require\('\.\/runtime\/fifo\.js'\)/.test(code) && !/function fifoBuild|function settleLine/.test(code), 'profit.js 只引已定引擎副本，不另写一份算法');
});

T('D05b', '权威盈亏 前置：源不完整、范围解析不了一律不出数字', async ck => {
  seedPnl();
  const srcs = await src().readSources(['orders', 'prices'], [], {});
  const bad = Object.assign({}, srcs, { prices: Object.assign({}, srcs.prices, { complete: false }) });
  const x = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: bad, actor: BOSS });
  ck(x.ready === false && x.code === 'SOURCE_INCOMPLETE' && NUMS.every(k => x[k] === null) && x.missing.indexOf('SOURCE:prices') >= 0, '报价源不完整 → SOURCE_INCOMPLETE、数字全 null');
  const y = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'unit:集采分公司' }, { sources: srcs });
  ck(y.ready === false && y.code === 'SCOPE_UNRESOLVED', '单位范围没给 inScope → SCOPE_UNRESOLVED，不默认全公司');
  const inU = o => o.orgUnit === '贸易分公司';
  const z = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'unit:贸易分公司' }, { sources: srcs, inScope: inU });
  ck(z.ready === false && z.code === 'REF_NOT_FOUND', '别单位的单号按范围筛掉 → REF_NOT_FOUND，不回别单位的钱');
  const v = await PROFIT().preview({ specKey: 'Φ16×9000', quantityMilli: 1000, salePriceFenPerTon: 340000, holdUntil: '2026-10-17', scope: 'unit:贸易分公司', asOf: '2026-10-03' }, { sources: srcs, queue: [], inScope: inU });
  ck(v.ready === true, '试算按全公司成本层算（层是一本账），单位范围只决定能不能看');
  const w = await PROFIT().preview({ specKey: 'Φ16×9000', quantityMilli: 1000, salePriceFenPerTon: 340000, holdUntil: '2026-10-17', scope: 'unit:贸易分公司', asOf: '2026-10-03' }, { sources: srcs, queue: [] });
  ck(w.ready === false && w.code === 'SCOPE_UNRESOLVED', '试算同样：范围解析不了不出');
  // 2026-10-03 审核 1635 K2 ＋ 1640 甲：全公司口径漏传 actor 一律不出；贸易分公司领导与公司领导逐字节一致；电商领导照旧不算全公司
  const na = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs });
  const nv = await PROFIT().preview({ specKey: 'Φ16×9000', quantityMilli: 1000, salePriceFenPerTon: 340000, holdUntil: '2026-10-17', scope: 'role:boss', asOf: '2026-10-03' }, { sources: srcs, queue: [] });
  ck(na.code === 'SCOPE_UNRESOLVED' && nv.code === 'SCOPE_UNRESOLVED' && NUMS.every(k => na[k] === null), 'scope role:boss 不带 actor → actual ' + na.code + '、preview ' + nv.code + '，数字全 null');
  const qa = { businessRefs: ['CK-1', 'CK-2'], asOf: '2026-10-03', scope: 'role:boss' };
  const ta = await PROFIT().actual(qa, { sources: srcs, actor: { role: 'boss', orgUnit: '贸易分公司' } }), ba = await PROFIT().actual(qa, { sources: srcs, actor: BOSS });
  ck(ta.ready === true && JSON.stringify(ta) === JSON.stringify(ba), '贸易分公司领导 actual 与公司领导逐字节一致（' + ta.cogsFen + ' / ' + ba.cogsFen + '）');
  const ea = await PROFIT().actual(qa, { sources: srcs, actor: { role: 'boss', orgUnit: '集采分公司' } });
  ck(ea.code === 'SCOPE_UNRESOLVED', '集采分公司领导带 actor 写 role:boss → ' + ea.code + '（不按全公司）');
  const ua = await PROFIT().actual(qa, { sources: srcs, actor: { role: 'boss' } });
  ck(ua.code === 'SCOPE_UNRESOLVED', '手构 actor 无 orgUnit（undefined）→ ' + ua.code + '（审核 4c655a7 L1：不放宽；空串仍按公司领导）');
});

T('D10', '权威盈亏 preview：排在已批未发计划之后影子分配，不占实物、不改 actual', async ck => {
  seedPnl();
  const srcs = await src().readSources(['orders', 'prices'], [], {});
  const q = { specKey: 'Φ16×9000', quantityMilli: 20000, salePriceFenPerTon: 340000, holdUntil: '2026-10-17', scope: 'role:boss', asOf: '2026-10-03' };
  const v = await PROFIT().preview(q, { sources: srcs, queue: [], actor: BOSS });
  ck(v.ready === true && v.quantityMilli === 20000 && v.cogsFen === 6200000 && v.saleFen === 6800000 && v.grossFen === 600000, '队列空：20 吨扣剩余 RK-2 层 @3100 → 成本 6,200,000 分、毛利 600,000 分（实得 ' + v.cogsFen + ' / ' + v.grossFen + '）');
  ck(v.fundingFen === 20 * 37 * 45, '资金：20 吨 × 37 天（09-10 → 10-17）× 45 分 = ' + (20 * 37 * 45) + '（实得 ' + v.fundingFen + '）');
  const v2 = await PROFIT().preview(q, { sources: srcs, actor: BOSS, queue: [{ id: 'P1', rows: [{ spec: 'Φ16×9000', weight: 40, saleAmount: 136000 }] }] });
  ck(v2.quantityMilli === 10000 && v2.pendingMilli === 10000 && v2.costStatus === 'pending', '先提交的计划先占 40 吨 → 试算只剩 10 吨可配，10 吨待核（UNMATCHED）');
  const a = await PROFIT().actual({ businessRefs: ['CK-1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: srcs, actor: BOSS });
  ck(a.cogsFen === 24000000 && a.fundingFen === 50400, '试算之后 actual 不变（影子不占实物）');
  const nq = await PROFIT().preview(q, { sources: srcs, actor: BOSS });
  ck(nq.ready === false && nq.code === 'PLAN_QUEUE_MISSING', '没给已批未发队列 → PLAN_QUEUE_MISSING，不当「前面没人排」');
  const nh = await PROFIT().preview(Object.assign({}, q, { holdUntil: '' }), { sources: srcs, queue: [], actor: BOSS });
  ck(nh.ready === true && nh.fundingFen === null && nh.contributionFen === null && nh.missing.indexOf('HOLD_UNTIL') >= 0, '没给持有到哪天 → 资金成本 null（D09 不当 0）');
  const bk = await PROFIT().preview(Object.assign({}, q, { specKey: '螺纹钢 Φ16×9米' }), { sources: srcs, queue: [], actor: BOSS });
  ck(bk.ready === false && bk.code === 'BAD_INPUT', '传的不是规格键（原规格串）→ BAD_INPUT');
});

module.exports = { cases: cases };
