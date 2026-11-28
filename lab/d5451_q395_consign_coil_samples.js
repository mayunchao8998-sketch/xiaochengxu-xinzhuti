// -*- coding: utf-8 -*-
// d5451 · 问395 F393 H6（K03／K21）：寄存货（集采分公司货主）盘螺两个样本
//   样本一：闻喜库过磅吨≠计划吨 → 出库单不报「与计划不符」、库管确认不弹比计划多拉／少拉；同条件的螺纹件数差照旧报（对照）
//   样本二：出库吨多于入库吨超 1% → 结存不显示负数（归 0），超出的吨进每日自检的「盘螺磅差」（对账差异，寄存池、带货主）；1% 内归 0 但不记磅差
//   反证：--bug 撤修（读取侧还原成盘螺也比；磅差不单列）→ 必须有断言变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5451_q395_consign_coil_samples.js [--bug]
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const BUG = process.argv.indexOf('--bug') >= 0;
const API = 'cloudfunctions/api/index.js';
const JC = '集采分公司', TR = '贸易分公司';
const COIL = '盘螺Φ6', REB = 'Φ16×9000';
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const resetAll = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__throwOn = null; S.__throwNth = null; S.__sent = []; S.__missing = []; };
(async () => {
  console.log('\n【d5451】寄存货盘螺两个样本' + (BUG ? '（--bug 撤修）' : ''));
  // --bug 撤修：样本一用撤掉盘螺豁免的读取侧判定，样本二用撤掉「出多于入归 0／磅差单列」的 speckey（先塞进 require 缓存再装 api）
  const fs = require('fs'), vm = require('vm');
  const mutate = (file, pairs) => { let t = fs.readFileSync(file, 'utf8'); pairs.forEach(pr => { if (t.indexOf(pr[0]) < 0) throw new Error('撤修锚点没找到：' + pr[0]); t = t.replace(pr[0], pr[1]); }); const m = { exports: {} }; vm.runInNewContext(t, { module: m, exports: m.exports, require }); return m.exports; };
  let WBM = require('../shared/wbmismatch.js');
  if (BUG) {
    WBM = mutate(path.join(__dirname, '../shared/wbmismatch.js'), [['function isCoilRow(r) {', 'function isCoilRow(r) { return false; }\nfunction isCoilRowX(r) {']]);
    const skPath = require.resolve('../cloudfunctions/api/speckey.js');
    const sk = mutate(skPath, [['if (isCoil(spec) && net < 0) return 0;', ''], ['if (!isCoil(spec) || !(net < 0) || coilDone(spec, i, net)) return 0;', 'return 0;']]);
    require.cache[skPath] = { id: skPath, filename: skPath, loaded: true, exports: sk, children: [], paths: [] };
  }
  const api = load(API, { replace: BUG ? [
    { from: "const planW = PRICE.r3((order.items || []).filter(function (it) { return !isCoilRow(it); })", to: "const planW = PRICE.r3((order.items || []).filter(function (it) { return true; })" },
    { from: "const newWNoCoil = PRICE.r3((folded.items || []).filter(function (it) { return !isCoilRow(it); })", to: "const newWNoCoil = PRICE.r3((folded.items || []).filter(function (it) { return true; })" }
  ] : [] });
  const call = (w, ev) => { as(w); return api.main(ev); };

  console.log('— 样本一：过磅≠计划');
  const run = async (spec, planW, realW, planPcs, realPcs) => {
    resetAll();
    S.users = [U('sj', 'sales', { orgUnit: JC }), U('bj', 'boss', { orgUnit: JC }), U('kj', 'keeper', { orgUnit: JC }), U('w', 'wenxi', { orgUnit: TR }), U('a', 'admin', { orgUnit: '公司领导' })];
    S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, stockOwner: JC, orgUnit: JC, items: [{ spec, weight: 100, pieces: 0 }], totalWeight: 100 }];
    S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
    // 2026-11-07 问698：集采客户归属业务经理（问597）、提计划须填单价（planPriceMsg），夹具补齐；断言不动
    S.cust_books = [{ _id: 'cb_d5451', ownerUnit: JC, customerKey: '演练客户', customerName: '演练客户', limitFen: 1e9, mgrOpenid: 'o-sj' }];
    S.cust_pays = [{ _id: 'cp_d5451', ownerUnit: JC, customerKey: '演练客户', customerName: '演练客户', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5451' }];
    let r = await call('o-sj', { action: 'submitPlan', payTerm: 'cash', stockOwner: JC, salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', truckNo: '晋A23456', driver: '张三', driverPhone: '13800000000',
      rows: [{ cat: spec === COIL ? '盘螺' : '螺纹钢', spec, weight: planW, pieces: planPcs, quotePrice: 3300 }] });
    if (!r.ok) return { err: 'submit ' + r.msg };
    const pid = String(r.data.id);
    r = await call('o-bj', { action: 'reviewPlan', id: pid, pass: true });
    if (!r.ok) return { err: 'review ' + r.msg };
    const o = S.orders.find(x => x.mode === 'out');
    if (!o) return { err: '没出库单' };
    await call('o-kj', { action: 'markPlanExported', id: String(o._id), ids: [String(o._id)] });
    r = await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: String(o._id), truck: o.truck || '晋A23456', pieces: spec === COIL ? [] : [{ spec, pieces: realPcs }], weights: [{ spec, weight: realW }], _fv: 2 }, FILES));
    const up = r.ok;
    r = await call('o-kj', { action: 'keeperConfirmBill', id: String(o._id), rows: [{ spec, weight: realW, pieces: realPcs }] });
    const cur = S.orders.find(x => x._id === o._id);
    const q = await call('o-bj', { action: 'qOrder', id: String(o._id) });
    return { up, confirm: r.ok, confirmMsg: r.msg, owner: cur.stockOwner, alerts: (cur.actualAlerts || []).slice(), bills: cur.wenxiBills, q, sent: JSON.stringify(S.__sent || []), cur: cur };
  };
  const c = await run(COIL, 10, 9.4, 0, 0);
  ok(!c.err && c.owner === JC, '1a 集采寄存盘螺出库单走通到库管确认（货主＝集采）　' + (c.err || c.confirmMsg || ''));
  ok(!c.err && c.up === true, '1b 闻喜库上传过磅 9.400 吨（计划 10.000 吨）收下');
  const WBM0 = WBM;
  // 闻喜库上传那一段冻结，照旧存 mismatch:true、发「实发与计划不符」待核实通知（自营同样）；读取侧统一判定才是显示口径
  ok(!c.err && (c.alerts || []).length === 0 && WBM0.orderHasRealMismatch(c.cur) === false, '1c 盘螺吨差：库管确认不记「比计划多拉／少拉」；读取侧判定（orderHasRealMismatch）无真不符（alerts=' + JSON.stringify(c.alerts) + '，库里原标记=' + JSON.stringify((c.cur.wenxiBills || c.cur.warehouseBills || []).map(b => b.mismatch)) + '）');
  const rb = await run(REB, 10, 11, 5, 4);
  ok(!rb.err && rb.owner === JC, '1d 对照：集采寄存螺纹出库单同样走通　' + (rb.err || rb.confirmMsg || ''));
  ok(!rb.err && ((rb.alerts || []).length > 0 || /不符|多拉|少拉|不一致/.test(rb.sent) || (rb.bills || []).some(b => b.mismatch === true)), '1e 对照：螺纹吨／件数差照旧留痕（盘螺豁免没有放宽到螺纹）　alerts=' + JSON.stringify(rb.alerts));
  // 读取侧判定本体
  const realCoil = WBM.realDiffs([{ spec: COIL, pieces: 3, weight: 9.4 }], [{ spec: COIL, pieces: 0, weight: 10 }], 'bill').length;
  const realReb = WBM.realDiffs([{ spec: REB, pieces: 4 }], [{ spec: REB, pieces: 5 }], 'bill').length;
  ok(realCoil === 0 && realReb === 1, '1f 读取侧判定：盘螺行不比（0 处）、螺纹件数差 1 处');
  const src = fs.readFileSync(path.join(__dirname, '../shared/wbmismatch.js'), 'utf8').replace('function isCoilRow(r) {', 'function isCoilRow(r) { return false; }\nfunction isCoilRowX(r) {');
  const m2 = { exports: {} }; vm.runInNewContext(src, { module: m2, exports: m2.exports });
  const wcoil = m2.exports.realDiffs([{ spec: COIL, pieces: 3, weight: 9.4 }], [{ spec: COIL, pieces: 0, weight: 10 }], 'bill').length;
  ok(wcoil > 0, '1g 反证：撤掉盘螺豁免（isCoilRow 恒假），同一份数据会被报成不符（' + wcoil + ' 处）——1f 的 0 处靠这个豁免');
  ok(WBM.orderHasRealMismatch(rb.cur) === true, '1h 对照：螺纹件数差的出库单读取侧判为真不符');

  console.log('— 样本二：出多于入超 1‰ 进对账差异（寄存池）');
  resetAll();
  const NOW = Date.parse('2026-10-26T03:10:00+08:00'), H = 3600e3, D = '2026-10-25';
  const ord = (code, mode, date, spec, w, extra) => Object.assign({ _id: code, code, mode, date, voided: false, stockOwner: JC, orgUnit: JC, items: [{ spec, weight: w, pieces: 0 }], totalWeight: w, createTime: new Date(NOW - 30 * H) }, extra || {});
  const done = { wxStatus: 'done', wbConfirmed: true };   // 集采寄存出库：闻喜库填完才算出库（问363）
  S.users = [U('a', 'admin', { orgUnit: '物资贸易总部', company: '山西建投物资贸易有限公司' })];
  S.orders = [ord('JC-RK-A', 'in', '2026-10-20', 'Φ10盘螺', 35.44), ord('JC-CK-A', 'out', D, 'Φ10盘螺', 15.83, done), ord('JC-CK-B', 'out', D, 'Φ10盘螺', 19.97, done),
    ord('JC-RK-B', 'in', '2026-10-20', 'Φ8盘螺', 35.44), ord('JC-CK-C', 'out', D, 'Φ8盘螺', 35.46, done)];
  S.inv_selfcheck = [];
  as(''); await api.main({ Type: 'Timer', now: NOW });
  const rec = (S.inv_selfcheck || []).find(x => x._id === D) || {};
  const pd = (rec.pound || []).filter(x => x.spec === 'Φ10盘螺');
  ok(pd.length === 1 && pd[0].weight === 0.36 && pd[0].owner === JC && pd[0].pool && pd[0].pool !== 'self', '2a 集采寄存盘螺出 35.80 入 35.44（超 10.16‰）：每日自检 pound 有一条 Φ10 磅差 0.360 吨，寄存池、货主＝集采　' + JSON.stringify(rec.pound));
  ok(pd[0] && pd[0].codes.slice().sort().join() === 'JC-CK-A,JC-CK-B', '2b 磅差带涉及出库单号 JC-CK-A、JC-CK-B　' + JSON.stringify(pd[0] && pd[0].codes));
  ok(!(rec.pound || []).some(x => x.spec === 'Φ8盘螺'), '2c 出 35.46 入 35.44（0.56‰，1‰ 内；问973 前为出 35.50＝1.7‰ 在 1% 内）：结存归 0，但不记磅差');
  ok(rec.pools && rec.pools.consign1 && rec.pools.consign1.diff === 0, '2d 集采池账差 0（磅差不冒充账差）　' + JSON.stringify(rec.pools && Object.keys(rec.pools)));
  as('o-a');
  const own = await api.main({ action: 'qOwnerStock', owner: JC });
  const rows = (own.data && (own.data.specs || own.data.list || own.data.rows)) || [];
  const r10 = rows.find(x => x.spec === 'Φ10盘螺' || x._id === 'Φ10盘螺');
  ok(own.ok && (!r10 || Number(r10.left !== undefined ? r10.left : r10.weight) >= 0), '2e 集采寄存结存页：盘螺 Φ10 不显示负数　' + JSON.stringify(r10 || own.msg || '').slice(0, 120));
  console.log(bad ? '\n❌ d5451 有 ' + bad + ' 项红' : '\n✅ d5451 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d5451 异常', e); process.exit(2); });
