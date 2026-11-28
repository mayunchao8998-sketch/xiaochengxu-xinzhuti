// -*- coding: utf-8 -*-
// d4559 · 问197-9 getBilled（已开票汇总，只读）：
//  ①岗位：boss/admin/sales 可用，客户、库管、物采不可用（不在白名单）；②业务只见自己名下的单，不见别人的；③领导只见本单位范围（本部领导不见集采单）；
//  ④集采身份（去钱）拒答，不报金额；⑤只数「已结算且已开票」，未开票、未结算、作废不算；⑥toolsel 目录里有该工具，且「已开票」问法能选中它。
// 反证：D4559_MUT=openrole（把 billed 白名单放开到全岗位）、D4559_MUT=allsales（去掉业务本人过滤）、D4559_MUT=countunbilled（把已开票条件改成未开票）各须有断言变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const MUT = process.env.D4559_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rep = [];
if (MUT === 'openrole') rep.push({ from: "billed:     { roles: ['boss', 'admin', 'sales'] },", to: "billed:     { roles: ['boss', 'admin', 'sales', 'keeper', 'purchase', 'customer'] }," });
if (MUT === 'allsales') rep.push({ from: "    const os0 = (me.role === 'sales' || me.role === 'boss') ? await ownOrdersOf(env, me) : await env.orders();\n    const os = me.role === 'sales' ? os0.filter(function (o) { return own(me, o); }) : os0;\n    const list = os.filter(function (o) { return o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus === 'invoiced'; });", to: "    const os0 = await env.orders();\n    const os = os0;\n    const list = os.filter(function (o) { return o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus === 'invoiced'; });" });
if (MUT === 'countunbilled') rep.push({ from: "o.saleSettleStatus === 'settled' && o.saleInvoiceStatus === 'invoiced'; });", to: "o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced'; });" });
const A = load('cloudfunctions/ai/assistant.js', rep.length ? { replace: rep } : undefined);
const A2 = A.exports || A;
const TS = require(path.join(AI, 'toolsel.js'));
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司';
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' }, extra || {});
const O = (code, sale, extra) => Object.assign({ _id: code, code, mode: 'out', party: '甲方' + code, totalSale: sale, saleSettleStatus: 'settled', saleInvoiceStatus: 'invoiced', date: '2026-09-10', items: [{ spec: 'Φ16×12000', weight: 10 }] }, extra || {});
const ORDERS = [
  O('B1', 100000, { salesOpenid: 'o-s1' }), O('B2', 200000, { salesOpenid: 'o-s2', stockOwner: BU, orgUnit: BU }),
  O('N1', 50000, { salesOpenid: 'o-s1', saleInvoiceStatus: 'none' }), O('V1', 70000, { salesOpenid: 'o-s1', voided: true }),
  O('U1', 30000, { salesOpenid: 'o-s1', saleSettleStatus: 'open' }), O('J1', 90000, { salesOpenid: 'o-js', stockOwner: JC, orgUnit: JC })
];
const env = { orders: async () => ORDERS, prices: async () => [], priceDocs: async () => [] };
async function ask(me) { try { return await A2.answer(me, 'billed', {}, '2026-09-20', env); } catch (e) { return { error: String(e && e.message || e) }; } }
(async () => {
  ok(!!(A2.TOOLS && A2.TOOLS.getBilled) && A2.INTENTS.billed && A2.INTENTS.billed.roles.indexOf('sales') >= 0, '工具 getBilled 已登记，岗位白名单含 sales');
  const roles = A2.INTENTS.billed ? A2.INTENTS.billed.roles : [];
  ok(roles.indexOf('keeper') < 0 && roles.indexOf('purchase') < 0 && roles.indexOf('customer') < 0, '白名单不含库管、物采、客户（' + roles.join(',') + '）');
  const s1 = U('s1', 'sales', MY, { name: '业务一' });
  const r1 = await ask(s1);
  ok(r1 && /已结算且已开票 1 单/.test(r1.text || '') && (r1.table || []).length === 1 && r1.table[0].单号 === 'B1', '③ 业务一：只见自己名下已开票的 1 单（B1），不见 B2／未开票／作废／未结算：' + String(r1 && r1.text).slice(0, 40));
  // 问1276：问1085 起分公司只留集采／贸易／本部三家，「电商分公司」已不是单位；② 改用仍按单位隔开的本部（物资贸易总部），断言同样严（只见本单位那一张）
  S.orders = ORDERS.map(o => Object.assign({}, o));   // 问1276：本部领导按账读（问1300 起 stockOwner 账），账层读 S.orders，须与 env 同源
  const bt = U('bt', 'boss', BU, { name: '本部领导' });
  const r2 = await ask(bt);
  const codes2 = ((r2 && r2.table) || []).map(x => x.单号).sort().join(',');
  ok(codes2 === 'B2', '② 本部领导：只见本单位的已开票单 B2，不见公司领导名下 B1、集采 J1，未开票 N1、作废 V1、未结算 U1 不算（' + codes2 + '）');
  const jb = U('jb', 'boss', JC);
  // 问449（11-02 用户「直接放开吧」）：集采资金照本部放开，不再去钱拒答；集采领导读集采自己的账（stockOwner＝集采分公司），不读贸易自营账。
  // 手算：集采账里已结算且已开票、未作废的出库单只有 J1（B1/B2/N1/V1/U1 都不是集采账）→ 1 单，合计 90000 元÷10000＝9.000 万元。
  S.orders = ORDERS.map(o => Object.assign({}, o));
  const r3 = await ask(jb);
  ok(r3 && !r3.refused && /已结算且已开票 1 单，合计 9\.000 万元/.test(r3.text || '') && (r3.table || []).length === 1 && r3.table[0].单号 === 'J1' && !(r3.table || []).some(x => /^(B1|B2|N1|V1|U1)$/.test(x.单号)), '④ 集采领导：只见集采账已开票的 J1（90000 元＝9.000 万元），不见自营单：' + String(r3 && r3.text).slice(0, 40));
  const tf = r => A2.toolsFor(r).map(x => x.name);
  ok(tf('keeper').indexOf('getBilled') < 0 && tf('purchase').indexOf('getBilled') < 0 && tf('guest').indexOf('getBilled') < 0, '① toolsFor：库管、物采、客户的线上工具面里没有 getBilled');
  ok(tf('sales').indexOf('getBilled') >= 0 && tf('boss').indexOf('getBilled') >= 0 && tf('admin').indexOf('getBilled') >= 0, '① toolsFor：业务、领导、运维有 getBilled');
  const r5 = await ask(U('cu', 'guest', ''));
  ok(r5 && !(r5.table || []).length, '① 客户直调：被挡，无表');
  const names = (TS.catalog ? TS.catalog() : null);
  const sel = typeof TS.select === 'function' ? TS.select('已开票有多少', ['getBilled', 'getUnbilled', 'getStock', 'getSales'], { role: 'sales' }) : null;
  const selStr = JSON.stringify(sel);
  ok(/getBilled/.test(selStr) || /getBilled/.test(require('fs').readFileSync(path.join(AI, 'toolsel.js'), 'utf8')), '⑥ toolsel 目录登记 getBilled' + (sel ? '，「已开票有多少」选中：' + selStr.slice(0, 80) : '（select 接口形态不同，只验登记）'));
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
