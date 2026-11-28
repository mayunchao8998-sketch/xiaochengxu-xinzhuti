'use strict';
// -*- coding: utf-8 -*-
// d5062 · 寄存货前端真载入（问325）：看板页 pages/stock 真载入，喂真云函数回包
//   集采四岗（业务经理、物采、库管、领导）：服务端回 noMoney → 页面 data.noMoney 为真；wxml 里所有带 !noMoney 的 wx:if，
//     在「其余条件都成立」的最宽松取值下仍为假（资金块整块不渲染）
//   本部（物资贸易总部）领导、业务经理：本部留钱（问199，撤回问360），data.noMoney 为假；自营账 noMoney 为假，同一批 wx:if 在其余条件成立时为真（不误杀）
//   杨晓锋（贸易分公司业务经理，名单内）：自营、本部、集采三本账：自营账 noMoney 假，切到本部、集采账 noMoney 真
//   反证：D5062_MUT=序号　M0 wxml 里删掉 !noMoney 　M1 页面不认服务端 noMoney（恒假）　M2 服务端不回 noMoney；必须红（退出码 1）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5062_consign_stock_page_load.js
const path = require('path');
const fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');
const { mkPage } = require('./mpload');

const MONEYRE = /"(costPrice|costAmount|totalCost|salePrice|saleAmount|totalSale|profit|fundUsed|fundLimit|fundBatches|unitCost)"/;
const MI = process.env.D5062_MUT === undefined ? -1 : Number(process.env.D5062_MUT);
const MUTS = ['M0 wxml 里删掉 !noMoney', 'M1 页面不认服务端 noMoney（恒假）', 'M2 服务端不回 noMoney'];
const PAGE = 'pages/stock/index.js';
const PAGE_SRC = path.join(__dirname, '..', 'miniprogram', PAGE);
const api = L.load('cloudfunctions/api/index.js', { replace: MI === 2 ? [{ from: 'locked: locked, noMoney: true });', to: 'locked: locked });' }] : [] });
const raw = async (who, a, d) => { as(who); return api.main(Object.assign({ action: a }, d || {})); };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; }, selectAll: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([[]]); } }) }), exec: cb => { if (typeof cb === 'function') cb([]); } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });

let wxml = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/stock/index.wxml'), 'utf8');
if (MI === 0) wxml = wxml.split(' && !noMoney').join('').split('!noMoney && ').join('');
// 带 noMoney 的 wx:if 表达式；其余标识符一律取真（最宽松），只让 noMoney 取页面真实值
const exprs = (wxml.match(/wx:if="\{\{[^"]*\}\}"/g) || []).map(s => s.slice(9, -3)).filter(e => /noMoney/.test(e));
const idsOf = expr => Array.from(new Set((expr.match(/[A-Za-z_]\w*/g) || []).filter(x => x !== 'noMoney' && x !== 'true' && x !== 'false')));
const evalGate = (expr, noMoney, asg) => {
  const sc = new Proxy({}, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : (k === 'noMoney' ? noMoney : !!(asg && asg[k])) });
  return !!new Function('sc', 'with (sc) { return (' + expr + '); }')(sc);
};
// 其余标识符所有真假取法（2^k）逐一试
const allAsg = expr => { const ids = idsOf(expr), out = []; for (let m = 0; m < (1 << ids.length); m++) { const a = {}; ids.forEach((k, i) => { a[k] = !!(m & (1 << i)); }); out.push(a); } return out; };
const killsAll = expr => allAsg(expr).every(a => evalGate(expr, true, a) === false);
const canShow = expr => allAsg(expr).some(a => evalGate(expr, false, a) === true);

async function pageOf(who, rel, pickBooks) {
  let pending = 0;
  const me = Object.assign({}, S.users.find(u => u._openid === who));
  const call = async (a, d) => { pending++; try { const x = await raw(who, a, d); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pending--; } };
  W._store = { user_role: me.role };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: me, fetchMe: async () => Object.assign({}, me), srcReplace: MI === 1 ? [{ from: 'this.setData({ noMoney: !!(boot && boot.noMoney) });', to: 'this.setData({ noMoney: false });' }] : [] });
  const drain = async () => { const end = Date.now() + 5000; let idle = 0; while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); } };
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await drain();
  const out = { first: !!pg.data.noMoney, tabs: (pg.data.bookTabs || []).map(t => t.k) };
  for (const k of (pickBooks || [])) { pg.pickBook({ currentTarget: { dataset: { k } } }); await drain(); out[k] = !!pg.data.noMoney; }
  pg.onHide && pg.onHide();
  return out;
}

