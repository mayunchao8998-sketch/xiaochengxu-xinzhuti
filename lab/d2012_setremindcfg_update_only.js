// d2012 · setRemindCfg 只 update 本次改的 remind.<key>（开关逐键），remindBy／remindAt 写顶层；CONFIG 里别的字段一个都不碰（对象引用都不换）；文档不存在才补建
'use strict';
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async patch => { as('o-b'); return api.main({ action: 'setRemindCfg', patch }); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' })];
  const keep = { limit: 20, nested: { a: 1 } }, other = { x: 7 };
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, keep, perUser: 20, remind: { slowDays: 15, creditUsedPct: 80, g22_voidCount: 5, off: { lowPrice: true, idle: true } }, other }];
  const d0 = () => S.aiconfig.find(x => x._id === 'CONFIG');
  const r = await call({ lowProfit: 45, g22_undercutTrades: 4, off: { spread: true, idle: false } });
  const d = d0();
  ok(r && r.ok, '1 写入成功');
  ok(d.remind.g10_lowProfit === 45 && d.remind.g22_undercutTrades === 4, '1 本次改的键写进 remind');
  ok(d.remind.slowDays === 15 && d.remind.creditUsedPct === 80 && d.remind.g22_voidCount === 5, '1 remind 里别的键原样（slowDays／creditUsedPct／g22_voidCount）');
  ok(d.remind.off.spread === true && d.remind.off.lowPrice === true && d.remind.off.idle === undefined, '1 开关逐键：新开 spread、留着 lowPrice、关掉 idle');
  ok(d.keep === keep && d.other === other && d.enabled === true && d.guestEnabled === true && d.perUser === 20, '1 CONFIG 其它字段一个都没碰（对象引用没换：整份 set 会换掉）');
  ok(typeof d.remindBy === 'string' && !!d.remindAt, '1 remindBy／remindAt 写在顶层');
  const r2 = await call({ lowPrice: 9999 });
  ok(r2 && !r2.ok && d0().remind.g10_lowProfit === 45, '2 越界整次不收，库里不变');
  // 文档不存在：补建
  S.aiconfig = [];
  const r3 = await call({ lowProfit: 33, off: { idle: true } });
  const n = (S.aiconfig || []).find(x => x._id === 'CONFIG');
  ok(r3 && r3.ok && n && n.remind.g10_lowProfit === 33 && n.remind.off.idle === true && n.remindBy, '3 文档不存在时补建，带上本次的键与开关');
  console.log(bad ? 'd2012：' + bad + ' 红' : 'd2012：全绿'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
