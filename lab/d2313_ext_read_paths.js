// 10-30 用户令：集采、本部重开——对接单位 H 改用海南山晋（物资贸易总部成了只认本单位货源的单位）
// d2313 · 2026-10-17 外部单位寄存 · 旁路读路径（审核 A）
// 方法：①点名单据：对接单位领导看得见、别的单位领导看不见、缺 stockHost 的单据（无归属）谁都不放给分公司；
//       ②存在性不变量：把外部单据从库里整批拿掉前后，别的单位领导（及无归属单据对对接单位领导）的各读接口返回一字不差——
//         任何一个接口多回了外部单据（或其汇总）这里都会红；同时对接单位领导自己能看到外部单据（防"全拒"冒充通过）。
//       ③导出 inUnitOf、AI data.js inUnit/planUnit 同口径；AI 自营口径（orders()）剔除外部货。
// 反证：撤掉 docUnit 的外部分支、export 外部分支、ai 外部分支，对应断言必须变红
const path = require('path'), fs = require('fs'), vm = require('vm');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
// 问1201：T 原为天津分公司，早已不是合法单位（问1085 只留三家），换成合法的集采分公司；其本账单货主＝本单位
const SPEC = 'Φ20×12000', H = '山晋国际贸易（海南）有限公司', T = '集采分公司', X1 = '外部甲货栈';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const ord = (id, mode, owner, host, extra) => Object.assign({ _id: id, code: id, mode: mode, date: TODAY, voided: false, items: [{ spec: SPEC, weight: 3, pieces: 0 }], totalWeight: 3, createTime: 1760000000000 + id.length, salesOpenid: 'o-sh', salesManager: '人sh' },
  owner ? { stockOwner: owner, orgUnit: host } : { orgUnit: host }, extra || {});
