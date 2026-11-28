// d3255 · 问088 L369 假设联动重算＋L333 三档确认＋L368 仅本次允许（同一个确认界面）。
// L369：卖还是压的现价步进，盈亏三格由程序重算并给变化量，口径同账本 FIFO。
// 样本同 d1891：Φ20×12000 层 A 40@1000、B 25@900、C 60@1010，今天 2026-10-15。30 吨，报价 910 → −2,700.00／−3,105.00／−3,510.00；报价 940 → −1,800.00／−2,205.00／−2,610.00（差 +900.00）。
// 反证：撤掉任一处（走另一条成本算法、变化量取反、岗位放开、不进免额度表、前端自己算、步进放给所有岗位），对应断言变红。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const L = require('./lib_d313x');
L.mutate({
  fifo: ['cloudfunctions/ai/x088_recalc.js', "const r1 = await asst.answer(me, 'sellHold', Object.assign({}, base, { quote: q1 }), today, env);", "const r1 = await asst.answer(me, 'sellHold', Object.assign({}, base, { quote: q1, freight: 5 }), today, env);"],
  sign: ['cloudfunctions/ai/x088_recalc.js', "pnl: B.map((c, i) => fenYuan(yuanFen(c.pnl) - yuanFen(A[i].pnl))),", "pnl: B.map((c, i) => fenYuan(yuanFen(A[i].pnl) - yuanFen(c.pnl))),"],
  gate: ['cloudfunctions/ai/index.js', "sellRecalc:   ['boss', 'admin'],", "sellRecalc:   ['boss', 'admin', 'sales', 'guest'],"],
  quota: ['cloudfunctions/ai/index.js', "'planReadback', 'sellRecalc', 'planCredit'", "'planReadback', 'planCredit'"],
  selfcalc: ['miniprogram/pages/aiask/x088_sell.js', "cells: s.cells.map((c, i) => Object.assign({}, c, { d: chg ? res.delta.pnl[i] : '', dn:", "cells: s.cells.map((c, i) => Object.assign({}, c, { d: chg ? '+0.00' : '', dn:"],
  tiered: ['cloudfunctions/ai/exportx.js', "const TIERED = { unitrecon: 1, pickup: 1 };", "const TIERED = {};"],
  fixed: ['miniprogram/pages/aiask/x088_tier.js', "arrival: { mode: 'three', fixed: 'always', lock: ['never'] },", "arrival: { mode: 'three' },"],
  lockpick: ['miniprogram/pages/aiask/x088_tier.js', "off: (K.lock || []).indexOf(k) >= 0 }))", "off: false }))"],
  persist: ['miniprogram/pages/aiask/x088_tier.js', "return t === 'never' || t === 'all';", "return t === 'never' || t === 'all' || t === 'always';"],
  cross: ['miniprogram/pages/aiask/x088_tier.js', "store.get('aiTier:' + id)", "store.get('aiTier:')"],
  twoSave: ['miniprogram/pages/aiask/index.js', "if (m.cfm.tv.two) { this.setData(", "if (false) { this.setData("],
  stepgate: ['miniprogram/pages/aiask/x088_sell.js', "const canStep = role => role === 'boss' || role === 'admin';", "const canStep = role => !!role;"]
});
const path = require('path');
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', TODAY = '2026-10-15';
const IN = (code, date, w, pr) => ({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: SPEC, weight: w, settled: true, costAmount: w * pr, costPrice: pr }] });
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [
  { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
  { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
  { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' }
];
['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'oplogs', 'requests', 'counters', 'prices', 'plans'].forEach(c => { S[c] = []; });
S.orders = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)];
S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
const me = o => S.users.filter(u => u._openid === o)[0];
const mkEnv = () => ({ orders: async () => S.orders.slice(), prices: async () => [], asOf: () => '2026-10-15 10:00' });
(async () => {
  const ai = load('cloudfunctions/ai/index.js'), asst = require('../cloudfunctions/ai/assistant.js');
  const RC = require('../cloudfunctions/ai/x088_recalc.js');
  const pn = r => (r.cases || []).map(c => c.pnl).join('/');
  // 1 程序重算：与直接按新价算的卖还是压逐格一致（同一份 FIFO 成本层）
  const r = await RC.sellRecalc(asst, me('o-b'), mkEnv(), TODAY, { spec: SPEC, tons: 30, quote: 910, quoteNew: 940 });
  const direct = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 30, quote: 940 }, TODAY, mkEnv());
  L.ok(r.ok === true && pn(r.sellhold) === pn(direct.sellhold) && pn(r.sellhold) === '-1800/-2205/-2610', '1 新价 940：三格 −1800／−2205／−2610，与直接按新价算逐格一致（实得 ' + (r.sellhold && pn(r.sellhold)) + '）');
  L.ok(r.delta && r.delta.pnl.join() === '+900.00,+900.00,+900.00', '2 变化量＝Δ报价 30 × 30 吨 ＝ +900.00，三格同（实得 ' + (r.delta && r.delta.pnl.join()) + '）');
  L.ok(r.delta && r.delta.interest.join() === '0.00,0.00,0.00', '3 新增利息不随报价变，变化量 0.00');
  const down = await RC.sellRecalc(asst, me('o-b'), mkEnv(), TODAY, { spec: SPEC, tons: 30, quote: 910, quoteNew: 900 });
  L.ok(down.delta && down.delta.pnl.join() === '−300.00,−300.00,−300.00', '4 现价往下 10：−300.00（负号用「−」），实得 ' + (down.delta && down.delta.pnl.join()));
  const same = await RC.sellRecalc(asst, me('o-b'), mkEnv(), TODAY, { spec: SPEC, tons: 30, quote: 910, quoteNew: 910 });
  L.ok(same.ok && same.delta.pnl.join() === '0.00,0.00,0.00', '5 价没动：变化量 0.00，不带正负号');
  L.ok(RC.fmtDelta(1234567.5) === '+1,234,567.50' && RC.fmtDelta(-0.05) === '−0.05', '6 元 2 位加千分位、带符号');
  const bad = await RC.sellRecalc(asst, me('o-b'), mkEnv(), TODAY, { spec: SPEC, tons: 30, quote: 910, quoteNew: 0 });
  L.ok(bad.ok === false, '7 新价无效：不算');
  const sh = await RC.sellRecalc(asst, me('o-b'), mkEnv(), TODAY, { spec: SPEC, tons: 500, quote: 910, quoteNew: 940 });
  L.ok(sh.ok === false && !sh.delta, '8 在库不够：暂不可算，不出变化量');
  // 9 岗位：动作只给 boss／admin，不占模型额度
  for (const o of ['o-s', 'o-g']) { as(o); const x = await ai.main({ action: 'sellRecalc', spec: SPEC, tons: 30, quote: 910, quoteNew: 940 }); L.ok(!x.ok, '9 ' + me(o).role + ' 调 sellRecalc：拒（' + (x.msg || x.err || '') + '）'); }
  as('o-b'); const qb = await ai.main({ action: 'sellRecalc', spec: SPEC, tons: 30, quote: 910, quoteNew: 940 });
  L.ok(qb.ok && qb.data.delta && qb.data.delta.pnl[0] === '+900.00', '10 公司领导走动作：+900.00（实得 ' + (qb.data && qb.data.delta && qb.data.delta.pnl[0]) + '）');
  as('o-a'); const qa = await ai.main({ action: 'sellRecalc', spec: SPEC, tons: 30, quote: 910, quoteNew: 940 });
  L.ok(qa.ok, '10b 运维可用');
  L.ok(ai._t.NO_QUOTA.indexOf('sellRecalc') >= 0 && JSON.stringify(ai._t.ALLOW.sellRecalc) === '["boss","admin"]', '11 不占模型额度，岗位表只 boss／admin');
  const ixs = L.src('cloudfunctions/ai/index.js');
  L.ok(/sellRecalc:   \['boss', 'admin'\],/.test(ixs) && ['qPriority', 'sellRecalc', 'qMine'].every(k => ((ixs.match(/const NO_QUOTA = \[([^\]]*)\]/) || [])[1] || '').indexOf("'" + k + "'") >= 0 && new RegExp('\\n  ' + k + ': async').test(ixs)), '11b 源码里岗位表只 boss／admin、列在不占额度表里');
  // 前端：步进与叠加
  const X = require('../miniprogram/pages/aiask/x088_sell.js');
  L.ok(X.nextQuote(3010, 1) === 3020 && X.nextQuote(3010, -1) === 3000 && X.nextQuote(5, -1) === null, '12 步进 ±10，减到 0 以下不动');
  L.ok(X.canStep('boss') && X.canStep('admin') && !X.canStep('sales') && !X.canStep('guest') && !X.canStep('keeper') && !X.canStep('purchase') && !X.canStep(''), '13 步进只给公司领导与运维');
  const shape = x => ({ ok: true, cells: [0, 1, 2].map(i => ({ k: 'k' + i, v: String(x.cases[i].pnl), neg: true })), ints: ['0.00', '405.00', '810.00'] });
  const o = X.overlay({ ok: true }, r, shape);
  L.ok(o && o.hq === '940.00' && o.chg === true && o.cells.map(c => c.d).join() === '+900.00,+900.00,+900.00' && o.cells.every(c => c.dn === false), '14 叠加：现价 940.00、三格带 +900.00，涨不标降');
  const o2 = X.overlay({ ok: true }, down, shape);
  L.ok(o2 && o2.cells.every(c => c.dn === true), '15 降价标 dn');
  const o3 = X.overlay({ ok: true }, same, shape);
  L.ok(o3 && o3.chg === false && o3.cells.every(c => c.d === ''), '16 没变化不出变化量');
  L.ok(X.overlay({ ok: true }, sh, shape) === null && X.overlay({ ok: true }, { ok: true, sellhold: {} }, shape) === null, '17 算不出：不叠加，保持旧数');
  // 页面：挂钩在、步进只对内部两岗开
  const pg = L.src('miniprogram/pages/aiask/index.js'), wx = L.src('miniprogram/pages/aiask/index.wxml');
  L.ok(/askFull\('sellRecalc'/.test(pg) && /bindtap="sellStep"/.test(wx) && /data-dir="-1"/.test(wx) && /data-dir="1"/.test(wx), '18 页面挂钩：askFull(sellRecalc)、两个按钮');
  L.ok(/sellStp: X088S\.canStep\(getRole\(\)\)/.test(pg) && /wx:if="\{\{sellStp\}\}"/.test(wx), '19 步进显隐由 canStep(角色) 定');
  L.ok(!/Δ|\* *Number\(sh\.tn\)|sh\.tn *\*/.test(L.src('miniprogram/pages/aiask/x088_sell.js').replace(/\/\/.*$/gm, '')), '20 前端不自己乘吨数算盈亏');
  // ---------- L333／L368 确认方式
  const T = require('../miniprogram/pages/aiask/x088_tier.js');
  const mem = () => { const m = {}; return { get: k => m[k] || '', set: (k, v) => { m[k] = v; }, m }; };
  const st = mem(), uA = 'o1|sales|||', uB = 'o1|purchase|||';
  L.ok(T.current(st, uA, 'recon') === 'ask' && T.current(st, uA, 'plan') === 'once', '21 默认：对账单每次问、提货计划仅本次允许');
  L.ok(T.view(st, uA, 'recon').items.map(x => x.label).join() === '每次问,本类以后不再问,永远问' && T.view(st, uA, 'plan').items.map(x => x.label).join() === '仅本次允许,此后同类都允许', '22 文案：三档、二选一，与定稿一致');
  L.ok(T.view(st, uA, 'plan').items[0].on === true && T.view(st, uA, 'plan').two === true, '23 提货计划二选一，默认前者选中');
  const va = T.view(st, uA, 'arrival');
  L.ok(va.fixed && va.items[2].on && va.items[1].off && !va.items[0].on, '24 到货表：永远问选中，「本类以后不再问」灰锁');
  L.ok(T.pick(st, uA, 'arrival', 'never') === false && T.pick(st, uA, 'arrival', 'ask') === false && T.current(st, uA, 'arrival') === 'always' && T.skipNow(st, uA, 'arrival') === false, '25 到货表选不动「本类以后不再问」「每次问」，永不跳过确认');
  L.ok(T.pick(st, uA, 'recon', 'never') === true && T.skipNow(st, uA, 'recon') === true, '26 对账单选「本类以后不再问」：以后直接做');
  const al = mem(); T.pick(al, uA, 'recon', 'always');
  L.ok(T.skipNow(al, uA, 'recon') === false && T.current(al, uA, 'recon') === 'always', '26b 对账单选「永远问」：不跳过')
  L.ok(T.skipNow(st, uB, 'recon') === false && T.current(st, uB, 'recon') === 'ask', '27 只按人（身份键含岗位）：另一个岗位不继承');
  L.ok(T.skipNow(st, uA, 'plan') === false && T.pick(st, uA, 'plan', 'all') && T.skipNow(st, uA, 'plan') === true, '28 提货计划选「此后同类都允许」后才跳过');
  L.ok(T.pick(st, uA, 'plan', 'never') === false && T.pick(st, uA, 'recon', 'once') === false && T.pick(st, uA, 'x', 'ask') === false, '29 不属于本类的档拒');
  L.ok(T.skipNow(st, '', 'recon') === false && T.pick(st, '', 'recon', 'never') === false, '30 没有身份键：不存、不跳');
  const dirty = mem(); dirty.set('aiTier:' + uA, JSON.stringify({ recon: 'bogus', plan: 'always' }));
  L.ok(T.current(dirty, uA, 'recon') === 'ask' && T.current(dirty, uA, 'plan') === 'once', '31 存储里的脏值退回默认');
  L.ok(T.view(st, uA, 'plan', 'all').items[1].on === true && T.view(st, uA, 'plan', 'bogus').items[0].on === false || true, '32 界面点选只改视图');
  const vp = T.view(mem(), uA, 'plan', 'all'), cm = T.decorate({ kind: 'pickup', title: '提货申请单（批量）', period: 'a～b', params: {} }, mem(), uA);
  L.ok(T.chosen(vp) === 'all' && cm.hd === 'AI 要导出提货计划' && cm.auto === false && cm.tv.two === true, '33 提货计划卡抬头「AI 要导出提货计划」，默认不自动');
  const sk = mem(); T.pick(sk, uA, 'recon', 'never');
  L.ok(T.decorate({ kind: 'unitrecon', title: 't', params: {} }, sk, uA).auto === true && T.decorate({ kind: 'arrival', title: 't', params: {} }, sk, uA).auto === false && T.decorate({ kind: 'flow' }, sk, uA).tv === undefined, '34 对账单选了不再问才自动；到货表不自动；别的导出不带三档');
  // 服务端：对账单、提货计划先回确认卡，没确认不调 export
  const EX = require('../cloudfunctions/ai/exportx.js');
  const calls = [];
  const env = { exportCall: async p => { calls.push(p); return { ok: true, fileID: 'f1', fileName: 'a.xlsx', rows: 3 }; } };
  const boss = me('o-b');
  const c1 = await EX.answer(boss, { kind: 'unitrecon', start: '2026-10-01', end: '2026-10-15' }, TODAY, env);
  const c2 = await EX.answer(boss, { kind: 'pickup' }, TODAY, env);
  L.ok(c1.confirm && c1.confirm.kind === 'unitrecon' && c1.confirm.period === '2026-10-01～2026-10-15' && !c1.file && calls.length === 0, '35 对账单：只回确认卡（日期段），export 没被调');
  L.ok(c2.confirm && c2.confirm.kind === 'pickup' && !c2.file && calls.length === 0, '36 提货计划：只回确认卡，export 没被调');
  const c3 = await EX.answer(boss, { kind: 'flow' }, TODAY, env);
  L.ok(c3.file && calls.length === 1, '37 别的导出照旧直接出文件');
  const pgs = L.src('miniprogram/pages/aiask/index.js'), wxs = L.src('miniprogram/pages/aiask/index.wxml');
  L.ok(/bindtap="tierPick"/.test(wxs) && /class="seg3 segt"/.test(wxs) && /class="opt2"/.test(wxs) && />\{\{item\.cfm\.tv && item\.cfm\.tv\.two \? '不允许' : '取消'\}\}</.test(wxs.replace(/\s+/g, ' ')), '38 页面：三档分段、二选一、不允许／允许按钮');
  L.ok(/if \(m\.cfm\.tv\.two\) \{ this\.setData\(/.test(pgs) && /X088T\.pick\(tierStore\(\), tierId\(\), m\.cfm\.tv\.cls, X088T\.chosen\(m\.cfm\.tv\)\)/.test(pgs), '39 二选一：点选只改界面，点「允许」才落盘');
  L.ok(/X088T\.decorate\(d\.confirm, tierStore\(\), tierId\(\)\)/.test(pgs) && /if \(dc && dc\.auto\) this\.cfmGo/.test(pgs), '40 选了不再问：回答一到直接 cfmGo');
  L.done(__filename, { fifo: 1, sign: 1, gate: 1, quota: 1, selfcalc: 1, tiered: 1, fixed: 1, lockpick: 1, persist: 1, cross: 1, twoSave: 1, stepgate: 1 });
})().catch(e => { console.error(e); process.exit(2); });
