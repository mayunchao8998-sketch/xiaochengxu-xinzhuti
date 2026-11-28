// d1997 · 提醒门槛配置（aiconfig.remind，领导可改）＋分公司领导 G16 库龄档（实时在库层）＋G20 询价事实接线
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const unitTagged = os => os.map(x => ['A', 'B', 'C'].indexOf(x._id) >= 0 ? Object.assign({}, x, { orgUnit: '电商分公司' }) : x);   // Φ20 三批归电商分公司的库（单位领导只算本单位在库池）
const seed = (o, cfg) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '电商分公司' }), U('s', 'sales'), U('k', 'keeper'), U('p', 'purchase')];
  S.aiconfig = [Object.assign({ _id: 'CONFIG', enabled: true, guestEnabled: true }, cfg || {})];
  S.weekly_report_snap = [F.sealed()]; S.orders = (o && o.orders) || unitTagged(F.orders()); S.plans = (o && o.plans) || F.plans(); S.prices = F.prices();
};
const call = async (who, action, extra) => {
  as(who);
  if (!CFG_ACT[action]) return ai.main(Object.assign({ action }, extra || {}));
  const r = await apiM.main(Object.assign({ action }, extra || {}));
  return r && r.ok && r.data && r.data.cfg ? Object.assign({}, r, { data: r.data.cfg }) : r;
};
let ai, apiM, rsM;   // 2026-10-16 合并：门槛读写归 api（setRemindCfg/qRemindCfg），ai 侧只读 aiconfig.remind；这里把写读两个动作改走 api，键用 api 的内部名（holdA/holdB/idle）
const CFG_ACT = { qRemindCfg: 1, setRemindCfg: 1 };
async function suite() {
  console.log('\n【d1997】提醒门槛 / 分公司领导 G16 / G20 接线');
  seed();
  const u = await call('o-bE', 'qRemind'), g = u.ok ? u.data.items.filter(x => x.id === 'G16') : [];
  // 2026-10-16 单位隔离新规则（审查补口 F，09-23 口径）：入库单归公司领导（data.inUnit），单位领导没有入库单池 → 没有在库货 → 不出 G16；不是报错，是空
  ok(u.ok && !u.msg && !u.error && u.data.items.length === 0 && g.length === 0, '1 分公司领导：不收 G16、返回 0 条、不报错（实得 ' + (u.ok ? u.data.items.length + ' 条' : JSON.stringify(u)) + '）');
  ok(u.ok && !(u.data.items || []).some(x => x.band === true) && !JSON.stringify(u).includes('810'), '1b 分公司领导没有库龄档卡、没有累计利息数（旧规则下这里是 30～59 天档 40 吨 810 元）');
  { // 问1169-3：补口 F 的真实落点在 remind_stock.unitOrders（入库单不进单位池）；单位领导对外输出恒空，所以直接断言池本身（撤掉 mode 排除即红）
    const pool = (rsM || require('../cloudfunctions/ai/remind_stock.js')).unitOrders([{ _id: 'i1', mode: 'in', orgUnit: '电商分公司' }, { _id: 'o1', mode: 'out', orgUnit: '电商分公司' }, { _id: 'o2', mode: 'out', orgUnit: '物流分公司' }], '电商分公司');
    ok(pool.length === 1 && pool[0]._id === 'o1', '1f 单位在库池：只含本单位出库单；入库单（归公司领导）不进池、别单位单不进池（实得 ' + pool.map(x => x._id).join('、') + '）');
  }
  const bo0 = await call('o-b', 'qRemind');
  ok(bo0.ok && bo0.data.items.filter(x => x.id === 'G16').length === 1, '1e 对照：公司领导照旧收到 G16（入库单池归他），分公司领导的 0 条不是数据空');
  const js = JSON.stringify(u);
  ok(!/ageDays|excessFen|"L\d|批次|leftFen|7,850|9\d\d,/.test(js) && u.data.items.every(x => x.id === 'G16'), '2 分公司领导的返回里没有精确库龄、批次、成本单价，也没有别的提醒');
  // 1c 本单位在库池：别的单位的批次混进来，结果必须不变；别的单位领导看不到电商分公司的批次
  const base = JSON.stringify(u.data.items);
  const X = Object.assign(F.IN('X', '2026-09-10', F.P20, 30, 1500), { orgUnit: '物流分公司' });
  seed({ orders: unitTagged(F.orders()).concat([X]) });
  const u1 = await call('o-bE', 'qRemind');
  ok(u1.ok && base === '[]' && JSON.stringify(u1.data.items) === base, '1c 另一单位（物流分公司）30 吨 Φ20 入库批次混进库里：电商分公司领导看到的结果仍是空、一字不变');
  S.users.push(U('bL', 'boss', { orgUnit: '物流分公司' }));
  const u3 = await call('o-bL', 'qRemind');
  ok(u3.ok && u3.data.items.length === 0 && !JSON.stringify(u3.data.items).includes('810'), '1d 物流分公司领导同样 0 条：入库批次不属于任何分公司，也看不到电商分公司的数（实得 ' + JSON.stringify(u3.data.items.map(x => x.grid.map(c => c.v))) + '）');
  seed();
  const b = await call('o-b', 'qRemindCfg');
  ok(b.ok && b.data.holdA === 30 && b.data.holdB === 60 && b.data.idle === 20 && b.data.g18MinDiff === 10, '3 没设过：读出来是默认 30／60／20／10（实得 ' + JSON.stringify(b.data) + '）');
  const s1 = await call('o-b', 'setRemindCfg', { patch: { holdA: 40 } });
  ok(s1.ok && s1.data.holdA === 40 && S.aiconfig[0].remind && S.aiconfig[0].remind.holdAgeDays === 40 && S.aiconfig[0].enabled === true && S.aiconfig[0].remindBy === 'b', '4 公司领导改 G16 门槛为 40：落到 aiconfig.remind，别的配置原样（实得 ' + JSON.stringify(s1.data || s1.msg) + '）');
  const u2 = await call('o-bE', 'qRemind');
  ok(u2.ok && u2.data.items.length === 0, '5 门槛改成 40 天后，30 天的层不再提醒（读的是配置，不是写死）（实得 ' + (u2.ok && u2.data.items.length) + ' 条）');
  const bo = await call('o-b', 'qRemind');
  ok(bo.ok && bo.data.items.filter(x => x.id === 'G16').length === 0, '5b 公司领导同样用配置门槛');
  for (const bad1 of [{ holdA: 0 }, { holdA: 1.5 }, { idle: 'abc' }, { holdB: 9999 }]) {
    const r = await call('o-a', 'setRemindCfg', { patch: bad1 });
    ok(!r.ok && S.aiconfig[0].remind.holdAgeDays === 40 && S.aiconfig[0].remind.slowDays === undefined && S.aiconfig[0].remind.bandLongDays === undefined, '6 非法值 ' + JSON.stringify(bad1) + ' 被拒，配置不变（' + (r.msg || '') + '）');
  }
  const rs = await call('o-a', 'setRemindCfg', { patch: { idle: 15, g18MinDiff: 5 } });
  ok(rs.ok && rs.data.idle === 15 && rs.data.g18MinDiff === 5 && rs.data.holdA === 40 && S.aiconfig[0].remind.slowDays === 15, '7 运维也能改，只动传来的项（实得 ' + JSON.stringify(rs.data) + '）');
  for (const [w, nm] of [['o-bE', '分公司领导'], ['o-s', '业务经理'], ['o-k', '库管'], ['o-p', '采购']]) {
    const r = await call(w, 'setRemindCfg', { patch: { holdA: 1 } });
    ok(!r.ok && S.aiconfig[0].remind.holdAgeDays === 40, '8 ' + nm + ' 改不了门槛（' + (r.msg || '') + '）');
    const r2 = await call(w, 'qRemindCfg');
    ok(!r2.ok, '8b ' + nm + ' 读不了门槛配置');
  }
  // G20：待审计划 200 吨 Φ20（在库 125 吨，近 30 天已出 10 吨），缺口 85 吨；均毛利 90/吨
  const O2 = { _id: 'O2', code: 'O2', mode: 'out', wbConfirmed: true, date: '2026-10-12', voided: false, payStatus: 'paid', totalWeight: 10, items: [{ spec: F.P20, weight: 10, saleAmount: 9900 }] };
  const pl = F.plan('P9', 'pending', 200, 950);
  seed({ orders: F.orders().concat([O2]), plans: [pl] });
  const bg = await call('o-b', 'qRemind'), g20 = bg.ok ? bg.data.items.filter(x => x.id === 'G20') : [];
  ok(g20.length === 1 && g20[0].grid.map(c => c.v).slice(0, 2).join() === '1,85', '9 G20 接待审计划：1 笔询价、可用库存 115 吨，缺口 85 吨（实得 ' + (g20[0] && g20[0].grid.map(c => c.v)) + '）');
  ok(g20[0] && g20[0].grid[2] && g20[0].grid[2].label === '错过毛利（元）' && g20[0].grid[2].v === '7,650.00' && g20[0].grid[0].label === '询价（笔）' && g20[0].grid[1].label === '缺口（吨）' && g20[0].grid[2].tag === '估算' && /近 30 天同规格均毛利 90\/吨/.test(g20[0].source), '9b 错过毛利＝缺口×近 30 天同规格均毛利 90/吨（实得 ' + (g20[0] && JSON.stringify(g20[0].grid[2]) + g20[0].source) + '）');
  ok(g20[0] && /^询价 FA-P9 起 × /.test(g20[0].source) && g20[0].advice === '去补货', '9d 出处带询价单号（最早一张待审计划的方案号 FA-P9），按钮「去补货」（实得 ' + (g20[0] && g20[0].source) + '）');
  const pg = await call('o-p', 'qRemind'), pg20 = pg.ok ? pg.data.items.filter(x => x.id === 'G20') : [];
  ok(pg20.length === 1 && !/毛利|估算/.test(JSON.stringify(pg20)), '9c 采购岗同样的缺口，没有毛利金额');
  seed({ orders: F.orders(), plans: [F.plan('P9', 'pending', 30, 950)] });
  const bn = await call('o-b', 'qRemind');
  ok(bn.ok && bn.data.items.filter(x => x.id === 'G20').length === 0 && (bn.data.na || []).indexOf('G20') < 0, '10 库存够（要 30 吨、有 125 吨）：不提醒，也不写暂不可用');
  seed({ orders: F.orders(), plans: [F.plan('P9', 'pending', 200, 950)] });
  const bm = await call('o-b', 'qRemind'), m20 = bm.ok ? bm.data.items.filter(x => x.id === 'G20') : [];
  ok(m20.length === 1 && m20[0].grid[2].v === '暂不可用' && m20[0].missFen === null, '11 近 30 天没有同规格出库：错过毛利写「暂不可用」，不编（实得 ' + (m20[0] && m20[0].grid[2].v) + '）');
}
(async () => {
  const FIL = 'cloudfunctions/ai/index.js';
  ai = load(FIL); apiM = load('cloudfunctions/api/index.js'); await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const API = 'cloudfunctions/api/index.js';
  const REVS = [
    ['分公司领导不读配置', "return R.build(inp, 'unit', await remindCfg());", "return R.build(inp, 'unit');", null, true],
    ['公司领导不读配置', 'return R.build(inp, me.role, await remindCfg());', 'return R.build(inp, me.role);'],
    ['分公司领导也能改门槛', "function canRemindCfg(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && !unitScope(me))); }", "function canRemindCfg(me) { return !!me && (me.role === 'admin' || me.role === 'boss'); }", API],
    ['不校验数值', "r = RMD.patchCfg(cur, e && e.patch);\n  if (!r.ok) return fail(r.msg);", "r = { ok: true, cfg: { off: null } };", API],
    ['业务经理也能改', "function canRemindCfg(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && !unitScope(me))); }", "function canRemindCfg(me) { return !!me && (me.role === 'admin' || me.role === 'boss' || me.role === 'sales'); }", API],
    ['G20 不接询价事实', 'R.companyInput(await data.orders(), pl,', 'R.companyInput(await data.orders(), null,'],
    ['分公司领导不走单位实时层（单位分支判据撤掉，落到公司口径）', "unitB = me.role === 'boss' && !!data.unitScope(me)", "unitB = false"],   // 问1169-6：原 live = null 是等价变异（单位池无入库单、输出恒空）；换成撤掉单位分支，单位领导落进公司池就红
    ['撤 F：单位池把入库单算进去', "o && o.mode !== 'in' && String(o.orgUnit", "o && String(o.orgUnit", 'cloudfunctions/ai/remind_stock.js'],   // 问1169-3：原「撤 F」改的是调用方，输出上不可观测（等价变异）；改成撤 unitOrders 里的入库单排除，1f 直接断言池而变红
    ['分公司领导用公司池', 'live = R.liveSpecs(R.unitOrders(cut, data.unitScope(me)), await data.prices(), today());', 'live = R.liveSpecs(await data.orders(), await data.prices(), today());']
  ];
  // EQ：补口 F 之后分公司领导没有入库单池、qRemind 对他恒为空，这两条改动在输出上不可观测（旧规则下由 G16 库龄档断言抓）；仍逐条加载运行，期望 0 红并如实印出，不删探针、不当成能抓住
  for (const [name, from, to, tgt, eq] of REVS) {
    let a2, p2, r2; try { if (tgt === 'cloudfunctions/ai/remind_stock.js') r2 = load(tgt, { replace: [{ from, to }] }); else if (tgt) p2 = load(tgt, { replace: [{ from, to }] }); else a2 = load(FIL, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); continue; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x); const keep = ai, keepA = apiM, keepR = rsM; if (a2) ai = a2; if (p2) apiM = p2; if (r2) rsM = r2;
    try { await suite(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    ai = keep; apiM = keepA; rsM = keepR; console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    if (eq) ok(red.length === 0, '反证（等价改动，新规则下单位领导无池，输出不可观测）' + name + '：红 ' + red.length + ' 条，期望 0');
    else ok(red.length > 0, '反证 ' + name + '：去掉修复后红了 ' + red.length + ' 条');
  }
  console.log(bad ? '\n❌ d1997 有 ' + bad + ' 处不对' : '\n✅ d1997 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
