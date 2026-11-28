// d1996 · G18 涨价没跟上：审批详情 review.g18（领导）＋业务经理名下待审计划 g18；门槛走 aiconfig.remind.g18MinDiff
// 样本：Φ20×12000 行 30 吨，本单报价 910；价格库当日建龙价 1043、价差 103 → 现挂牌 940；差 30、少赚 900。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司', TODAY = '2026-10-15';
const IN = (id, d, w, pr) => ({ _id: id, code: id, mode: 'in', date: d, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const users = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
const plan = (id, status, q, x) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: q }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '贸易分公司', customerName: '演练客户', projectName: '项目',
    address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit', rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }],
    totalWeight: 30, logs: [], createTime: new Date('2026-10-15T01:00:00Z') }, x || {});
};
const PR = (mill, d) => [{ date: d || '2026-10-14', diameter: 20, category: '螺纹钢', mill, spread: 103, createTime: new Date('2026-10-15T01:10:00Z') }];
const seed = (plans, prices, cfg) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users(); S.orders = [IN('A', '2026-09-20', 100, 1000)]; S.plans = plans; S.prices = prices; S.requests = []; S.counters = []; S.oplogs = [];
  S.aiconfig = cfg ? [Object.assign({ _id: 'CONFIG' }, cfg)] : [];
};
const doc = async (who, id) => { as(who); const r = await api.main({ action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
let api;
const suite = async () => {
  console.log('\n【d1996】G18 审批卡接线');
  seed([plan('P', 'pending', 910)], PR(1043));
  const d = await doc('o-b', 'P'), g = (d.review || {}).g18;
  ok(g && g.status === 'ok' && g.title === '挂牌已涨到 940，这单还按老价 910 报' && g.grid.map(c => c.v).join() === '910,940,30,900', '1 领导看审批：910 对 940、差 30、少赚 900（实得 ' + (g && g.grid && g.grid.map(c => c.v)) + '）');
  ok(g && g.advice === '改价后再审' && /^价格库 /.test(g.source), '2 出处写价格库、建议改价后再审（' + (g && g.source) + '）');
  const ds = await doc('o-s', 'P');
  ok(ds && ds.g18 && ds.g18.status === 'ok' && ds.g18.grid[3].v === '900' && ds.review === undefined, '3 业务经理（本人单）也看得到，且仍没有 review 里的成本毛利');
  ok(!/pl4|fifoGross|even|avg|cost/i.test(JSON.stringify(ds.g18)), '3b 业务经理这份只有报价与价格库，没有成本毛利');
  const ds2 = await doc('o-s2', 'P');
  ok(ds2.err || ds2.g18 === undefined, '4 别的业务经理看不到这单的 g18' + (ds2.err ? '（' + ds2.err + '）' : ''));
  const dk = await doc('o-k', 'P');
  ok(dk.err || (dk.g18 === undefined && !(dk.review && dk.review.g18)), '5 库管看不到');
  seed([plan('P', 'approved', 910)], PR(1043));
  const da = await doc('o-s', 'P');
  ok(da.err || da.g18 === undefined, '5b 已批准的计划不再提示改价（只看待审）');
  seed([plan('P', 'pending', 940)], PR(1043));
  const d0 = await doc('o-b', 'P');
  ok(d0.review && d0.review.g18 && d0.review.g18.status === 'none', '6 报价追平现挂牌（940 对 940）：没触发');
  seed([plan('P', 'pending', 910)], []);
  const dn = await doc('o-b', 'P');
  ok(dn.review && dn.review.g18 && dn.review.g18.status === 'none', '7 价格库没价：不出，不编');
  seed([plan('P', 'pending', 910)], PR(1043), { remind: { g18MinDiff: 50 } });
  const dc = await doc('o-b', 'P');
  ok(dc.review.g18.status === 'none', '8 门槛读配置：领导把最小差调到 50，差 30 不再提醒');
  seed([plan('P', 'pending', 910)], PR(1043), { remind: { g18MinDiff: 20 } });
  const dc2 = await doc('o-b', 'P');
  ok(dc2.review.g18.status === 'ok', '8b 调到 20，差 30 照提醒');
  seed([plan('P', 'pending', 910, { orgUnit: E })], PR(1043));
  const du = await doc('o-be', 'P');
  ok(!du.err && du.review && du.review.g18 && du.review.g18.status === 'ok' && !/avg|layers|dayNo|leftFen/.test(JSON.stringify(du.review.g18)), '9 分公司领导审批也看得到，且没有成本层');
};
const F = 'cloudfunctions/api/index.js';
(async () => {
  api = load(F); await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const REVS = [
    ['业务经理侧不限待审状态', 'p.status === \'pending\' && ownsSales(me, p)) {', 'ownsSales(me, p)) {'],
    ['业务经理侧不下发 g18', 'if (px.g18) out.g18 = px.g18;', ''],
    ['审批侧不读门槛配置', "PLPL.calcG18(rows, prices, beijingToday(), { minDiff: await remindCfgNum('g18MinDiff') })", 'PLPL.calcG18(rows, prices, beijingToday(), {})'],
    ['审批侧不接线', 'g06: g06, g18: g18, remind:', 'g06: g06, remind:']
  ];
  for (const [name, from, to] of REVS) {
    let A2; try { A2 = load(F, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); continue; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x); const keep = api; api = A2;
    try { await suite(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    api = keep; console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + name + '：去掉修复后红了 ' + red.length + ' 条');
  }
  // 默认门槛 10 元/吨（审核 10-16 定）：预览「没触发」帧 910 对 912 不出；差恰好 10 出；反证把默认改回 1 必红
  const chk = P => {
    const rows = q => [{ cat: '螺纹钢', spec: SPEC, weight: 30, quotePrice: q }], px = m => [{ date: '2026-10-14', diameter: 20, category: '螺纹钢', mill: m, spread: 103 }];
    return [P.calcG18(rows(910), px(1015), TODAY).status, P.calcG18(rows(910), px(1023), TODAY).status, P.calcG18(rows(911), px(1023), TODAY).status, P.calcG18(rows(910), px(1015), TODAY, { minDiff: 1 }).status];
  };
  const r1 = chk(load('cloudfunctions/api/planpl.js')).join();
  ok(r1 === 'none,ok,none,ok', '10 默认门槛 10 元/吨：910 对 912 不出、910 对 920（差 10）出、911 对 920 不出、配置调回 1 则 910 对 912 出（实得 ' + r1 + '）');
  const r2 = chk(load('cloudfunctions/api/planpl.js', { replace: [{ from: 'Number.isFinite(o.minDiff) ? o.minDiff : 10', to: 'Number.isFinite(o.minDiff) ? o.minDiff : 1' }] })).join();
  ok(r2 !== 'none,ok,none,ok', '反证 默认门槛改回 1：910 对 912 又出了（实得 ' + r2 + '）');
  console.log(bad ? '\n❌ d1996 有 ' + bad + ' 处不对' : '\n✅ d1996 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
