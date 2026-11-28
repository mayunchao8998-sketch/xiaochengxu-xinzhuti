// d1802 · aitrade 运行侧：⑦source-facts 未来单／坏行只跳单行 ⑧tick 失败规则记码记名、只保失败规则的旧机会 ⑨notify 默认免打扰 22～7＋每人每天 3 条顺延不丢
// REVERT=1 载入 07c8783c 旧版，必须有红。
'use strict';
const path = require('path');
const F = require('./aitrade/fixtures');
const { req, mk } = require('./d1800_base');
const { ok, done } = mk();
const R = n => req('cloudfunctions/aitrade/' + n);
const M = n => require(path.join(F.FN_DIR, n));
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000;
const swapFacts = () => { if (!process.env.REVERT) return; const p = require.resolve(path.join(F.FN_DIR, 'source-facts.js')); require(p); require.cache[p].exports = R('source-facts.js'); };   // F.fresh 会清模块缓存；source.js 运行时才 require source-facts：每次 seed 后换掉缓存里的导出
(async () => {
  // ⑦
  const query = { scopeKey: 'role:boss', requiredSources: ['orders', 'plans'], optionalSources: ['users', 'prices'] };
  const seed = extra => { F.fresh(); S.orders = [{ _id: 'i1', code: 'IN-A', date: '2026-09-01', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 200 }] }].concat(extra || []); S.plans = []; S.prices = []; swapFacts(); };
  seed([{ _id: 'fut', date: '2026-10-04', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 1 }] }]);
  let f = await M('source.js').readFacts(query, {});
  const miss = code => (f.missing || []).filter(m => m.code === code).map(m => m.ref);
  ok(f.stock && f.stock[0] && f.stock[0].physicalMilli === 100000 && miss('ORDER_FUTURE_DATED_SKIPPED').join() === 'fut', '7 未来单不算在库、_id 记入 missing（physical=' + (f.stock && f.stock[0] && f.stock[0].physicalMilli) + '）');
  seed([{ _id: 'badd', date: 'x', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 5, pieces: 1 }] }, { _id: 'badi', date: '2026-09-02', mode: 'in', items: 'oops' }]);
  f = await M('source.js').readFacts(query, {});
  ok(f.stock && f.stock[0] && f.stock[0].physicalMilli === 100000 && miss('ORDER_ROW_SKIPPED').sort().join() === 'badd,badi', '7 日期坏／items 非数组只跳单行并记 _id，其余照算');
  // ⑧
  const cand = (i, type) => ({ type: type, priorityClass: 'important', scopeKey: 'role:boss', specKey: 'SPEC-' + i, primaryBusinessRef: 'MS-' + i, ownerScope: 'company', material: { i }, facts: { i }, scenarios: [], sourceManifest: [], policyVersion: 'fixture-1', configRev: 1, needs: [{ taskKind: 'decide', role: 'boss' }] });
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({});
  const ra = { key: 'rule-a', types: ['OLD_STOCK_SALE'], produce: async () => { if (ra.boom) { const e = new Error('源挂了'); e.code = 'SRC_BOOM'; e.name = 'SrcError'; throw e; } return { candidates: [cand(1, 'OLD_STOCK_SALE')] }; } };
  const rb = { key: 'rule-b', types: ['PLAN_CHANGE'], produce: async () => ({ candidates: rb.empty ? [] : [cand(2, 'PLAN_CHANGE')] }) };
  const tick = R('tick.js');
  await tick.run({ owner: 'w1', rules: [ra, rb], kinds: ['scan'] });
  F.setClock(F.CLOCK + 6 * MIN);
  ra.boom = true; rb.empty = true;
  await tick.run({ owner: 'w1', rules: [ra, rb], kinds: ['scan'] });
  const run = (S.ai_trade_runs || []).find(d => d._id === 'RUN_scan');
  const st = t => (S.ai_trade_cases || []).filter(c => c.type === t).map(c => c.state).join();
  ok(run.errorCodes.join() === 'rule-a:SRC_BOOM', '8 运行记录带规则名＋原因码 rule-a:SRC_BOOM（实得 ' + run.errorCodes.join() + '）');
  ok(Array.isArray(run.errorDetail) && run.errorDetail[0] && run.errorDetail[0].rule === 'rule-a' && run.errorDetail[0].code === 'SRC_BOOM', '8 errorDetail 有规则名与码');
  ok(st('OLD_STOCK_SALE') === 'open', '8 失败规则管的旧机会保持 open（' + st('OLD_STOCK_SALE') + '）');
  ok(st('PLAN_CHANGE') !== 'open' && st('PLAN_CHANGE') !== '', '8 成功规则不再出现的旧机会照常撤（' + st('PLAN_CHANGE') + '）');
  // ⑨
  const N = R('notify.js');
  const BJ = (h, m) => Date.parse('2026-10-03T00:00:00Z') + (h * 60 + (m || 0)) * MIN - 8 * 3600000 + 8 * 3600000;   // 北京日 2026-10-03 的 h:m 对应的 UTC 毫秒
  const bj = (h, m) => Date.parse('2026-10-02T16:00:00Z') + (h * 60 + (m || 0)) * MIN;
  const q = N.quietOf({ quietHoursBJ: null });
  ok(N.inQuiet(q, bj(23)) && N.inQuiet(q, bj(6, 59)) && !N.inQuiet(q, bj(7)) && !N.inQuiet(q, bj(12)) && N.inQuiet(q, bj(22)), '9 没配置时默认 22:00～07:00 免打扰');
  const q2 = N.quietOf({ quietHoursBJ: '坏' });
  ok(N.inQuiet(q2, bj(23)), '9 配置写坏也落回默认');
  // 每人每天 3 条
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0'], environment: 'test' };
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
  const cfg = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
  const pid = M('notify.js').prefId('U-B0');
  S.ai_trade_config = S.ai_trade_config.filter(d => d._id !== pid).concat([{ _id: pid, userId: 'U-B0', rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }]);
  for (let i = 1; i <= 5; i++) await M('store.js').upsertCase(Object.assign(cand(i, 'OLD_STOCK_SALE'), { specKey: 'CAP-' + i, primaryBusinessRef: 'CAP-' + i }), { cfg: cfg(), users: S.users });
  await N.enqueue(S.ai_trade_tasks.map(t => t._id), cfg(), { appid: 'wxLAB0000000000' });
  const sent = [];
  const send = async m => { sent.push(m); return { errCode: 0 }; };
  const deps = { cfg: cfg(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send };
  F.setClock(F.CLOCK + 30 * MIN);   // 北京 09:30
  const out = [];
  for (const j of await N.claim('w1', 10)) out.push(await N.processOne(j, 'w1', deps));
  const ob = (S.ai_trade_outbox || []).filter(o => o.kind === 'notify' && o.userId === 'U-B0');
  ok(sent.length === 3, '9 同一人一天最多发 3 条（实发 ' + sent.length + '，任务 ' + ob.length + '）');
  const held = ob.filter(o => o.state === 'pending');
  ok(ob.length === 5 && held.length === 2 && held.every(o => o.reason === 'DAILY_CAP' || o.nextAt), '9 超出的 2 条顺延 pending、任务不丢（pending ' + held.length + '/' + ob.length + '）');
  done('d1802');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