const EXT_ORD = ['CKEXTA1', 'RKEXTA1', 'CKEXTNH1'], NH_ORD = ['CKEXTNH1'], EXT_PLAN = ['JHEXTA1', 'JHEXTNH1'], NH_PLAN = ['JHEXTNH1'];
// 单据日期取真实北京日期（与云函数 beijingToday 同口径）：台账、本月统计只看本月、未来单不算，写死 2026-10-10 到 11 月就测不到这两条路径
const TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), TM = TODAY.slice(0, 7);
let seq = 0;
function seed(drop) {
  drop = drop || [];
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('bh', 'boss', { orgUnit: H }), U('bt', 'boss', { orgUnit: T }), U('sh', 'sales', { orgUnit: H }), U('st', 'sales', { orgUnit: T }),
    U('k', 'keeper', { orgUnit: H }), U('p', 'purchase', { orgUnit: H })];
  S.ext_consignors = [{ _id: 'ext1', name: X1, hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] }];
  const all = [
    ord('CKEXTA1', 'out', X1, H, { stockHost: H, settleStatus: 'settled' }), ord('RKEXTA1', 'in', X1, H, { stockHost: H }), ord('CKEXTNH1', 'out', X1, H),
    ord('CKSELFT1', 'out', T, T, { salesOpenid: 'o-st', salesManager: '人st' }), ord('RKSELF1', 'in', '', H)
  ].filter(o => drop.indexOf(o._id) < 0);
  S.orders = all;
  const pl = (id, extra) => Object.assign({ _id: id, schemeCode: id, status: 'pending', customerName: '客户' + id, projectName: '项目', salesOpenid: 'o-sh', salesManager: '人sh', orgUnit: H, createTime: 1760000000000, rows: [{ cat: '螺纹钢', spec: SPEC, weight: 2, quotePrice: 0 }], logs: [] }, extra || {});
  S.plans = [pl('JHEXTA1', { stockOwner: X1, stockHost: H }), pl('JHEXTNH1', { stockOwner: X1 }), pl('JHSELFT1', { orgUnit: T, salesOpenid: 'o-st', salesManager: '人st' })].filter(p => drop.indexOf(p._id) < 0);
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.notices = []; S.reqResults = []; S.reqVerify = []; S.switches = [];
}
const call = async (api, who, ev) => { as(who); const r = await api.main(Object.assign({ reqId: 'rq-d2313-' + String(++seq).padStart(8, '0') }, ev)); return r; };
const norm = r => JSON.stringify(r, (k, v) => (/^(asOf|now|ts|at|time|t|createdAt|updatedAt|serverTime|today|stamp|reqId|sealedAt)$/.test(k) ? undefined : (k === '_id' && /^t_[0-9a-f]+$/.test(v) ? 't_' : v)));
const has = (r, codes) => { const s = JSON.stringify(r); return codes.filter(c => s.indexOf(c) >= 0); };
const READS = [
  { action: 'qOrders' }, { action: 'qOrders', stockOwner: X1 }, { action: 'qFlow', start: TM + '-01', end: TM + '-31' }, { action: 'qFlow', ids: ['CKEXTA1', 'RKEXTA1', 'CKEXTNH1'] },
  { action: 'qSettled' }, { action: 'qTodo' }, { action: 'qPlans', status: 'pending' }, { action: 'qPlans' }, { action: 'qSearch', kind: 'no', q: 'EXT' }, { action: 'qSearch', kind: 'no', q: 'CKEXT' }, { action: 'qSearch', kind: 'no', q: 'JHEXT' },
  { action: 'qNotices' }, { action: 'qNoticeCount' }, { action: 'listRequests' }, { action: 'qMonthStats' }, { action: 'qStock' }, { action: 'qLedger' }, { action: 'qLedger', start: TM + '-01', end: TODAY }, { action: 'qBoot' }, { action: 'qPageBoot' },
  { action: 'qMyRecentOps' }, { action: 'qUnitWeek' }, { action: 'qBatchPnl' }
];
async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  // ① 点名单据
  seed();
  const docOf = async (who, id) => call(api, who, { action: 'qOrderDoc', id: id });
  let r = await docOf('o-bh', 'CKEXTA1'); ok(r.ok, '1 对接单位领导看外部出库单详情（' + (r.msg || 'ok') + '）');
  r = await docOf('o-bt', 'CKEXTA1'); ok(!r.ok && r.msg === '无权限或不存在', '2 别的单位领导看外部出库单详情：拒');
  r = await docOf('o-bh', 'RKEXTA1'); ok(r.ok, '3 对接单位领导看外部入库单详情');
  r = await docOf('o-bt', 'RKEXTA1'); ok(!r.ok, '4 别的单位领导看外部入库单详情：拒');
  r = await docOf('o-bh', 'CKEXTNH1'); ok(!r.ok && r.msg === '无权限或不存在', '5 缺 stockHost 的无归属单据：对接单位领导也不放（权威字段只认 stockHost，不退回 orgUnit）');
  r = await docOf('o-bt', 'CKEXTNH1'); ok(!r.ok, '6 无归属单据：别的单位领导也拒');
  // 2026-11-22 问1293-02（基线红）：问1300-11 起读口不带 book 服务端一律只给自营，货主是外部寄存方（问1184-04 外部寄存已撤、已无这本账）的无归属单据不在自营，公司领导不带账按号直开也同一句拒；原「原样全看」前提作废，改成拒，并加自营无货主单可看的正向对照
  r = await docOf('o-b', 'CKEXTNH1'); ok(!r.ok && r.msg === '无权限或不存在', '7 公司领导不带账看外部货主无归属单据：同一句拒（问1300-11 不带账只给自营、问1184-04 外部寄存已撤）');
  r = await docOf('o-b', 'RKSELF1'); ok(r.ok, '7b 公司领导看自营无货主单据：照常可看（正向对照，防「全拒」冒充通过）');
  r = await docOf('o-st', 'CKEXTA1'); ok(!r.ok, '8 别的单位业务经理看外部出库单：拒（不是他名下的）');
  const pd = async (who, id) => call(api, who, { action: 'qPlanDoc', id: id });
  r = await pd('o-bh', 'JHEXTA1'); ok(r.ok, '9 对接单位领导看外部计划详情');
  r = await pd('o-bt', 'JHEXTA1'); ok(!r.ok && r.msg === '无权限或不存在', '10 别的单位领导看外部计划详情：拒');
  r = await pd('o-bh', 'JHEXTNH1'); ok(!r.ok, '11 缺 stockHost 的计划：对接单位领导也不放');
  r = await pd('o-bt', 'JHEXTNH1'); ok(!r.ok, '12 缺 stockHost 的计划：别的单位领导拒');
  r = await call(api, 'o-bh', { action: 'qPlans', status: 'pending' });
  ok(r.ok && has(r, ['JHEXTA1']).length === 1 && has(r, ['JHEXTNH1']).length === 0, '13 qPlans 对接单位领导：有外部计划、没有无归属计划（' + JSON.stringify(has(r, ['JHEXTA1', 'JHEXTNH1'])) + '）');
  r = await call(api, 'o-bh', { action: 'qFlow', start: TM + '-01', end: TM + '-31' });
  ok(r.ok && has(r, ['CKEXTA1']).length === 1 && has(r, ['CKEXTNH1']).length === 0, '14 qFlow 对接单位领导：有外部单、没有无归属单');
  r = await call(api, 'o-bt', { action: 'qFlow', start: TM + '-01', end: TM + '-31' });
  ok(r.ok && has(r, ['CKEXTA1', 'RKEXTA1', 'CKEXTNH1']).length === 0 && has(r, ['CKSELFT1']).length === 1, '15 qFlow 别的单位领导：只有自己单位的单（' + JSON.stringify(has(r, ['CKEXTA1', 'RKEXTA1', 'CKEXTNH1', 'CKSELFT1'])) + '）');
  r = await call(api, 'o-b', { action: 'qFlow', start: TM + '-01', end: TM + '-31' });
  ok(r.ok && has(r, ['CKEXTA1']).length === 0, '16 qFlow 公司领导不带账：按自营，外部寄存单不混进来（问1300-11，外部寄存方已撤问1184-04）');
  r = await call(api, 'o-bh', { action: 'qSettled' });
  ok(r.ok && has(r, ['CKEXTA1']).length === 1 && has(r, ['CKEXTNH1']).length === 0, '17 qSettled 对接单位领导：有已结外部出库单（' + JSON.stringify(has(r, EXT_ORD)) + '）');
  r = await call(api, 'o-bt', { action: 'qSettled' });
  ok(r.ok && has(r, EXT_ORD).length === 0, '18 qSettled 别的单位领导：没有');
  r = await call(api, 'o-bh', { action: 'qSearch', kind: 'no', q: 'JHEXT' });
  ok(r.ok && has(r, ['JHEXTA1']).length === 1 && has(r, ['JHEXTNH1']).length === 0, '19 qSearch 对接单位领导搜计划号：有外部、无无归属（' + JSON.stringify(has(r, EXT_PLAN)) + '）');
  r = await call(api, 'o-bt', { action: 'qSearch', kind: 'no', q: 'JHEXT' });
  ok(r.ok && has(r, EXT_PLAN).length === 0, '20 qSearch 别的单位领导搜计划号：没有');
  // ② 存在性不变量
  const diff = [];
  async function inv(who, drop, label) {
    for (const ev of READS) {
      seed(); const a = norm(await call(api, who, ev));
      seed(drop); const b = norm(await call(api, who, ev));
      if (a !== b) { diff.push(label + ' ' + who + ' ' + JSON.stringify(ev)); if (process.env.DBG) console.log('DBG', label, who, JSON.stringify(ev), '\n A=', a.slice(0,500), '\n B=', b.slice(0,500)); }
    }
  }
  await inv('o-bt', EXT_ORD.concat(EXT_PLAN), '外部单据对别的单位领导');
  await inv('o-bh', NH_ORD.concat(NH_PLAN), '无归属单据对对接单位领导');
  await inv('o-st', EXT_ORD.concat(EXT_PLAN), '外部单据对别的单位业务经理');
  ok(diff.length === 0, '21 存在性不变量：拿掉外部单据前后，各读接口对非对接单位的人一字不差' + (diff.length ? '；有差：' + diff.join(' | ') : ''));
  // 对接单位自己确实看得到（防全拒冒充通过）
  let seenH = 0;
  for (const ev of READS) { seed(); const a = norm(await call(api, 'o-bh', ev)); seed(EXT_ORD.concat(EXT_PLAN)); const b = norm(await call(api, 'o-bh', ev)); if (a !== b) seenH++; }
  ok(seenH >= 3, '22 对接单位领导的读接口里至少 3 个因外部单据而不同（它看得到；实际 ' + seenH + ' 个）');
  // 自营汇总不被外部货污染：同一位置的库存、账页（对公司领导也一样）
  // 台账闸（nonExtQ）对库管、运维才是唯一一道：他们的 ledOwnerQ 不收窄货主，外部货只靠它挡在自营账页之外
  for (const who of ['o-k', 'o-a']) {
    seed(); const a = norm(await call(api, who, { action: 'qLedger', start: TM + '-01', end: TODAY })); seed(EXT_ORD.concat(EXT_PLAN)); const b = norm(await call(api, who, { action: 'qLedger', start: TM + '-01', end: TODAY }));
    ok(a === b, '23b qLedger ' + who + '：库管／运维的自营台账不混进外部货');
  }
  for (const ev of [{ action: 'qStock' }, { action: 'qLedger', start: TM + '-01', end: TODAY }, { action: 'qMonthStats' }]) {
    const strip = r => { if (r && r.data && r.data.recent) delete r.data.recent; return r; };   // 公司领导的「最近 5 车」是逐张明细、本来就全看，汇总字段才比
    seed(); const a = norm(strip(await call(api, 'o-b', ev))); seed(EXT_ORD.concat(EXT_PLAN)); const b = norm(strip(await call(api, 'o-b', ev)));
    ok(a === b, '23 ' + ev.action + ' 公司领导：外部货不混进自营汇总');
  }
  return res;
}
// ③ 导出与 AI 的同口径函数
function exportInUnitOf(src) {
  // 2026-11-03 问499 全量新红：导出 inUnitOf 改成多行函数体，原来只截首行致 SyntaxError；改为截到函数体结尾，被测函数与断言不变
  const m0 = /function inUnitOf\(scope, o\) \{\n[\s\S]*?\n\}\n/.exec(src), m1 = /function inUnitExt\(scope, o\) \{[\s\S]*?\n\}\n/.exec(src);
  if (!m0 || !m1) throw new Error('export inUnitOf／inUnitExt 找不到');
  const ctx = { TOP_UNIT: '公司领导', require: p => require(path.join(__dirname, '../cloudfunctions/export', p)) };
  vm.createContext(ctx); vm.runInContext(m0[0] + m1[0] + ';this.f = inUnitExt', ctx);
  return ctx.f;
}
async function runFns(fe, ai) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const ex = { stockOwner: X1, stockHost: H, orgUnit: H, mode: 'out' }, exNH = { stockOwner: X1, orgUnit: H, mode: 'out' }, exIn = { stockOwner: X1, stockHost: H, orgUnit: H, mode: 'in' };
  ok(fe(H, ex) === true && fe(T, ex) === false && fe(H, exNH) === false && fe(T, exNH) === false && fe(H, exIn) === true && fe(T, exIn) === false && fe('', ex) === true, '24 导出 inUnitOf：对接单位放行、别的单位拒、无 stockHost 都拒、入库单同样按对接单位');
  ok(fe(T, { stockOwner: H, orgUnit: H, mode: 'out' }) === false && fe(H, { orgUnit: H, mode: 'out' }) === true && fe(H, { mode: 'in', orgUnit: H }) === false, '25 导出 inUnitOf：内部口径一字不变（自营按 orgUnit、自营入库归公司领导）');
  const mH = { role: 'boss', orgUnit: H }, mT = { role: 'boss', orgUnit: T };
  ok(ai.inUnit(mH, ex) === true && ai.inUnit(mT, ex) === false && ai.inUnit(mH, exNH) === false && ai.inUnit(mT, exNH) === false, '26 AI inUnit：外部单据只给对接单位领导，无归属都不给');
  ok(ai.planUnit({ stockOwner: X1, stockHost: H, orgUnit: T }) === H && ai.planUnit({ stockOwner: X1, orgUnit: H }) !== H && ai.planUnit({ stockOwner: T, orgUnit: H }) === T && ai.planUnit({ orgUnit: H }) === H, '27 AI planUnit：外部按 stockHost、缺则无归属；内部寄存按货主单位、自营按 orgUnit，不变');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.orders = [ord('CKEXTA1', 'out', X1, H, { stockHost: H }), ord('CKSELF', 'out', '', H)];
  const own = await ai.orders(); const allo = await ai.ordersAll();
  ok(own.length === 1 && own[0]._id === 'CKSELF' && allo.length === 2, '28 AI 自营口径 orders()：外部货（stockOwner 非空）剔除，查车牌用的 ordersAll 仍有（非空即剔照旧）');
  return res;
}
const MUTS = {
  doc_unit_ext: ["return String(d.stockHost || '') || '\\u0000无归属';", ''],
  scope_shell: ["return rows.filter(function (o) { return inUnit(me, o) || !extOwnerDoc(o); })\n    .map(", "return rows\n    .map("],
  ledger_cur: ['date: _.gte(start).and(_.lte(ledEnd)) })\n      .match(nonExtQ())\n      .match(ledOwnerQ(me))', 'date: _.gte(start).and(_.lte(ledEnd)) })'],   // 问1004-59：自营只算 stockOwner 为空已兜住外部货，反证改成两道一起撤

  // 问1004-89 起入库吨多了一道「货主＝本账」闸，外部货主单同样被它挡掉；反证要两道一起撤才看得出外部货是否混进来
  month_in: ["        .filter(function (o) { return !extOwnerDoc(o); })   // 2026-10-17 外部寄存货不进自营入库吨\n" + "        .filter(function (o) { return String(o.stockOwner || '') === consignUnitOf(me); })   // 问1004-89：入库吨只算本账（自营＝货主为空；集采、本部领导或切账后＝本家），三本账不相加" + "\n", ''],
  pend_ext: ["settleStatus: _.neq('settled') }, SA.ownerQ(_, '')]", "settleStatus: _.neq('settled') }]"],
  doc_unit_fallback: ["return String(d.stockHost || '') || '\\u0000无归属';", "return String(d.stockHost || d.orgUnit || '') || '\\u0000无归属';"]
};
(async () => {
  console.log('\n【d2313】外部单位寄存：旁路读路径');
  const API = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const EXPS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/export/index.js'), 'utf8');
  let bad = 0;
  const out = a => a.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  out(await run(load('cloudfunctions/api/index.js')));
  out(await runFns(exportInUnitOf(EXPS), load('cloudfunctions/ai/data.js')));
  for (const k of Object.keys(MUTS)) {
    const [a, b] = MUTS[k];
    if (API.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const red = (await run(load('cloudfunctions/api/index.js', { replace: [{ from: a, to: b }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  // export / ai 反证：改源码文本后重算 24～28
  const exMut = EXPS.replace("return !!o.stockHost && String(o.stockHost) === scope; }", "return String(o.stockHost || o.orgUnit) === scope; }");
  if (exMut === EXPS) { console.log('  ❌ 反证 export：锚点没找到'); bad++; } else {
    const aiOk = load('cloudfunctions/ai/data.js'); const red = (await runFns(exportInUnitOf(exMut), aiOk)).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 export_fallback：撤掉后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  const AIS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/data.js'), 'utf8');
  const a1 = "const xh = extHostOf(row); if (xh !== null) return xh === sc;";
  if (AIS.indexOf(a1) < 0) { console.log('  ❌ 反证 ai：锚点没找到'); bad++; } else {
    const red = (await runFns(exportInUnitOf(EXPS), load('cloudfunctions/ai/data.js', { replace: [{ from: a1, to: '' }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ai_inUnit：撤掉后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  console.log(bad ? '\n❌ d2313 有 ' + bad + ' 处不对' : '\n✅ d2313 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
