// 演练七十五 · 2026-09-17：AI 云函数的取数口径 = api / 小程序页面的口径
// 用线上数据快照（只读的本地副本；没有就用种子数据）逐项比，防止以后两边悄悄分叉。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const data = require(path.join(AI, 'data.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const { expandPrices } = require(path.join(AI, 'price.js'));
const { mkPage } = require('./mpload');

let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SNAP = process.env.LIVE_SNAPSHOT || '/private/tmp/claude-501/-Users-machao-Desktop--------/b9f82261-099f-45d4-a0b5-0f59d920a435/scratchpad/live_snapshot.json';
const fix = v => Array.isArray(v) ? v.map(fix) : (v && typeof v === 'object') ? (Object.keys(v).length === 1 && v.$date !== undefined ? new Date(v.$date) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v;

(async () => {
  console.log('\n【d75】AI 取数口径与 api 一致');
  let src = 'seed';
  if (fs.existsSync(SNAP)) {
    const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    Object.keys(snap).forEach(k => { S[k] = fix(snap[k]); });
    S.users.forEach(u => { if (u.phoneVerified === undefined) u.phoneVerified = true; });
    src = '线上快照';
  } else {
    require('./seedstock').inject();
    S.users = [{ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', company: '甲', phoneVerified: true },
               { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true }];
    S.plans = S.plans || []; S.prices = S.prices || [];
  }
  console.log('  数据来源：' + src + '（订单 ' + S.orders.length + '、计划 ' + (S.plans || []).length + '）');
  const live = S.orders.filter(o => o.voided !== true);
  const guest = S.users.find(u => u.role === 'guest' && u.status === 'active' && (u._openid || u.uid));
  const gid = guest && (guest._openid || guest.uid);

  // ① 客户现货
  as(gid); let r = await api.main({ action: 'qGuestStock' });
  const mine = data.guestStockFrom(live, S.plans || []);
  const norm = a => JSON.stringify(a.slice().sort((x, y) => x.spec.localeCompare(y.spec)));
  ok(r.ok && norm(r.data.specs) === norm(mine.specs), '客户现货（' + mine.specs.length + ' 个规格）与 qGuestStock 逐项一致');
  // 2026-10-17 审核：qGuestStock 不再逐规格回已锁（aab144ed B 组 S：客户只看合计，同 d495），改核合计吨数
  const lkSum = Number((mine.locked || []).reduce((a, x) => a + (Number(x.weight) || 0), 0).toFixed(3));
  ok(r.ok && !('locked' in r.data) && r.data.lockedTotal === lkSum, '已锁待提合计与 qGuestStock 一致（' + lkSum + ' 吨）');

  // ② 客户挂牌价
  r = await api.main({ action: 'qGuestQuotes' });
  const q = data.guestQuotesFrom(live, S.prices || []);
  const pick = a => JSON.stringify(a.map(x => [x.spec, x.mill, x.chg]).sort());
  ok(r.ok && pick(r.data.items) === pick(q), '客户挂牌价与涨跌（' + q.length + ' 个规格）与 qGuestQuotes 一致');
  ok(!q.some(x => 'left' in x || 'cost' in x || 'price' in x), '客户挂牌价里不带吨数、成本、指导价');

  // ③ 客户「我的计划」
  r = await api.main({ action: 'myPlans' });
  const gp = data.guestPlansFrom(S.plans || [], Object.assign({}, guest, { _openid: gid }));
  const apiCodes = (r.data || []).map(p => p.schemeCode || p.code || '').sort();
  ok(r.ok && JSON.stringify(gp.map(p => p.code).sort()) === JSON.stringify(apiCodes.slice(0, 20)), '客户「我的计划」与 myPlans 同一批（' + gp.length + ' 张）');
  ok(!JSON.stringify(gp).match(/quotePrice|salePrice/), '客户计划里不带价格');

  // ④ 业务经理「我的计划」⊆ api.qPlans 能看到的
  for (const u of S.users.filter(x => x.role === 'sales' && x.status === 'active')) {
    const me = Object.assign({}, u, { _openid: u._openid || u.uid });
    as(me._openid);
    let apiSeen = [];
    for (const st of ['pending', 'approved', 'rejected', 'customer_submitted', 'locked']) {
      const x = await api.main({ action: 'qPlans', status: st });
      if (x.ok) apiSeen = apiSeen.concat(x.data.map(p => p._id), x.data.map(p => p.planId || p.schemeCode || ''));
    }
    const envx = { plans: async () => S.plans || [], orders: async () => live, prices: async () => expandPrices(S.prices || []) };
    const out = await asst.answer(me, 'myPlans', {}, core.ymdAdd('2026-09-17', 0), envx);
    const ids = (S.plans || []).filter(p => (out.table || []).some(t => t.编号 === (p.schemeCode || '—'))).map(p => p._id);
    const extra = ids.filter(id => apiSeen.indexOf(id) < 0 && apiSeen.indexOf((S.plans.find(p => p._id === id) || {}).schemeCode) < 0 && (S.plans.find(p => p._id === id) || {})._openid !== me._openid);
    if (extra.length) console.log('     多出：', extra.map(id => { const p = S.plans.find(x => x._id === id); return p.schemeCode + ' ' + p.status + ' sm=' + p.salesManager + ' so=' + String(p.salesOpenid || '').slice(-4) + ' me=' + me._openid.slice(-4) + ' by=' + String(p._openid).slice(-4); }).join(' | '));
    ok(extra.length === 0, u.name + '：助手列出的计划都在 qPlans 可见范围内（' + ids.length + ' 张）');
  }

  // ④b 快照里没人有计划的角色，用脱敏样例补验：一位有计划的客户 + 一位和姚、李不重叠的业务经理
  S.users.push({ _id: 'gx', _openid: 'o-gx', name: '样例客户', role: 'guest', status: 'active', company: '样例公司', phoneVerified: true },
               { _id: 'sx', _openid: 'o-sx', name: '王样例', role: 'sales', status: 'active', phoneVerified: true });
  const mk = (id, st, by, sm, so, q) => ({ _id: id, schemeCode: id.toUpperCase(), status: st, _openid: by, salesManager: sm, salesOpenid: so,
    customerName: '样例公司', totalWeight: 5, planDate: '2026-09-16', createTime: new Date('2026-09-16T0' + (id.length % 9) + ':00:00Z'),
    rows: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: q }], trucks: [{ truckNo: '晋A1', rows: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: q }] }] });
  S.plans.push(mk('sx-1', 'customer_submitted', 'o-gx', '王样例', '', 3300), mk('sx-2', 'pending', 'o-gx', '王样例', 'o-sx', 3310),
               mk('sx-3', 'rejected', 'o-gx', '王样例', '', 3320), mk('sx-4', 'pending', 'o-sx', '王样例', 'o-sx', 3330),
               mk('sx-5', 'pending', 'o-s-other', '王样例', 'o-other', 3340), mk('sx-6', 'locked', 'o-gx', '', 'o-sx', 3350));
  as('o-gx'); r = await api.main({ action: 'myPlans' });
  const gp2 = data.guestPlansFrom(S.plans, { _openid: 'o-gx' });
  ok(r.ok && gp2.length === 4 && JSON.stringify(gp2.map(p => p.code).sort()) === JSON.stringify(r.data.map(p => p.schemeCode).sort()), '样例客户：「我的计划」4 张，与 myPlans 同一批');
  ok(!/33[0-5]0|quotePrice/.test(JSON.stringify(gp2)), '样例客户：计划里不带单价（myPlans 对已确认的计划也会剥价）');
  as('o-sx');
  let seen2 = [];
  for (const st of ['pending', 'approved', 'rejected', 'customer_submitted', 'locked']) {
    const x = await api.main({ action: 'qPlans', status: st });
    if (x.ok) seen2 = seen2.concat(x.data.map(p => p.schemeCode));
  }
  const out2 = await asst.answer({ _openid: 'o-sx', name: '王样例', role: 'sales' }, 'myPlans', {}, '2026-09-17',
    { plans: async () => S.plans, orders: async () => live, prices: async () => expandPrices(S.prices || []) });
  const codes2 = (out2.table || []).map(t => t.编号);
  ok(codes2.indexOf('SX-5') < 0, '样例业务经理：名字对得上但归属是别人（SX-5）→ 看不到');
  // 2026-09-23 待办 0.9（用户定 D3）：不再按名字认，只有名字没有 salesOpenid 的不算本人的
  ok(['SX-2', 'SX-4', 'SX-6'].every(c => codes2.indexOf(c) >= 0), '样例业务经理：账号归属是本人的 3 张都看得到：' + codes2.join('、'));
  ok(codes2.indexOf('SX-1') < 0 && codes2.indexOf('SX-3') < 0, '只写着他名字、没账号归属的（SX-1 认领池、SX-3）不算「我的计划」');
  ok(codes2.every(c => seen2.indexOf(c) >= 0), '样例业务经理：助手列出的每一张都在 qPlans 可见范围内');

  // ⑤ 在库 / 保本价 与 出库定价页（profit）同口径
  const pg = mkPage('pages/profit/index.js', { call: async () => [] });
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const prices = expandPrices(S.prices || []);
  const pst = pg.buildStock(live, prices);
  const ast = core.stockBySpec(live, prices, today);
  let diff = 0;
  pst.forEach(x => { const y = ast[x.spec]; if (!y || Math.abs(y.bal - x.bal) > 0.002) diff++; });
  ok(diff === 0 && pst.length === Object.keys(ast).length, '在库吨数（' + pst.length + ' 个规格）与出库定价页 FIFO 余额一致；成本逐层分配由 d987 核验');

  // ⑥ 进销存与毛利 = 经营报告（周报、月报）
  // 10-04 18 号周报新页不再自算：数全取 qWeeklyReport（服务端 FIFO）。对照改为「服务端 qWeeklyReport 本期四数 ＝ AI bizWindow 同区间」，页面只验照回包显示
  if (!S.users.some(u => u._openid === 'o-d75-boss')) S.users.push({ _id: 'd75boss', _openid: 'o-d75-boss', name: 'FAKE_领导', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true });
  globalThis.wx.getStorageSync = k => (k === 'user_role' ? 'boss' : '');
  for (const kind of ['week', 'month']) {
    as('o-d75-boss'); const rr = await api.main({ action: 'qWeeklyReport', period: { kind } });
    const R = rr && rr.ok ? rr.data : null;
    if (!R || !R.ready || !R.summary) { ok(false, '经营报告 qWeeklyReport 没算出来（' + kind + '）：' + JSON.stringify(R && (R.code || R.missing) || rr && rr.msg)); continue; }
    const [st, en] = R.period.current;
    const bw = core.bizWindow(live, prices, st, en);
    const w2 = n => (Number(n || 0) / 10000).toFixed(3);
    const gross = w2(R.summary.grossFen / 100), sale = w2(R.summary.saleFen / 100);
    const pend = Number(R.summary.pendingMilli) || 0;
    ok(sale === w2(bw.outSale + bw.dSale), (kind === 'week' ? '周报' : '月报') + '（' + st + '~' + en + '）销售额 ' + sale + ' 万元，与 AI 口径一致（AI：' + w2(bw.outSale + bw.dSale) + '；待核 ' + pend + ' 千克整行移出四数时不比）');
    ok(gross === w2(bw.gross), (kind === 'week' ? '周报' : '月报') + '毛利 ' + gross + ' 万元，与 AI 口径一致（AI：' + w2(bw.gross) + '）');
    const rp = mkPage('pages/report/index.js', { call: async (a) => (a === 'qWeeklyReport' ? R : []) });
    rp.onLoad({ kind });
    await new Promise(res => setTimeout(res, 300));
    const g = rp.data.v && rp.data.v.cards && rp.data.v.cards.find(c => c.key === 'gross');
    ok(g && g.val === (R.summary.grossFen < 0 ? '−' : '') + String(Math.floor(Math.abs(R.summary.grossFen) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + String(Math.abs(R.summary.grossFen) % 100).padStart(2, '0'), '经营报告页（' + kind + '）毛利照回包显示：' + (g && g.val));
  }

  console.log(bad === 0 ? '\n✅ d75 全部通过' : ('\n❌ d75 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
