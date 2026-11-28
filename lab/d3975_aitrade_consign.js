// -*- coding: utf-8 -*-
// d3975 · 寄存货进智能体（问200-10，用户 10-30 令「寄存货不涉及任何资金，寄存货进智能体」）＋集采资金不再显示（用户 10-30 新令）
// 身份：集采领导／业务经理／物采／库管、本部（物资贸易总部）领导／业务经理、杨晓锋（贸易分公司领导）、公司领导、贸易分公司业务经理、运维
// 面：提醒（remind_scan.plan 的 C01）、事实（source-facts 吨数）、计数（order_scan.consignPending）、收件人（recipients）、回包出口（consignscrub 与端到端）、关联（writes.linkBusiness）
// 断言：本单位只收本单位寄存、杨晓锋收全部但分开、集采本部身份所有回包资金字段数＝0；带反证（改坏一处必红）。
'use strict';
const path = require('path');
const F = require('./aitrade/fixtures');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, M = n => require(path.join(F.FN_DIR, n));
const JC = '集采分公司', BZ = '物资贸易总部';
const cp = Object.assign;
// 问1184-03：回包出口闸 consignscrub.js 随「按单位去钱」整套删除；这里自带资金字段计数器（键名、数格标签口径同原文件），继续核提醒、吨数事实里没有钱
const MONEY_KEY = /(fen|price|amount|cost|profit|margin|cash|quota|fund|spread|revenue|worth|cogs|commit|refund|freight|downside|referencevalue|prepaid|money|yuan|income|loss|gross|credit|limit)/i;
const MONEY_TEXT = /(价|额|毛利|利润|货值|成本|资金|现金|额度|费|金|万元|元|¥|￥|盈|亏|贷|款)/;
const countMoney = x => { let n = 0; const walk = e => { if (Array.isArray(e)) e.forEach(walk); else if (e && typeof e === 'object') { Object.keys(e).forEach(k => { if (MONEY_KEY.test(k)) n++; walk(e[k]); }); const lab = e.label !== undefined ? e.label : e.l, val = e.display !== undefined ? e.display : (e.v !== undefined ? e.v : e.n); if ((typeof lab === 'string' && MONEY_TEXT.test(lab)) || (typeof val === 'string' && /[¥￥]|元/.test(val))) n++; } }; walk(x); return n; };
const CSX = { countMoney: countMoney, MONEY_TEXT: MONEY_TEXT };