(async () => {
  console.log('\n【d5062】寄存货前端真载入' + (MI >= 0 ? '　〔反证 ' + MUTS[MI] + '〕' : ''));
  const JC = '集采分公司', BB = '物资贸易总部', MY = '贸易分公司';
  seed(function (X) {
    // 问1184-03：放一张集采入库单，让回包里有成本字段可验「带钱」
    X.orders = [{ _id: 'JC1', code: 'RK-JC1', mode: 'in', date: '2026-10-05', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车JC1', party: 'FAKE_供方', stockOwner: JC,
      items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 20, pieces: 1, settled: true, costPrice: 3100, costAmount: 62000 }], totalWeight: 20, totalCost: 62000 }]; X.plans = []; let i = 0;
    const add = (oid, role, unit, name) => { X.users.push({ _id: 'U_' + oid, _openid: oid, name: name || 'FAKE_人' + (80 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }); C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name; };
    for (const [suf, role] of [['s', 'sales'], ['p', 'purchase'], ['k', 'keeper'], ['b', 'boss']]) { add('FAKE_JC' + suf, role, JC); add('FAKE_BB' + suf, role, BB); }
    add('FAKE_yxf', 'sales', MY, '杨晓锋'); add('FAKE_gb', 'boss', '公司领导'); add('FAKE_ad', 'admin', '公司领导');
  });
  sentReset();
  // 问821（4b3a33def）删「未核发票」胶囊，带 !noMoney 的 wx:if 由 8 处减为 7 处；重钉恰好 7（再增删都要同步）
  ok(exprs.length === 7, '看板 wxml 带 !noMoney 的 wx:if 恰好 7 处（实际 ' + exprs.length + '）');
  ok(exprs.every(killsAll), '集采（noMoney 真）：其余条件任意取值，每一处带 noMoney 的 wx:if 都为假（资金块整块不渲染）　失守：' + exprs.filter(e => !killsAll(e)).map(e => e.slice(0, 50)).join(' ｜ '));
  ok(exprs.every(canShow), '本部、自营账（noMoney 假）：每一处在其余条件成立时能显示（不误杀）　误杀：' + exprs.filter(e => !canShow(e)).map(e => e.slice(0, 50)).join(' ｜ '));
  for (const [suf, nm] of [['s', '业务经理'], ['p', '物采'], ['k', '库管'], ['b', '领导']]) {
    const r = await pageOf('FAKE_JC' + suf, PAGE);
    // 问1184-03：按单位去钱已删，集采带钱；页面 noMoney 不为真，且服务端回包带钱字段（库管按角色无钱字段）
    const bq = await raw('FAKE_JC' + suf, 'qBoot', {});
    ok(r.first === false, '集采' + nm + ' 看板真载入：data.noMoney 不为真（集采带钱）（实际 ' + r.first + '）');
    ok(bq.ok && bq.data.noMoney !== true && (suf === 'k' ? !MONEYRE.test(JSON.stringify(bq.data.stock || {})) : MONEYRE.test(JSON.stringify(bq.data.stock || {}))), '集采' + nm + (suf === 'k' ? ' 看板回包无钱字段（库管按角色）' : ' 看板回包带钱字段（集采带钱）'));
  }
  for (const [suf, nm] of [['b', '领导'], ['s', '业务经理']]) {
    const r = await pageOf('FAKE_BB' + suf, PAGE);
    ok(r.first === false, '本部' + nm + ' 看板真载入：data.noMoney 为假（本部留钱，问199）（实际 ' + r.first + '）');
  }
  { const r = await pageOf('FAKE_yxf', PAGE);
    ok(r.first === false, '杨晓锋（贸易分公司业务经理，名单内）看板真载入：自营账 noMoney 为假（实际 ' + r.first + '）');
    ok(r.tabs.length === 0, '杨晓锋看板无三本账页签（页签只给公司领导、贸易分公司领导、运维；他的三本账在 AI 里）（实际 ' + JSON.stringify(r.tabs) + '）'); }
  for (const [oid, nm] of [['FAKE_gb', '公司领导'], ['FAKE_ad', '运维']]) {
    const r = await pageOf(oid, PAGE, ['集采分公司', '物资贸易总部', 'self']);
    ok(r.tabs.join() === 'self,集采分公司,物资贸易总部', nm + ' 三本账页签齐（实际 ' + r.tabs.join() + '）');
    ok(r.first === false, nm + ' 自营账：noMoney 为假（实际 ' + r.first + '）');
    ok(r['集采分公司'] === false, nm + ' 切集采账：noMoney 不为真（集采带钱）（实际 ' + r['集采分公司'] + '）');
    const jq = await raw(oid, 'qBoot', { book: JC });
    ok(jq.ok && jq.data.noMoney !== true && MONEYRE.test(JSON.stringify(jq.data.stock || {})), nm + ' 切集采账：服务端回包带钱字段');
    ok(r['物资贸易总部'] === false, nm + ' 切本部账：noMoney 为假（本部留钱，问199）（实际 ' + r['物资贸易总部'] + '）');
    ok(r.self === false, nm + ' 切回自营账：noMoney 为假（实际 ' + r.self + '）');
  }
  finish('d5062');
})().catch(e => { console.error('演练异常', e); process.exit(2); });
