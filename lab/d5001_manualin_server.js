// -*- coding: utf-8 -*-
// d5001 · 问327／问357 手动录入入库：服务端口径
//   ① 物采、库管、运维可录；货主必须是 贸易分公司／集采分公司／物资贸易总部 之一（空、自营、别家、外部名一律拒）
//   ② 越权反证：集采、本部的人只能写本单位；贸易分公司物采不能写集采；业务经理、客户、闻喜库不能录
//   ③ 落库：stockOwner＝所选货主、orgUnit 同值、无金额；按单位的寄存货统计（qOwnerStock）算得进去；盘螺不记件数
//   ④ 旧表单（不带 manualIn）物采仍被拒、库管空货主（自营）仍可——旧口径不变
//   反证：--bug 撤修（去 manualIn 放行／去三选一闸）→ 必须有断言变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5001_manualin_server.js [--bug]
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const BUGP = process.argv.indexOf('--bug-price') >= 0;   // 只撤「无指导价照常记」（11-02 起改回拒单：反证 6d 必红）
const BUG = process.argv.indexOf('--bug') >= 0 || BUGP;
const API = 'cloudfunctions/api/index.js';
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d5001-' + String(++seq).padStart(8, '0');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', { orgUnit: '公司领导' }), U('pt', 'purchase', { orgUnit: TR }), U('pj', 'purchase', { orgUnit: JC }), U('pb', 'purchase', { orgUnit: BB }),
    U('kt', 'keeper', { orgUnit: TR }), U('kj', 'keeper', { orgUnit: JC }), U('s', 'sales', { orgUnit: TR }), U('g', 'guest', { company: '某客户公司', orgUnit: '' }), U('w', 'wenxi', { orgUnit: TR })];
  S.prices = [{ date: '2026-10-30', spread: 103, createTime: '2026-10-30T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }, { diameter: 8, category: '盘螺', mill: 3400 }] }]; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = []; S.orders = [];
}
const mk = (spec, pieces, w, extra) => Object.assign({ mode: 'in', manualIn: true, truck: '晋A' + (10000 + (++seq)), party: '山西建龙实业', warehouse: '闻喜承岳库', date: '2026-10-31', source: 'field',
  items: [{ spec, pieces, weight: w }] }, extra || {});
(async () => {
  console.log('\n【d5001】手动录入入库·服务端' + (BUG ? '（--bug 撤修）' : ''));
  const rep = BUGP ? [
    { from: "if (noG.length) noGuide = '入库日无指导价，采购价待物采录指导价后自动按指导价−103 算';", to: "if (noG.length) return fail('入库日无指导价');" }
  ] : BUG ? [
    { from: "const manualIn = mode === 'in' && !hold && o.manualIn === true;", to: "const manualIn = false;" },
    { from: "if (manualIn && MANUAL_OWNERS.indexOf(wantOwner) < 0) return fail(", to: "if (false) return fail(" },
    { from: "const manualSelf = manualIn && wantOwner === MANUAL_SELF;", to: "const manualSelf = false;" },
    { from: "if (noG.length) noGuide = '入库日无指导价，采购价待物采录指导价后自动按指导价−103 算';", to: "if (noG.length) return fail('入库日无指导价');" }
  ] : [];
  const api = load(API, { replace: rep });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid(), _fv: 2 }, ev)); };
  reset();
  const add = (who, order) => call(who, { action: 'addOrder', order });
  const SP = 'Φ20×12000', CO = '盘螺Φ8';
  let r;
  // ① 三家货主各录一单
  r = await add('o-a', mk(SP, 14, 35.266, { stockOwner: JC })); ok(r.ok === true, '1a 运维录集采分公司货主：成功　' + (r.msg || ''));
  const oJ = S.orders.find(o => o._id === (r && r.data && r.data.id));
  ok(oJ && oJ.stockOwner === JC && oJ.orgUnit === JC && oJ.mode === 'in', '1b 落库：stockOwner、orgUnit 都是集采分公司');
  ok(oJ && Number(oJ.totalWeight) === 35.266 && oJ.items[0].pieces === 14, '1c 件数 14、吨数 35.266 照存');
  ok(oJ && Object.keys(oJ.items[0]).filter(k => /price|amount/i.test(k)).every(k => !Number(oJ.items[0][k])) && !Number(oJ.totalCost || 0) && !Number(oJ.totalSale || 0), '1d 没有金额：单价、金额为空或 0');
  r = await add('o-pt', mk(SP, 2, 5.038, { stockOwner: TR })); const r6 = r; ok(r.ok === true, '1e 贸易分公司物采录贸易分公司货主：成功（落自营）　' + (r.msg || ''));
  r = await add('o-pb', mk(SP, 2, 5.038, { stockOwner: BB })); ok(r.ok === true, '1f 本部物采录本部（物资贸易总部）货主：成功　' + (r.msg || ''));
  r = await add('o-kj', mk(SP, 2, 5.038, { stockOwner: JC })); ok(r.ok === true, '1g 集采库管录集采货主：成功　' + (r.msg || ''));
  r = await add('o-a', mk(CO, 5, 12.48, { stockOwner: TR })); const oC = S.orders.find(o => o._id === (r && r.data && r.data.id));
  ok(r.ok === true && oC && Number(oC.items[0].pieces || 0) === 0 && Number(oC.totalWeight) === 12.48, '1h 盘螺只填吨数：成功，件数记 0（传 5 也被清）　' + (r.msg || ''));
  // ② 货主闸
  const nb = S.orders.length;
  r = await add('o-a', mk(SP, 1, 2.519)); ok(r.ok === false, '2a 货主留空（自营）：拒　' + (r.msg || ''));
  r = await add('o-a', mk(SP, 1, 2.519, { stockOwner: '租赁分公司' })); ok(r.ok === false, '2b 货主是三家之外的内部单位：拒　' + (r.msg || ''));
  r = await add('o-a', mk(SP, 1, 2.519, { stockOwner: '某外部钢厂' })); ok(r.ok === false, '2c 货主是外部名：拒　' + (r.msg || ''));
  // ③ 越权
  r = await add('o-pj', mk(SP, 1, 2.519, { stockOwner: BB })); ok(r.ok === false, '3a 集采物采写本部货主：拒　' + (r.msg || ''));
  r = await add('o-pj', mk(SP, 1, 2.519, { stockOwner: TR })); ok(r.ok === false, '3b 集采物采写贸易分公司货主：拒　' + (r.msg || ''));
  r = await add('o-pb', mk(SP, 1, 2.519, { stockOwner: JC })); ok(r.ok === false, '3c 本部物采写集采货主：拒　' + (r.msg || ''));
  r = await add('o-pt', mk(SP, 1, 2.519, { stockOwner: JC })); ok(r.ok === false, '3d 贸易分公司物采写集采货主：拒　' + (r.msg || ''));
  r = await add('o-kj', mk(SP, 1, 2.519, { stockOwner: BB })); ok(r.ok === false, '3e 集采库管写本部货主：拒　' + (r.msg || ''));
  r = await add('o-s', mk(SP, 1, 2.519, { stockOwner: TR })); ok(r.ok === false, '3f 业务经理录入库：拒　' + (r.msg || ''));
  r = await add('o-g', mk(SP, 1, 2.519, { stockOwner: TR })); ok(r.ok === false, '3g 客户录入库：拒　' + (r.msg || ''));
  r = await add('o-w', mk(SP, 1, 2.519, { stockOwner: TR })); ok(r.ok === false, '3h 闻喜库录入库：拒　' + (r.msg || ''));
  ok(S.orders.length === nb, '3i 以上被拒的都没落库');
  // ④ 统计按单位
  r = await call('o-a', { action: 'qOwnerStock' });
  const L = (r && r.data && r.data.owners) || [], inW = n2 => (L.find(x => x.name === n2) || {}).inW;
  ok(r.ok !== false && inW(JC) === 40.304 && !inW(TR) && inW(BB) === 5.038, '4a 寄存货统计按单位分开：集采 ' + inW(JC) + '、本部 ' + inW(BB) + '、贸易分公司不在寄存名单 ' + inW(TR) + '（应为 40.304／5.038／空）');
  // ⑤ 旧口径不变
  r = await add('o-pt', mk(SP, 1, 2.519, { manualIn: undefined, stockOwner: TR })); ok(r.ok === false, '5a 旧表单（不带 manualIn）物采录入库：仍拒　' + (r.msg || ''));
  r = await add('o-kt', mk(SP, 1, 2.519, { manualIn: undefined, stockOwner: '' })); ok(r.ok === true, '5b 旧表单库管留空货主（自营）：仍可　' + (r.msg || ''));
  // ⑥ 问327 返修：货主选贸易分公司＝自营，不是寄存
  const selfs = S.orders.filter(o => o.truck && o.mode === 'in' && !o.stockOwner);
  const oT = S.orders.find(o => o._id === (r6 && r6.data && r6.data.id));
  ok(!!oT && oT.mode === 'in' && !oT.stockOwner, '6a 选贸易分公司：stockOwner 为空（自营）');
  const PR = require('../cloudfunctions/api/price.js');
  const prs = PR.expandPrices(S.prices);
  const lc = oT ? PR.lineCost(oT.items[0], oT.date, prs) : {};
  ok(lc.priced === true && lc.price === 3300 - 103, '6b 采购价＝指导价 3300 − 103 ＝ 3197（自营入库现成定价路径）　实得 ' + lc.price);
  const stk = oT ? PR.stockLayers([oT], prs, '2026-10-31') : null;
  const lay = stk && stk.specs && stk.specs[SP] && stk.specs[SP].layers || [];
  ok(lay.length === 1 && lay[0].leftMilli === 5038 && lay[0].leftFen === Math.round(5.038 * 3197 * 100), '6c 进自营 FIFO 成本队列：有这一批 5.038 吨、成本按 3197 元/吨　' + JSON.stringify(lay.map(l => [l.leftMilli, l.leftFen])));
  const nb2 = S.orders.length;
  S.prices = [];
  r = await add('o-a', mk(SP, 1, 2.519, { stockOwner: TR }));
  const oN = S.orders.find(o => o._id === (r && r.data && r.data.id));
  ok(r.ok === true && S.orders.length === nb2 + 1 && !!oN && !oN.stockOwner, '6d 取不到指导价：自营手动录入照常记账（事后只能记）、落自营　' + (r.msg || ''));
  ok(r.ok === true && r.data && r.data.pricePending === true && /待物采录指导价/.test(r.data.msg || '') && /103/.test(r.data.msg || ''), '6d2 返回话带「入库日无指导价，采购价待物采录指导价后自动按指导价−103 算」　' + JSON.stringify(r.data));
  const lcN = oN ? PR.lineCost(oN.items[0], oN.date, PR.expandPrices(S.prices)) : {};
  ok(lcN.priced === false, '6d3 无指导价：lineCost.priced=false（未计价，不编数）');
  const btN = oN ? PR.batchLots([oN], PR.expandPrices(S.prices), { all: true, end: '2026-10-31' }) : null;
  const ltN = btN && btN.specs && btN.specs.length ? (btN.specs.find(x => x.spec === SP) || {}).lots || [] : [];
  ok(ltN.length === 1 && ltN[0].costPending === true && btN.sum.costPending === 1, '6d4 看板货值带待核：该批 costPending=true、顶部待核批数 1　' + JSON.stringify(ltN.map(l => [l.inW, l.costPending])));
  r = await add('o-a', mk(SP, 1, 2.519, { stockOwner: JC })); ok(r.ok === true, '6e 集采寄存不取指导价：照常成功（不受影响）　' + (r.msg || ''));
  // 二轮补1102 项1补：前端——录入半屏成功分支要读 pricePending 的话并 wx.showToast 弹出（submitFlow 回的是 data 层，话在 res.msg）
  const fs = require('fs');
  const SHEET = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/add-tool/sheets/manualin-sheet/index.js'), 'utf8');
  const feOk = src => { const i = src.indexOf("submitFlow('addOrder'"), j = src.indexOf('}).catch(', i); if (i < 0 || j < 0) return false;
    const seg = src.slice(i, j); return /res\.pricePending/.test(seg) && /wx\.showToast\(\{[^}]*title:\s*String\(res\.msg\)/.test(seg) && seg.indexOf('wx.showToast') < seg.indexOf("triggerEvent('done'"); };
  ok(feOk(SHEET), '7a 前端：录入半屏成功分支有 pricePending 时把 res.msg 用 wx.showToast 弹出（在交回 done 之前）');
  const SHEET_X = SHEET.replace(/\n[^\n]*res\.pricePending[^\n]*\n/, '\n');
  ok(SHEET_X !== SHEET && !feOk(SHEET_X), '7b 反证：撤掉成功分支读话弹出那行 → 7a 判据必红');
  ok(!feOk(SHEET.replace('title: String(res.msg)', "title: '已记'")), '7c 反证：弹出但不用服务端的话 → 7a 判据必红');
  console.log(bad ? '\n❌ d5001 有 ' + bad + ' 处不对' + (BUG ? '（--bug 应当红：反证成立）' : '') : '\n✅ d5001 全部通过（' + n + ' 项）');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
