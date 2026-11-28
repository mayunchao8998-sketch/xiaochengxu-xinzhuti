// -*- coding: utf-8 -*-
// 演练 d7168（问1004 甲1 · isFullUnit 的 aitrade 侧逐点坐实）——AI2 写
// 逐点（每点写贸易分公司领导 TB（无 bookAll）与空单位老领导 EB 实际拿到什么，按裁定1、4 判）：
//   P1 auth.js:34 scopeKey    P2 recipients.js:14 unitBoss／scopeOf    P3 order_scan.js:19 + scan()    P4 profit.js:29 fullActor
//   P5 runtime/permtable.js:157/160/226/243（副本）是否可达   P6 remind_scan 对 EB 的公司级自营提醒
// 现红＝坐实：①P1/P2 空单位领导的登录范围键 unit:（auth）与收件范围键 role:boss（recipients.scopeOf）口径不一；
//             ②P6 空单位领导在 order_scan 被拒（问499 修补五），remind_scan 却仍给公司级自营 G 提醒（两处不同口径）。
// 反证：MUT＝profit.fullActor 去掉「orgUnit 不为空」，则 EB 变成全公司利润口径（P4 的 EB 断言转红），证明 P4 的绿是这一句撑着的。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
const fs = require('fs'), path = require('path'), Module = require('module');
const F = require('./aitrade/fixtures');
const G = require('./g56_fixture');
const J = '集采分公司', H = '物资贸易总部';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const M = n => require(path.join(F.FN_DIR, n));
function inject(file, pairs) {
  const p = path.join(F.FN_DIR, file); let src = fs.readFileSync(p, 'utf8');
  pairs.forEach(pr => { if (src.indexOf(pr[0]) < 0) throw new Error('反证没改到代码：' + pr[0]); src = src.split(pr[0]).join(pr[1]); });
  const m = new Module(p, null); m.filename = p; m.paths = Module._nodeModulePaths(path.dirname(p)); m._compile(src, p); m.loaded = true; require.cache[p] = m;
}
async function run(mut, title) {
  console.log('\n══ ' + title + ' ══');
  F.fresh();
  if (mut) { Object.keys(require.cache).forEach(k => { if (k.indexOf(F.FN_DIR + path.sep) === 0) delete require.cache[k]; }); inject('profit.js', [["&& a.orgUnit !== ''); ", '); ']]); }
  F.S.users.push({ _id: 'U-EB', _openid: 'oT-EB', name: '合成EB', role: 'boss', status: 'active', phoneVerified: true, company: F.S.users[0].company, orgUnit: '' });
  const act = async oid => (await M('auth.js').resolveActor(oid)).actor;
  const TB = await act('oT-B4'), EB = await act('oT-EB'), B0 = await act('oT-B0');
  const raw = id => F.S.users.find(u => u._id === id);
  const RC = M('recipients.js');
  console.log('  [P1 auth:34] scopeKey  B0=' + B0.scopeKey + ' TB=' + TB.scopeKey + ' EB=' + JSON.stringify(EB.scopeKey) + '  orgUnit B0/TB/EB=' + [B0.orgUnit, TB.orgUnit, EB.orgUnit].map(x => JSON.stringify(x)).join('/'));
  console.log('  [P2 recipients:14] unitBoss  B0=' + RC.unitBoss(raw('U-B0')) + ' TB=' + RC.unitBoss(raw('U-B4')) + ' EB=' + RC.unitBoss(raw('U-EB')) + '  scopeOf B0/TB/EB=' + [raw('U-B0'), raw('U-B4'), raw('U-EB')].map(u => RC.scopeOf(u, 'boss')).join('/'));
  ok(TB.scopeKey === 'role:boss' && TB.orgUnit === '贸易分公司', 'P1 贸易领导：登录范围 role:boss＋单位 贸易分公司（收件靠单位区分，不与公司领导互通）');
  ok(RC.scopeOf(raw('U-EB'), 'boss') === EB.scopeKey, 'P1/P2 空单位领导：recipients.scopeOf 与 auth.resolveActor 的范围键一致（实得 ' + RC.scopeOf(raw('U-EB'), 'boss') + ' vs ' + EB.scopeKey + '）');
  ok(RC.scopeOf(raw('U-B4'), 'boss') === TB.scopeKey, 'P1/P2 贸易领导：recipients.scopeOf 与 auth 范围键一致');
  // P3 order_scan.scan：自营待审计划＋集采／本部待审计划
  const plans = [{ _id: 'PS', status: 'pending', salesOpenid: 'oT-S1', orgUnit: '贸易分公司', createTime: new Date('2026-10-13T01:00:00Z'), rows: [{ spec: G.P16, weight: 50, quotePrice: 940 }] },
    { _id: 'PJ', status: 'pending', stockOwner: J, rows: [{ spec: 'Φ25×9000', weight: 7, quotePrice: 3900 }] }, { _id: 'PH', status: 'pending', stockOwner: H, rows: [{ spec: 'Φ28×9000', weight: 9, quotePrice: 3900 }] }];
  const d = { orders: [], plans, prices: [G.PR(16, 940)], users: F.S.users };
  const OS = M('order_scan.js');
  const rt = OS.scan(raw('U-B4'), d, { now: Date.parse('2026-10-14T02:00:00Z') }), re = OS.scan(raw('U-EB'), d, { now: Date.parse('2026-10-14T02:00:00Z') });
  console.log('  [P3 order_scan:19/115] TB denied=' + !!rt.denied + ' items=' + (rt.items || []).length + '；EB denied=' + !!re.denied + ' items=' + (re.items || []).length);
  ok(!/PJ|PH|7\.000|9\.000/.test(JSON.stringify(rt)), 'P3 贸易领导 scan 里没有集采、本部的待审计划');
  ok(re.denied === true && (re.items || []).length === 0, 'P3 空单位领导 scan 被拒（问499 修补五 2）');
  // P4 profit：集采单、自营单混在一份源里
  const srcRows = [
    { _id: 'R1', code: 'RK-1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 80, settled: true, costPrice: 3000, costAmount: 240000 }] },
    { _id: 'R2', code: 'CK-S', mode: 'out', wxStatus: 'done', date: '2026-09-15', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3300, saleAmount: 33000 }] },
    { _id: 'R3', code: 'RK-J', mode: 'in', stockOwner: J, date: '2026-09-01', items: [{ spec: 'Φ25×9000', weight: 50, settled: true, costPrice: 3000, costAmount: 150000 }] },
    { _id: 'R4', code: 'CK-J', mode: 'out', wxStatus: 'done', stockOwner: J, date: '2026-09-15', items: [{ spec: 'Φ25×9000', weight: 50, salePrice: 3600, saleAmount: 180000 }] }];
  F.S.orders = srcRows; F.S.prices = [];
  const srcs = await M('source.js').readSources(['orders', 'prices'], [], {});
  const PF = M('profit.js');
  const q = ref => ({ businessRefs: [ref], asOf: '2026-10-03', scope: 'role:boss' });
  const own = await PF.actual(q('CK-S'), { sources: srcs, actor: B0 });
  const tbS = await PF.actual(q('CK-S'), { sources: srcs, actor: TB }), tbJ = await PF.actual(q('CK-J'), { sources: srcs, actor: TB }), tbJ0 = await PF.actual(q('CK-J'), { sources: srcs, actor: B0 });
  const ebS = await PF.actual(q('CK-S'), { sources: srcs, actor: EB }), ebS2 = await PF.actual({ businessRefs: ['CK-S'], asOf: '2026-10-03', scope: EB.scopeKey }, { sources: srcs, actor: EB });
  console.log('  [P4 profit:29] 公司领导自营 gross=' + own.grossFen + '；TB 自营 gross=' + tbS.grossFen + ' / TB 取集采单 code=' + tbJ.code + ' ready=' + tbJ.ready + '；EB 自营 code=' + ebS.code + ' ready=' + ebS.ready + '；EB 用自己的范围键 code=' + ebS2.code);
  ok(own.ready === true && own.saleFen > 0, 'P4 正对照：公司领导取自营单有数（断言不空转）');
  ok(tbS.ready === true && tbS.grossFen === own.grossFen, 'P4 贸易领导取自营单：与公司领导一致（自营账内看全部）');
  ok(tbJ.ready === false && tbJ.code === 'REF_NOT_FOUND' && tbJ0.code === 'REF_NOT_FOUND', 'P4 利润源只含自营：集采单号查不到（TB／公司领导都一样，AI 决策账不含集采）');
  ok(ebS.ready === false && ebS.code === 'SCOPE_UNRESOLVED', 'P4 空单位领导取全公司口径利润：被拒（实得 ' + ebS.code + '）');
  ok(ebS2.ready === false, 'P4 空单位领导带自己的范围键取利润：被拒（实得 ' + ebS2.code + '）');
  // P5 permtable 副本可达性
  const callers = fs.readdirSync(F.FN_DIR).filter(f => /\.js$/.test(f)).filter(f => /fundSeeOk|fundViewOk|fundEditOk|userActOk|readOk|PT\.scopeOk/.test(fs.readFileSync(path.join(F.FN_DIR, f), 'utf8').replace(/\/\/.*$/gm, '')));
  const PT = M('runtime/permtable.js');
  console.log('  [P5 permtable] 副本值 fundSeeOk TB=' + PT.fundSeeOk(raw('U-B4')) + ' EB=' + PT.fundSeeOk(raw('U-EB')) + ' scopeOk(top) TB/EB=' + PT.scopeOk('top', raw('U-B4')) + '/' + PT.scopeOk('top', raw('U-EB')) + '；aitrade 顶层文件调用点=' + JSON.stringify(callers));
  ok(callers.length === 0, 'P5 permtable 的额度类／top／user 判口在 aitrade 内无调用点（副本偏旧但不可达；将来有人接上就变红）');
  const pa = PT.actionsFor ? 'actionsFor 存在' : '无';
  // P6 remind_scan 对 EB 与 TB 的自营公司级提醒
  const RS = M('remind_scan.js');
  const orders = [Object.assign(G.IN('L1', '2026-08-15', G.P20, 40, 900), { orgUnit: '贸易分公司' }), G.IN('L2', '2026-10-05', G.P20, 60, 1000)];
  const out = RS.plan({ orders, plans: [], prices: [G.PR(20, 910)], users: F.S.users, remindRaw: undefined }, Date.parse('2026-10-14T02:00:00Z'));
  const ids = u => out.filter(x => x.userId === u).map(x => x.id);
  console.log('  [P6 remind_scan] B0=' + ids('U-B0') + ' TB=' + ids('U-B4') + ' EB=' + ids('U-EB'));
  ok(ids('U-B0').some(i => /^G/.test(i)), 'P6 正对照：公司领导收到自营 G 提醒（断言不空转）');
  ok(ids('U-EB').length === 0, 'P6 空单位领导不收自营公司级提醒（与 order_scan 拒绝同口径；实得 ' + ids('U-EB').join('、') + '）');
  ok(ids('U-B4').every(i => !/^C0/.test(i)), 'P6 贸易领导没有 C 类寄存提醒');
}
(async () => {
  await run(false, '正跑（现红＝缺陷坐实）');
  const b1 = bad; console.log('正跑红项数 ' + b1);
  bad = 0; await run(true, '反证 MUT：profit.fullActor 去掉「orgUnit 不为空」');
  console.log('MUT 后红项数 ' + bad);
  process.exit(b1 ? 1 : 0);
})();