(async () => {
  F.fresh();
  const base = S.users.find(u => u._id === 'U-S1');
  const mkU = (id, role, unit, over) => cp({}, base, { _id: 'U-' + id, _openid: 'oT-' + id, uid: undefined, oldOpenid: undefined, retiredOpenids: undefined, revokedOpenids: undefined, name: '合成' + id, role: role, orgUnit: unit }, over || {});
  const U = {
    CB: mkU('CB', 'boss', JC), CS: mkU('CS', 'sales', JC), CP: mkU('CP', 'purchase', JC), CK: mkU('CK', 'keeper', JC),
    HB: mkU('HB', 'boss', BZ), HS: mkU('HS', 'sales', BZ),
    YXF: mkU('YXF', 'boss', '贸易分公司', { bookAll: true, planUnits: ['贸易分公司', BZ] }), MB: mkU('MB', 'boss', '贸易分公司'), GB: mkU('GB', 'boss', '公司领导'), TS: mkU('TS', 'sales', '贸易分公司'), TP: mkU('TP', 'purchase', '贸易分公司'), TK: mkU('TK', 'keeper', '贸易分公司'),
    AD: mkU('AD', 'admin', undefined)
  };
  Object.keys(U).forEach(k => { if (U[k].orgUnit === undefined) delete U[k].orgUnit; });
  const users = Object.keys(U).map(k => U[k]);
  const RS = M('remind_scan.js'), OS = M('order_scan.js'), RC = M('recipients.js');
  const NOW = Date.parse('2026-10-14T02:00:00Z');   // 北京 10-14 10:00，不在月初 7 天内
  const rowsOf = (w, extra) => [cp({ spec: 'Φ16×9000', weight: w, quotePrice: 3900, saleAmount: w * 3900 }, extra || {})];
  const plans = [
    { _id: 'PJ1', status: 'pending', stockOwner: JC, salesOpenid: 'oT-CS', rows: rowsOf(30) },
    { _id: 'PJ2', status: 'pending', stockOwner: JC, salesOpenid: 'oT-CS', rows: rowsOf(20.5) },
    { _id: 'PJ3', status: 'pending', stockOwner: JC, salesOpenid: 'oT-CS', voided: true, rows: rowsOf(99) },
    { _id: 'PJ4', status: 'approved', stockOwner: JC, salesOpenid: 'oT-CS', rows: rowsOf(77) },
    { _id: 'PH1', status: 'pending', stockOwner: BZ, salesOpenid: 'oT-HS', rows: rowsOf(12) },
    { _id: 'PX1', status: 'pending', stockOwner: '电商分公司', salesOpenid: 'oT-HS', rows: rowsOf(8) },   // 非寄存单位：不进
    { _id: 'PS1', status: 'pending', salesOpenid: 'oT-TS', orgUnit: '贸易分公司', createTime: new Date('2026-10-13T02:00:00Z'), rows: [{ spec: 'Φ20×12000', weight: 30, quotePrice: 3000 }] }
  ];
  const run = (pl, us) => RS.plan({ orders: [], plans: pl, prices: [], users: us || users, remindRaw: null }, NOW);
  const of = (out, k) => out.filter(x => x.userId === 'U-' + k);
  const c01 = (out, k) => of(out, k).filter(x => x.id === 'C01');

  console.log('一、提醒（C01 寄存货待审批计划）');
  const out = run(plans);
  const cb = c01(out, 'CB'), hb = c01(out, 'HB'), yx = c01(out, 'YXF'), gb = c01(out, 'GB');
  ok(cb.length === 1 && /\|2,50\.500$/.test(cb[0].content), '集采领导只收一条 C01，且只有集采：2 张、50.500 吨（待审，已批 PJ4、作废 PJ3 不算）：' + (cb[0] && cb[0].content));
  // 问1297-12：集采、本部的资金／金额规则按本账开放（G20 缺货询价等）；只许出自本账：集采领导的条目里没有本部的 12 吨、没有自营的 30 吨
  const gOf = (out, k) => of(out, k).filter(x => x.id !== 'C01');
  const tonsOf = x => String(x.content).split('|')[3];
  ok(cb.length === 1 && cb[0].content.indexOf('12.000') < 0 && gOf(out, 'CB').length === 1 && gOf(out, 'CB')[0].id === 'G20' && /^2,50\.5,/.test(tonsOf(gOf(out, 'CB')[0])) && of(out, 'CB')[0].id === 'C01', '集采领导：C01 排第一，其后只有集采本账 G20（2 张、50.5 吨），没有本部数据、没有自营提醒（共 ' + of(out, 'CB').length + ' 条）');
  ok(hb.length === 1 && /\|1,12\.000$/.test(hb[0].content) && hb[0].content.indexOf('50.500') < 0, '本部领导 C01 只收本部（本部照现状，自营提醒不另截）：1 张、12.000 吨，没有集采：' + (hb[0] && hb[0].content));
  ok(gb.length === 1 && /50\.500/.test(gb[0].content) && /12\.000/.test(gb[0].content) && gb[0].content.indexOf('62.500') < 0, '公司领导 收全部寄存单位，但两家分开列、不合并成一个数');
  ok(yx.length === 1 && /12\.000/.test(yx[0].content) && yx[0].content.indexOf('50.500') < 0, '杨晓锋（bookAll＋planUnits＝贸易、本部）只收本部寄存 C01，集采不给（问534／743 计划只批贸易和本部）');
  ok(c01(out, 'MB').length === 0, '贸易分公司领导（没带 bookAll／planUnits）一条寄存 C01 都收不到（问499-10）');
  ['CS', 'CP', 'CK', 'HS', 'TP', 'TK', 'AD'].forEach(k => ok(c01(out, k).length === 0, k + ' 收不到寄存 C01'));
  ok(of(out, 'CS').length === 0 && of(out, 'CP').length === 1 && of(out, 'CP')[0].id === 'G20' && /^2,50\.5$/.test(tonsOf(of(out, 'CP')[0])), '集采的业务经理没有提醒；物采只收集采本账 G20（50.5 吨），不收本部、不收自营');
  const ts = of(out, 'TS');
  ok(ts.length === 1 && ts[0].id === 'G18' || ts.length === 0, '贸易分公司业务经理照旧只走自营口径（没有 C01；有自营 G18 就保留）：' + ts.map(x => x.id).join());
  ok(!out.some(x => x.id === 'C01' && ['TS', 'TP', 'TK', 'AD', 'CS', 'CP', 'CK', 'HS'].some(k => x.userId === 'U-' + k)), '非本货主单位、非领导的人一个 C01 都收不到');
  const all = out.filter(x => x.id === 'C01');
  ok(all.length === 4 && all.every(x => CSX.countMoney(x) === 0 && !CSX.MONEY_TEXT.test(x.content)), 'C01 全部 4 条无任何钱字段、内容无钱字标签（含 quotePrice 的计划原样在源里，也没带出来）');
  ok(!/3900|saleAmount|quotePrice|price|amount/i.test(JSON.stringify(all)), 'C01 里没有单价 3900 与 price／amount 字样');
  // 反证
  ok(c01(run(plans.map(p => p._id === 'PJ1' ? cp({}, p, { stockOwner: '电商分公司' }) : p)), 'CB')[0].content.indexOf('50.500') < 0, '反证：把 PJ1 改成非寄存单位 → 集采吨数掉到 20.500，不再含它');
  ok(!/50\.500/.test(c01(run(plans.map(p => p._id === 'PJ1' ? cp({}, p, { stockOwner: '外部货主' }) : p)), 'GB')[0].content) && /20\.500/.test(c01(run(plans.map(p => p._id === 'PJ1' ? cp({}, p, { stockOwner: '外部货主' }) : p)), 'GB')[0].content) && /12\.000/.test(c01(run(plans.map(p => p._id === 'PJ1' ? cp({}, p, { stockOwner: '外部货主' }) : p)), 'GB')[0].content), '反证：外部货主的计划不进（寄存单位以外一律不放行）');
  ok(c01(run(plans.map(p => cp({}, p, { stockOwner: undefined }))), 'CB').length === 0, '反证：全当自营（无 stockOwner）→ 集采领导没有 C01');
  const hbOnly = run(plans, users.map(u => (u._id === 'U-HB' ? cp({}, u, { orgUnit: JC }) : u)));
  ok(c01(hbOnly, 'HB')[0].content.indexOf('12.000') < 0 && /\|2,50\.500$/.test(c01(hbOnly, 'HB')[0].content), '反证：把本部领导的单位改成集采 → 他就收到集采的、不再收本部的（按货主单位分，不按人名）');

  console.log('二、计数（order_scan.consignPending）');
  const cnt = (k, pl) => OS.consignPending(pl || plans, U[k]);
  ok(JSON.stringify(cnt('CB')) === JSON.stringify([{ unit: JC, count: 2, milli: 50500 }]), '集采领导：只看到集采 2 张 50500 毫吨');
  ok(JSON.stringify(cnt('HB')) === JSON.stringify([{ unit: BZ, count: 1, milli: 12000 }]), '本部领导：只看到本部 1 张 12000 毫吨');
  ok(JSON.stringify(cnt('YXF').map(r => r.unit)) === JSON.stringify([BZ]) && cnt('MB').length === 0 && cnt('GB').length === 2, '公司领导：两家各一行分开；杨晓锋只有本部一行；没带范围的贸易分公司领导不出');
  ['CS', 'CP', 'CK', 'HS', 'TS', 'TP', 'AD'].forEach(k => ok(cnt(k).length === 0, k + '：不出计数'));
  ok(OS.consignPending(plans, cp({}, U.CB, { status: 'disabled' })).length === 0, '反证：停用的领导不出');
  ok(!JSON.stringify(cnt('YXF')).match(/price|amount|Fen/i), '计数里没有钱字段');
  const sc = OS.scan(U.YXF, { orders: [], plans: plans, prices: [], remindRaw: null }, { now: NOW });
  ok(!sc.items.some(it => /PJ|PH|PX/.test(String(it.planId || it.key))), '自营扫描 G10～G14 仍不带寄存计划（自营路径一行不动）');

  console.log('三、事实（source-facts 吨数事实）');
  const SF = M('source-facts.js');
  const src = rows => ({ complete: true, stable: true, rows: rows });
  const res = pl => ({ orders: src([{ _id: 'IN1', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 0 }] }]), plans: src(pl), users: src([]), prices: src([]), millstock: src([]) });
  const lockedJ = { _id: 'PJ5', status: 'locked', stockOwner: JC, salesOpenid: 'oT-CS', rows: rowsOf(40) };
  const fx = SF.derive(res(plans.concat([lockedJ, { _id: 'PS2', status: 'pending', salesOpenid: 'oT-TS', rows: rowsOf(10) }])), '2026-10-14');
  const cj = (fx.consign || []).filter(r => r.ownerUnit === JC), ch = (fx.consign || []).filter(r => r.ownerUnit === BZ);
  ok(cj.length === 1 && cj[0].pendingMilli === 50500 && cj[0].approvedMilli === 77000 && cj[0].lockedMilli === 40000 && cj[0].planRefs.length === 4, '集采吨数事实：待审 50500、已批 77000、锁定 40000（毫吨），4 张计划；作废的不算');
  ok(ch.length === 1 && ch[0].pendingMilli === 12000 && !(fx.consign || []).some(r => r.ownerUnit === '电商分公司'), '本部吨数事实 12000；非寄存单位不进');
  ok(JSON.stringify(fx.consign) && CSX.countMoney(fx.consign) === 0, '吨数事实无任何钱字段');
  const st = fx.stock.find(r => r.specKey);
  ok(st.physicalMilli === 100000 && st.reservedMilli === 0 && st.availableMilli === 100000, '可售、占用不受寄存计划影响（在库 100000、占用 0；寄存锁定 40 吨没占自营库存）');
  ok(!fx.plans.some(p => /^P[JHX]/.test(p.id)) && !fx.demand.some(d => /^P[JHX]/.test(d.planRef)) && fx.plans.some(p => p.id === 'PS2'), '自营 plans／demand 里没有寄存计划，自营计划 PS2 仍在');
  const bad = SF.derive(res(plans.concat([{ _id: 'PJ9', status: 'pending', stockOwner: JC, rows: [{ spec: 'Φ16×9000', weight: 'x' }] }])), '2026-10-14');
  ok(bad.derivedComplete === true && bad.consign && bad.missing.some(m => m.code === 'CONSIGN_ROW_SKIPPED' && m.ref === 'PJ9') && bad.consign.find(r => r.ownerUnit === JC).pendingMilli === 50500, '寄存坏行：只跳过并记 CONSIGN_ROW_SKIPPED，自营事实不受拖累、其余吨数照算');
  const f0 = SF.derive(res(plans.filter(p => p.stockOwner)), '2026-10-14');
  ok(f0.plans.length === 0 && f0.demand.length === 0 && f0.derivedComplete === true, '反证：只有寄存计划时，自营 plans／demand 为空');

  console.log('四、收件人（询价、库存核实不派给集采、本部）');
  const needs = [{ taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }];
  const rr = RC.resolve(needs, {}, users, true);
  const ids = k => rr.filter(x => x.taskKind === k).map(x => x.userId).sort();
  ok(ids('quote').indexOf('U-TP') >= 0 && ids('quote').indexOf('U-CP') < 0, '询价只派自营采购：贸易分公司物采在，集采物采不在：' + ids('quote'));
  ok(ids('verify').indexOf('U-TK') >= 0 && ids('verify').indexOf('U-CK') >= 0, '库存核实派自营库管，库房共用（问452-6）：贸易分公司库管、集采库管都在（按单位去钱已删，集采库管不再被单位挡）：' + ids('verify'));
  ok(rr.filter(x => /^U-CP$/.test(x.userId)).length === 0 && rr.filter(x => /^U-HS$/.test(x.userId)).length === 0, '反证：集采物采、本部业务经理一个自营任务都没有（问452 第7条，非运维非库管的两单位人不收自营账）');

  console.log('五、回包出口：按单位去钱已删（问1184-03），集采、本部同样带钱');
  const aiSrc = require('fs').readFileSync(path.join(F.FN_DIR, 'index.js'), 'utf8');
  ok(!require('fs').existsSync(path.join(F.FN_DIR, 'consignscrub.js')), '出口闸文件 consignscrub.js 已删');
  ok(!/consignscrub|isConsignActor|CS\.egress|unitNoMoney/.test(aiSrc) && !/consignUser|unitNoMoney/.test(require('fs').readFileSync(path.join(F.FN_DIR, 'recipients.js'), 'utf8')), 'aitrade 分发口、收件人里没有去钱闸的任何引用');

  console.log('六、端到端：集采、本部身份各动作回包照现状带钱（与自营对照同）');
  const KEY = 'lab-only-sign-key-0123456789abcdef';
  const cand = () => ({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
    ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
    facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
    scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
    needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper' }] });
  const e2e = async unit => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
    const setU = x => ['U-S1', 'U-P1', 'U-K1'].forEach(id => { S.users.find(u => u._id === id).orgUnit = x; });
    setU(unit);
    S.users.push(cp({}, S.users.find(u => u._id === 'U-S1'), { _id: 'U-CBX', _openid: 'oT-CBX', role: 'boss', orgUnit: unit === JC ? unit : '电商分公司', oldOpenid: undefined, retiredOpenids: undefined, revokedOpenids: undefined }));
    await M('store.js').upsertCase(cand(), { cfg: S.ai_trade_config[0], users: S.users });
    const outp = [], call = async (uid, e) => { F.as('oT-' + uid); const r = await F.call(e); outp.push([uid, e.action, r]); return r; };
    const qt = S.ai_trade_tasks.find(t => t.taskKind === 'quote'), vt = S.ai_trade_tasks.find(t => t.taskKind === 'verify' && t.userId === 'U-S1'), kt = S.ai_trade_tasks.find(t => t.taskKind === 'verify' && t.userId !== 'U-S1');
    for (const uid of ['S1', 'P1', 'K1', 'CBX']) {
      await call(uid, { action: 'tradeConfig' });
      for (const tab of ['inbox', 'mine', 'following']) await call(uid, { action: 'tradeList', tab: tab });
      await call(uid, { action: 'tradeResults' });
      for (const t of [qt, vt, kt].filter(Boolean)) await call(uid, { action: 'tradeDetail', taskId: t._id });
    }
    return { outp: outp, qt: qt, vt: vt, kt: kt, call: call };
  };
  const ctl = await e2e('仓储物流分公司');   // 对照：自营单位，回包里应有资金字段
  const ctlN = ctl.outp.reduce((n, o) => n + CSX.countMoney(o[2]), 0);
  ok(ctlN > 0, '对照：自营单位同样的任务，回包资金字段数 ' + ctlN + '（>0，说明演练数据真带钱）');
  for (const unit of [JC, BZ]) {
    const r = await e2e(unit);
    const n = r.outp.reduce((a, o) => a + CSX.countMoney(o[2]), 0);
    ok(n > 0, unit + ' 全部身份所有回包（' + r.outp.length + ' 次）资金字段数＝' + n + '（>0，照现状带钱、不裁）');
    const listP1 = r.outp.filter(o => o[0] === 'P1' && o[1] === 'tradeList' && o[2].ok);
    ok(listP1.length > 0 && listP1.some(o => o[2].data.items.some(k => k.taskKind === 'quote')), unit + ' 物采的列表里有询价任务（不再整块不出）');
    const dq = r.qt ? r.outp.find(o => o[0] === 'P1' && o[1] === 'tradeDetail' && o[2] && o[2].ok) : null;
    ok(!!r.qt && !!dq, unit + ' 物采能打开询价任务详情');
    const sq = await r.call('P1', { action: 'tradeSaveQuote', taskId: r.qt._id, details: {} });
    ok(sq.code !== 'UNKNOWN_ACTION', unit + ' 物采保存报价不再被「未知操作」整块拒：' + sq.code);
  }

  console.log('七、关联原单（writes.linkBusiness：寄存单允许本人关联）');
  const link = async (stockOwner, unit, openid) => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
    S.users.find(u => u._id === 'U-S1').orgUnit = unit;
    await M('store.js').upsertCase(cand(), { cfg: S.ai_trade_config[0], users: S.users });
    S.plans = [{ _id: 'PLC', salesOpenid: openid || 'oT-S1', stockOwner: stockOwner, companyKey: 'co-x', rows: [] }];
    const t = S.ai_trade_tasks.find(x => x.taskKind === 'verify' && x.userId === 'U-S1'), cs = S.ai_trade_cases[0];
    F.as('oT-S1');
    const a = (await require(path.join(F.FN_DIR, 'auth.js')).resolveActor('oT-S1')).actor;
    const k = M('token.js').issue(a, { action: 'tradeLinkBusiness', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: 0 });
    return F.call({ action: 'tradeLinkBusiness', taskId: t._id, version: cs.currentVersion, reqId: 'd3975-link-001', bizKey: k.bizKey, expectedRev: t.rev, actionToken: k.actionToken, kind: 'plan', businessId: 'PLC' });
  };
  let r1 = await link(JC, JC);   ok(r1.ok && r1.data.linked, '集采业务经理关联本人的集采寄存计划：成功（' + (r1.code || 'ok') + '）');
  r1 = await link(BZ, BZ);       ok(r1.ok && r1.data.linked, '本部业务经理关联本人的本部寄存计划：成功');
  r1 = await link(BZ, JC);       ok(r1.code === 'BUSINESS_NOT_YOURS', '反证：集采业务经理关联本部货主的计划 → 被拒（' + r1.code + '）');
  r1 = await link('电商分公司', JC); ok(r1.code === 'BUSINESS_NOT_YOURS', '反证：非寄存单位的货主单据 → 被拒');
  r1 = await link(JC, JC, 'oT-S9'); ok(r1.code === 'BUSINESS_NOT_YOURS', '反证：别人的寄存计划（不是本人）→ 被拒');
  r1 = await link(JC, '仓储物流分公司'); ok(r1.code === 'BUSINESS_NOT_YOURS', '反证：不在货主单位的人关联集采计划 → 被拒');
  r1 = await link(undefined, '仓储物流分公司'); ok(r1.ok && r1.data.linked, '自营计划本人关联照旧成功');
  console.log('八、自营路径钉死（任何改动都变红）');
  const CUS = new Set(users.filter(u => /^(集采分公司|物资贸易总部)$/.test(u.orgUnit)).map(u => u._id));   // 问1297-12：两单位的人收本账提醒，自营这边的人（含 C01 以外）一字不变
  const selfSnap = pl => JSON.stringify(run(pl).filter(x => x.id !== 'C01' && !CUS.has(x.userId)).map(x => [x.userId, x.id, x.content]));
  const SNAP = selfSnap(plans);
  ok(SNAP.length > 2 && /G\d+/.test(SNAP) && selfSnap(plans.filter(p => p.stockOwner)) !== SNAP, '自营提醒快照非空（含 G 类自营条目），且依赖自营计划');
  ok(selfSnap(plans.concat([{ _id: 'PJX', status: 'pending', stockOwner: JC, rows: rowsOf(5) }])) === SNAP, '加一张寄存计划，自营提醒一字不变');
  ok(selfSnap(plans.map(p => p._id === 'PS1' ? cp({}, p, { rows: [{ spec: 'Φ20×12000', weight: 31, quotePrice: 3000 }] }) : p)) !== SNAP, '反证：自营计划改 1 吨，快照即变（自营路径改动必红）');
  const own = require('fs').readFileSync(path.join(F.FN_DIR, 'remind_scan.js'), 'utf8');
  ok(/G18|G1\d/.test(own) && own.indexOf('consignPlans') > 0 && own.indexOf("recipients.selfBookOff(u)") > 0, '源码：自营条目 G 系列仍在，寄存另走 consignPlans／C01');
  done('d3975');
})().catch(e => { console.log('  ❌ 抛错：' + (e && e.stack || e)); process.exit(1); });
