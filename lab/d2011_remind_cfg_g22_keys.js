// d2011 · setRemindCfg 收 G22～G29 的 12 个 g22_ 门槛与 g18MinDiff：范围与 ai/remind_stock.js KEYS、remind_trend.js CFG_KEYS 一致；默认值不变；页面行不增；趋势侧读得到
'use strict';
const path = require('path');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const TR = require('../cloudfunctions/ai/remind_trend.js'), ST = require('../cloudfunctions/ai/remind_stock.js'), RMD = require('../cloudfunctions/api/remind_order.js');
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '电商分公司' }), U('s', 'sales')];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, patch) => { as(who); return api.main({ action: 'setRemindCfg', patch }); };
  const G22 = Object.keys(TR.CFG_KEYS).filter(k => /^g22_/.test(k));
  ok(G22.length === 12 && Object.keys(ST.KEYS).filter(k => /^g22_/.test(k)).length === 12, '1 趋势侧 12 个 g22_ 键，库存侧登记也是 12 个');
  ok(G22.every(k => RMD.DEFS[k] && RMD.DEFS[k].min === TR.CFG_KEYS[k][1] && RMD.DEFS[k].max === TR.CFG_KEYS[k][2] && RMD.DEFS[k].min === ST.KEYS[k][0] && RMD.DEFS[k].max === ST.KEYS[k][1] && RMD.STORE[k] === k), '1 api 的 DEFS 范围与趋势侧 CFG_KEYS、库存侧 KEYS 逐键一致，存储名＝键名');
  const th0 = TR.resolveTh({});
  ok(G22.every(k => { const m = TR.CFG_KEYS[k]; return RMD.DEFS[k] && Math.round(RMD.DEFS[k].v * m[3] * 1000) / 1000 === th0[m[0]]; }), '1 DEFS 默认值换算后与趋势侧 DEFAULTS 一致（不改默认）');
  ok(RMD.ROWS.length === 9 && !RMD.ROWS.some(r => r.keys.some(k => /^g22_|^g18/.test(k))), '1 页面行仍是 9 行，不展示新键');
  // 逐键写一个范围内的值，库里存得下
  for (const k of G22.concat(['g18MinDiff'])) {
    const lo = RMD.DEFS[k].min, hi = RMD.DEFS[k].max, mid = Math.min(hi, Math.max(lo, Math.ceil((lo + hi) / 2)));
    const r = await call('o-b', { [k]: mid });
    const raw = ((S.aiconfig.find(d => d._id === 'CONFIG') || {}).remind || {})[k];
    ok(r && r.ok && raw === mid, '2 公司领导写 ' + k + '=' + mid + '：' + (r && r.ok ? '收，库里 ' + raw : '拒：' + (r && r.msg)));
    const r2 = await call('o-b', { [k]: hi + 1 });
    ok(r2 && !r2.ok, '2 ' + k + ' 超上限 ' + (hi + 1) + ' 整次不收');
  }
  const r3 = await call('o-b', { g22_undercutTrades: 4, g22_flowRatio: 1.5, g18MinDiff: 12 });
  const rm = S.aiconfig.find(d => d._id === 'CONFIG').remind;
  ok(r3.ok && rm.g22_undercutTrades === 4 && rm.g22_flowRatio === 1.5 && rm.g18MinDiff === 12, '3 一次写多个（含小数倍数）合并存下');
  ok(TR.resolveTh(rm).undercutMinTrades === 4 && ST.cfgFrom(rm).g18MinDiff === 12, '3 趋势侧、库存侧读得到新值');
  const r4 = await call('o-b', { g22_undercutTrades: 6, g22_perDayMax: 9 });
  ok(!r4.ok && S.aiconfig.find(d => d._id === 'CONFIG').remind.g22_undercutTrades === 4, '3 其中一项越界整次不收，不半改');
  const r5 = await call('o-bE', { g22_staleDays: 40 }), r6 = await call('o-s', { g22_staleDays: 40 });
  ok(!r5.ok && !r6.ok && S.aiconfig.find(d => d._id === 'CONFIG').remind.g22_staleDays !== 40, '4 分公司领导、业务不能改（权限不变）');
  const r7 = await call('o-a', { g22_nope: 1 });
  ok(!r7.ok, '4 不认识的键仍拒');
  console.log(bad ? 'd2011：' + bad + ' 红' : 'd2011：全绿'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
