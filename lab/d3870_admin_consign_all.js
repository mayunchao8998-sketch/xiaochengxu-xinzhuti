// -*- coding: utf-8 -*-
// d3870 · 10-29 用户令「运维必须全部功能都可以使用」：寄存货 6 处 + 全站 10 项，admin 放行，其余岗位范围与改前一致。
// 静态（读源码锚点）＋桩调用（granted、aicomp.can、extGranted、issue/void 的 who 判据）。不连线上。
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
const has = (f, s, m) => ok(R(f).indexOf(s) >= 0, m + '（' + f + '）');

// ── 寄存货 1～6 ──
has('miniprogram/pages/mine/index.js', "canUnitStock: role === 'sales' || role === 'admin'", '1 mine 寄存入口放行运维');
ok(!/canUnitStock: [^,\n]*(keeper|boss|purchase|guest|wenxi)/.test(R('miniprogram/pages/mine/index.js')), '1 其他岗位仍不放');
const RT = require('../cloudfunctions/api/unitstock_runtime.js'), U = require('../cloudfunctions/api/unitstock.js');
ok(typeof RT.granted === 'function', '2 granted 导出');
const all = U.US_UNITS;
['submit', 'read'].forEach(p => {
  ok(RT.granted({ role: 'admin', orgUnit: '' }, p).length === all.length && all.every(u => RT.granted({ role: 'admin' }, p).includes(u)), '2 admin ' + p + ' 拿全部内部单位');
  ok(RT.granted({ role: 'sales', orgUnit: all[1] }, p).join() === all[1], '2 业务经理 ' + p + ' 仍只有本单位');
  ok(RT.granted({ role: 'boss', orgUnit: all[2], unitStockSubmitUnits: [all[3]], unitStockReadUnits: [all[3]] }, p).join() === [all[2], all[3]].join(), '2 领导 ' + p + ' 本单位＋点名，照旧');
  ok(RT.granted({ role: 'keeper', orgUnit: '' }, p).length === 0, '2 库管无单位仍为空');
});
// 3 extGranted：造最小环境直接调
const EC = require('../cloudfunctions/api/extconsign.js');
const OU = require('../cloudfunctions/api/orgunits.js');
const rows = [{ name: 'X甲', hostUnit: all[0], status: 'active' }, { name: 'X乙', hostUnit: all[1], status: 'active' }, { name: 'X丙', hostUnit: all[0], status: 'closed' }];
const db = { collection: () => ({ where: () => ({ limit: () => ({ get: async () => ({ data: rows }) }), get: async () => ({ data: rows }) }), limit: () => ({ get: async () => ({ data: rows }) }), get: async () => ({ data: rows }) }) };
(async () => {
  let api;
  try { api = EC.create({ db, isActive: m => !!m && m.status === 'active', today: () => '2026-10-29', _: { eq: x => x }, ymdOk: () => true, oplog: async () => {} }); } catch (e) { api = null; }
  if (api && api.extGranted) {
    process.env.EXT_CONSIGN_OPEN = '';
    ok((await api.extGranted({ role: 'admin', status: 'active' }, 'submit', {})).length === 0, '3 外部寄存总开关关着（10-30）：admin 也拿不到外部名册');
    process.env.EXT_CONSIGN_OPEN = '1';   // 以下验授权判据本身，开关打开
    const act = r => Object.assign({ status: 'active' }, r);
    const g = async (m, p) => (await api.extGranted(act(m), p, {})).sort().join();
    ok(await g({ role: 'admin' }, 'submit') === 'X乙,X甲', '3 admin submit 拿全部 active 名册');
    ok(await g({ role: 'admin' }, 'read') === 'X丙,X乙,X甲', '3 admin read 含 closed');
    ok(await g({ role: 'boss', orgUnit: '公司领导' }, 'submit') === 'X乙,X甲', '3 公司领导照旧');
    ok(await g({ role: 'sales', orgUnit: all[0] }, 'submit') === 'X甲', '3 对接单位业务经理只拿本单位');
    ok(await g({ role: 'purchase', orgUnit: all[0] }, 'submit') === '', '3 物采无点名仍为空');
    ok(await g({ role: 'admin', status: 'disabled' }, 'submit') === '', '3 未启用的运维仍空');
  } else ok(false, '3 extconsign.create 桩调用起不来，退回静态');
  has('cloudfunctions/api/extconsign.js', 'const top = topBoss(me) || isAdmin(me);', '3 extGranted 源码锚点');
  has('cloudfunctions/settle/index.js', "meDoc.role === 'admin');   // 10-29 用户令：运维同公司级领导可导外部寄存", '4 settle 外部寄存 full 含运维');
  has('cloudfunctions/settle/index.js', 'meDoc && meDoc.role === \'admin\' ? ADMIN_CONSIGN_UNITS', '4 settle 内部寄存运维放行');
  // 问499-G：settle 手写清单改走 orgunits 配置（ORG_UNITS 去公司领导、建投物贸用户）；断言收严＝必须是派生写法（不是手写数组）且结果与 US_UNITS 同文
  const sm = R('cloudfunctions/settle/index.js').match(/ADMIN_CONSIGN_UNITS = (\(function[^\n]*\)\(\));/);
  ok(sm && JSON.stringify(require('vm').runInNewContext(sm[1], { require: () => require(path.join(__dirname, '..', 'cloudfunctions/settle/orgunits.js')) })) === JSON.stringify(all), '4 settle 运维单位清单（派生自 orgunits）与 US_UNITS 同文');
  has('cloudfunctions/api/extconsign.js', "who: function (m, b) { return topBoss(m) || hostBoss(m, b.hostUnit) || isAdmin(m); }", '5 出账含运维');
  has('cloudfunctions/api/extconsign.js', "verb: '作废', who: function (m) { return topBoss(m) || isAdmin(m); }", '5 作废含运维');
  ok(!/verb: '出账', who:[^}]*(sales|keeper)/.test(R('cloudfunctions/api/extconsign.js')), '5 出账其他岗位范围不变');
  // 6 api/index.js：计划提交/入库选货主/下拉都走 granted 与 extGranted，源码锚点
  const ix = R('cloudfunctions/api/index.js');
  ok(ix.includes("UNIT_RUNTIME.granted(me, 'submit').indexOf(stockOwner) < 0") && ix.includes("extApi().extGranted(me, 'submit', extCtx())).indexOf(stockOwner) < 0"), '6 提计划寄存校验走 granted/extGranted（已含运维）');
  ok(ix.includes("UNIT_RUNTIME.granted(me, 'submit').indexOf(wantOwner) >= 0"), '6 手工入库选货主走 granted');
  ok(ix.includes("let inner = UNIT_RUNTIME.granted(me, 'submit');"), '6 stockOwnerList 走 granted');
  ok(!fs.existsSync(path.join(__dirname, '../cloudfunctions/aitrade/runtime/unitstock_runtime.js')) && !fs.existsSync(path.join(__dirname, '../cloudfunctions/aitrade/runtime/extconsign.js')), '6 runtime 无副本');

  // ── 全站 1～10 ──
  const mi = R('miniprogram/pages/mine/index.js');
  ok(/canRecap: role === 'boss' \|\| role === 'sales' \|\| role === 'admin'/.test(mi), 'S1 canRecap 含运维');
  ok(/RECAP_ROLES = \['boss', 'sales', 'admin'\]/.test(R('cloudfunctions/ai/p088ef.js')), 'S1 RECAP_ROLES 含运维');
  ok(/canPref: role === 'sales' \|\| role === 'keeper' \|\| role === 'admin'/.test(mi), 'S2 canPref 含运维、库管/业务经理照旧');
  has('miniprogram/pages/report/index.js', "fundOk: require('../../utils/permtable.js').fundSeeOk(me)", 'S3 fundOk 与 fundSeeOk 同口径');
  const PT = require('../miniprogram/utils/permtable.js');
  ok(PT.fundSeeOk({ role: 'admin' }) && !PT.fundSeeOk({ role: 'boss', orgUnit: all[0] }) && !PT.fundSeeOk({ role: 'sales' }), 'S3 fundSeeOk：运维真、分公司领导假、业务经理假');
  const A = require('../miniprogram/pages/aiask/aicomp.js');
  ['remind', 'queue', 'chips', 'full', 'mode', 'voice', 'vers'].forEach(f => ok(A.can(f, 'admin', ''), 'S4 aicomp ' + f + ' 运维可用'));
  ok(!A.can('deep', 'admin', '') && A.can('deep', 'x', 'top'), 'S4 deep 仍只给 top 档，运维不因本令多得');
  ok(!A.can('mode', 'sales', '') && !A.can('vers', 'keeper', '') && A.can('voice', 'keeper', '') && !A.can('queue', 'boss', ''), 'S4 其他岗位范围与改前一致');
  has('miniprogram/pages/aiask/hist/index.js', "SH_ROLES = ['boss', 'sales', 'admin']", 'S5 前端分享角色含运维');
  const ai = R('cloudfunctions/ai/index.js');
  ['histShareCands', 'histShare', 'histShared', 'histSharedGet', 'histSharedFork'].forEach(k => ok(new RegExp('  ' + k + ':\\s*\\[\'boss\', \'sales\', \'admin\'\\]').test(ai), 'S5 ' + k + ' 含运维'));
  ok(R('miniprogram/pages/stock/index.wxml').includes('wx:if="{{!isSalesV || salesInv}}"') && R('miniprogram/pages/stock/index.js').includes("isSalesV: r === 'sales'"), 'S6 salesInv 只约束业务经理视角，运维本就不被挡（pages/stock 未改）');
  ok(ix.includes("(me.role !== 'sales' && me.role !== 'admin')) return fail(NOPE_MSG);   // 10-29 用户令：运维全部功能可用，运维可代业务经理写") && ix.includes("if (me.role !== 'admin' && !(ownsSales(me, o) || await coverOwner(me, 'order', o))) return fail(NOPE_MSG);"), 'S7 actCannotFixSales 放行运维（业务经理归属核对照旧）');
  ok(ix.includes("(me.role === 'sales' || me.role === 'admin') && r.data.mode === 'out' && r.data.salesFix"), 'S7 单据详情出 cannotFixSales 动作含运维');
  ok(ix.includes("async function actQOosOff(me, e) {\n  if (!isActive(me) || (me.role !== 'sales' && me.role !== 'admin')) return fail(NOPE_MSG);") && ix.includes('proxySalesOwner(me, e); if (!px || px.err || !px.salesOpenid) return fail(NOPE_MSG)'), 'S7 actQOosOff 放行运维且须指明 salesUid');
  ok(/profit: \['sales', 'admin'\]/.test(R('cloudfunctions/export/listx.js')), 'S8 listx profit 含运维');
  const AP = require('../miniprogram/utils/aiproactive.js');
  ok(AP.whoOf({ role: 'admin' }) === 'topBoss' && AP.whoOf({ role: 'boss', orgUnit: '贸易分公司' }) === 'tradeBoss' && AP.whoOf({ role: 'boss', orgUnit: all[0] }) === '' && AP.whoOf({ role: 'guest' }) === '', 'S9 whoOf：运维按公司领导档，单位领导/客户照旧无');
  const at = R('cloudfunctions/aitrade/index.js');
  ['tradeDecide', 'tradeOutcomeBook', 'tradeOutcomeDetail', 'tradeVerifyOpen'].forEach(k => ok(new RegExp(k + ": \\['boss', 'admin'\\]").test(at), 'S9 ' + k + ' 含运维'));
  ok(/tradeLinkBusiness: \['sales', 'guest', 'admin'\]/.test(at) && /tradeSaveDemand: \['sales', 'guest', 'admin'\]/.test(at) && /tradeSaveQuote: \['purchase', 'admin'\]/.test(at), 'S9 联系/需求/报价含运维');
  ok(/actor\.role === 'admin'\)\;/.test(R('cloudfunctions/aitrade/outcome.js')) || R('cloudfunctions/aitrade/outcome.js').includes("|| actor.role === 'admin');"), 'S9 outcome.bossOk 含运维（单位领导仍拒：仍要求 scopeKey role:boss）');
  ok(R('cloudfunctions/aitrade/outcome.js').includes("actor.scopeKey === 'role:boss'"), 'S9 单位领导（scopeKey unit:）仍被拒');
  ok(R('cloudfunctions/aitrade/verify.js').includes("return actor.role === 'admin' || (actor.role === 'boss' && !recipients.unitBoss(actor)"), 'S9 verify 发起人含运维、单位领导仍不算');
  const wr = R('cloudfunctions/aitrade/writes.js');
  ok(wr.includes("actor.role !== 'guest' && actor.role !== 'admin') return rejected('FORBIDDEN', '无权关联')") && wr.includes("roles: ['sales', 'guest', 'admin']") && wr.includes("roles: ['purchase', 'admin']"), 'S9 writes 角色含运维');
  ok(/canBossReport: role === 'boss' \|\| role === 'admin'/.test(mi) && /bossOnly: role === 'boss',/.test(mi), 'S9 canBossReport 新字段，bossOnly 语义不动');
  ok(R('miniprogram/pages/mine/index.wxml').includes("wx:if=\"{{canBossReport && moreMode !== 'ops'}}\" bindtap=\"goReport\""), 'S9 经营报告入口用 canBossReport');
  // S10 单位对账单导出（问163 改钉，比原钉更严）：运维入口存在＋导出必须带合法单位＋缺单位/非法单位被拒＋领导传别单位被忽略；行为在 d3873 桩调用里逐条钉
  ok(/canAdminRecon: !!_me5 && _me5\.role === 'admin'/.test(R('miniprogram/pages/list/index.js')) && R('miniprogram/pages/list/index.wxml').includes('wx:if="{{canAdminRecon}}" bindtap="openUnitPick"'), 'S10 运维有「单位销售收款对账」入口');
  ok(R('cloudfunctions/export/index.js').includes("(_role === 'admin' && _adminUnit)") && R('cloudfunctions/export/index.js').includes("ADMIN_RECON_UNITS.indexOf(event.unit) >= 0") && R('cloudfunctions/export/index.js').includes("const scope = _role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]);"), 'S10 运维导出必须带清单内单位，领导仍按本人单位（不读 event.unit）');
  const mt = R('miniprogram/pages/aimem/moretools.js'), mtw = R('miniprogram/pages/aimem/moretools.wxml');
  ok(mt.includes("report: !!(m === 'ops' && f.canBossReport)") || mt.includes("report: !!(m==='ops' && f.canBossReport)"), 'S11 更多工具：运维才出经营报告');
  ok(/wx:if="\{\{report\}\}" bindtap="goReport"/.test(mtw) && !/goRecap|\{\{recap\}\}/.test(mtw), 'S11 更多工具页有经营报告、没有月度回顾（问812 已移进设置半屏）');
  console.log(bad ? '✗ d3870 共 ' + bad + ' 条红 / ' + n : '✓ d3870 全绿 ' + n + ' 条');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ d3870 异常 ' + e.message); process.exit(1); });
