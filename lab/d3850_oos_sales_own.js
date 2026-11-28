// -*- coding: utf-8 -*-
// d3850 · 2026-10-28 隔离审查：缺货信号半屏（qOosSignal／qOosOff）业务经理只看自己名下的吨数和计划号
// 修前：oosGroups 按客户名聚合，吨数是所有业务经理合计，归属取第一张计划、计划号取最早一张——B 看到 A 名下的吨数和 B 的计划号，A 自己有计划却看不到
// 修后：按归属拆开，业务经理视图只累加本人（含 oldOpenid／retiredOpenids，同 ownsSales）名下那部分；领导视图仍是合计；通知发给同客户名下的每位业务经理
const L = require('./lib_d313x');
const { ok } = L;
const path = require('path'), vm = require('vm'), Module = require('module');
const OLD_ROWS = "const rows = mine ? grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean) : grp.custs.slice();";
const OLD_OFF = "const rows = grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean);\n  if (!rows.length) return null;\n  const t3 = m => (Math.max(0, Number(m)) / 1000).toFixed(3);";
const MUTS = {
  viewAll: ['cloudfunctions/api/aiwatch.js', OLD_ROWS, "const rows = mine ? grp.custs.filter(c => c.sales && c.sales === String(openid || '')) : grp.custs.slice();"],
  offAll: ['cloudfunctions/api/aiwatch.js', OLD_OFF, "const rows = grp.custs.filter(c => c.sales && c.sales === String(openid || ''));\n  if (!rows.length) return null;\n  const t3 = m => (Math.max(0, Number(m)) / 1000).toFixed(3);"],
  partOff: ['cloudfunctions/api/aiwatch.js', "const o = String(p.salesOpenid || '');\n      if (o) {", "const o = String(p.salesOpenid || '');\n      if (false) {"],
  idsOnly: ['cloudfunctions/api/index.js', 'AIW.oosView(g, me.role, ownSalesIds(me), avail)', 'AIW.oosView(g, me.role, me._openid, avail)'],
  offIdsOnly: ['cloudfunctions/api/index.js', 'AIW.offView(g, ownSalesIds(who), avail', 'AIW.offView(g, who._openid, avail'],
  shortTotal: ['cloudfunctions/api/index.js', 'short: avail !== null && avail < myNeed', 'short: avail !== null && avail < g.milli'],
  gapTotal: ['cloudfunctions/api/index.js', "myCells = avail === null ? [] : AIW.oosCells(mine - Math.max(0, avail), (ownPx[o] && ownPx[o][g.key]) || 0);", "myCells = cells;"],
  pxAll: ['cloudfunctions/api/index.js', "(ownPx[o] && ownPx[o][g.key]) || 0);", "lastPx[g.key] || 0);"],
  toFirst: ['cloudfunctions/api/index.js', "g.custs.forEach(function (c) { Object.keys(c.parts || {}).forEach(function (oid) { const cur = alias[oid] || oid; mineBy[cur] = (mineBy[cur] || 0) + ((c.parts[oid] && c.parts[oid].milli) || 0); if (to.indexOf(cur) < 0) to.push(cur); }); });   // 2026-10-28 隔离审查：同一客户名下每位业务经理各收一条（原只给第一张计划的归属）", "g.custs.forEach(function (c) { if (c.sales && to.indexOf(c.sales) < 0) to.push(c.sales); });"]
};
L.mutate(MUTS);
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';
function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { oosSweep: oosSweep, oosOffSweep: oosOffSweep };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
(async () => {
  console.log('\n【d3850】缺货信号半屏：业务经理只看本人名下');
  const NOW = Date.parse('2026-10-28T09:30:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  const call = (who, ev) => { as(who); return api.main(ev); };
  const day = '2026-10-28';
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  // C 换过微信：_openid 现为 o-sc，老单记的是 o-sc-old
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('sa', 'sales'), U('sb', 'sales'), U('sc', 'sales', { oldOpenid: 'o-sc-old' }), U('p', 'purchase'), U('a', 'admin'), U('k', 'keeper')];
  const inq = (id, cust, sales, tons, hm) => ({ _id: id, schemeCode: 'JH-' + id, status: 'pending', rev: 1, orgUnit: '', customerName: cust, salesOpenid: sales,
    rows: [{ spec: '三级螺纹 25', weight: tons }], createTime: day + 'T' + hm + ':00+08:00', stCode: 'pending_approval', stAt: day + 'T' + hm + ':00+08:00' });
  S.plans = [inq('P1B', 'FAKE_甲公司', 'o-sb', 30, '09:00'), inq('P2A', 'FAKE_甲公司', 'o-sa', 5, '09:20'),
    inq('P3B', 'FAKE_乙公司', 'o-sb', 10, '09:05'), inq('P4C', 'FAKE_乙公司', 'o-sc-old', 4, '09:10')];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
  await T.oosSweep(Date.now());
  const sig = S.notices.find(x => x.aiKind === 'oos');
  const ref = sig && sig.aiRef;
  ok(!!ref, '先扫出缺货信号（' + ref + '）');
  const row = (v, n) => (v && v.rows || []).find(x => x.name === n);

  const vb = (await call('o-sb', { action: 'qOosSignal', ref })).data;
  ok(row(vb, 'FAKE_甲公司') && row(vb, 'FAKE_甲公司').tons === '30.000' && row(vb, 'FAKE_甲公司').code === 'JH-P1B', 'B 看甲：30.000 吨、计划号 JH-P1B（' + JSON.stringify(row(vb, 'FAKE_甲公司')) + '）');
  ok(row(vb, 'FAKE_乙公司') && row(vb, 'FAKE_乙公司').tons === '10.000' && row(vb, 'FAKE_乙公司').code === 'JH-P3B', 'B 看乙：10.000 吨、计划号 JH-P3B');
  ok(vb.n === 2 && vb.tons === '40.000', 'B 合计 2 家、40.000 吨，不含 A、C 名下（' + vb.n + ',' + vb.tons + '）');

  const va = (await call('o-sa', { action: 'qOosSignal', ref })).data;
  ok(row(va, 'FAKE_甲公司') && row(va, 'FAKE_甲公司').tons === '5.000' && row(va, 'FAKE_甲公司').code === 'JH-P2A', 'A 看甲：5.000 吨、计划号 JH-P2A（' + JSON.stringify(row(va, 'FAKE_甲公司')) + '）');
  ok(va.n === 1 && va.tons === '5.000' && !row(va, 'FAKE_乙公司'), 'A 只 1 家、5.000 吨，看不到乙');

  const vc = (await call('o-sc', { action: 'qOosSignal', ref })).data;
  ok(row(vc, 'FAKE_乙公司') && row(vc, 'FAKE_乙公司').tons === '4.000' && row(vc, 'FAKE_乙公司').code === 'JH-P4C' && vc.n === 1, '换绑 C（计划记 oldOpenid）看乙：4.000 吨、计划号 JH-P4C（' + JSON.stringify(vc && vc.rows) + '）');

  for (const w of ['o-b', 'o-a', 'o-p']) {
    const v = (await call(w, { action: 'qOosSignal', ref })).data;
    ok(v && row(v, 'FAKE_甲公司') && row(v, 'FAKE_甲公司').tons === '35.000' && row(v, 'FAKE_乙公司').tons === '14.000' && v.tons === '49.000', w + ' 领导／运维／物采看合计：甲 35.000、乙 14.000、共 49.000（' + JSON.stringify(v && v.tons) + '）');
  }

  const toOf = w => S.notices.filter(x => x.to === w && x.aiKind === 'oos').length;
  ok(toOf('o-sa') === 1 && toOf('o-sb') === 1 && toOf('o-sc') === 1 && toOf('o-sc-old') === 0, '通知：同客户名下 A、B 各收一条，乙公司第二位归属 C 也收一条，且换绑的 C 新旧 openid 归并成当前 o-sc 一条、旧 openid 不再发（问250／155-01-c）');
  ok(toOf('o-sa') === 1, 'A 虽然不是甲公司最早一张计划的归属，也收到通知');
  // 155-01-a：「缺」按收件人本人吨数判——结存 10 吨时 A（5 吨）、C（4 吨）不缺，B（40 吨）、物采（合计 49 吨）缺
  S.notices = []; S.reqResults = []; stub.__clearSent();
  S.orders = [{ _id: 'IN1', code: 'RK-IN1', mode: 'in', voided: false, date: '2026-10-20', createTime: day + 'T08:00:00+08:00', items: [{ spec: '三级螺纹 25', weight: 10, pieces: 1, settled: true }] }];
  await T.oosSweep(Date.now());
  const shortOf = w => { const n = S.notices.find(x => x.to === w && x.aiKind === 'oos'); return n ? n.short : undefined; };
  ok(shortOf('o-sa') === false && shortOf('o-sc') === false && shortOf('o-sb') === true && shortOf('o-p') === true,
    '缺口标记按本人吨数判：A、C 不缺，B、物采缺（' + JSON.stringify(['o-sa', 'o-sc', 'o-sb', 'o-p'].map(shortOf)) + '）');
  S.orders = [];
  ok(S.notices.filter(x => x.aiKind === 'oos' && x.to === 'o-sa').every(x => !JSON.stringify(x).includes('FAKE_乙公司') && !JSON.stringify(x).includes('P1B')), 'A 的通知里没有别人名下客户或计划号');

  // 解除半屏：offView 同口径
  const grp = require('../cloudfunctions/api/aiwatch.js');
  const gs = grp.oosGroups(S.plans, day, s => s);
  const ob = grp.offView(gs[0], ['o-sb'], 99000, 0), oa = grp.offView(gs[0], ['o-sa'], 99000, 0), oc = grp.offView(gs[0], ['o-sc', 'o-sc-old'], 99000, 0);
  ok(ob && ob.rows.map(r => r.name + r.tons + r.code).join() === 'FAKE_甲公司30.000JH-P1B,FAKE_乙公司10.000JH-P3B' && ob.n === 2, 'offView：B 只含自己（30／10，计划号为 B 的）');
  ok(oa && oa.n === 1 && oa.rows[0].tons === '5.000' && oa.rows[0].code === 'JH-P2A', 'offView：A 5.000、JH-P2A');
  ok(oc && oc.rows.length === 1 && oc.rows[0].tons === '4.000' && oc.rows[0].code === 'JH-P4C', 'offView：换绑 C 认 oldOpenid');
  ok(grp.offView(gs[0], ['o-sx'], 1, 0) === null, 'offView：与此无关的业务经理拿不到');
  // 缺口数字（规格层面）不变：群合计仍是 49 吨
  ok(gs[0].milli === 49000, '规格层面合计不变：49.000 吨');
  ok(/AIW\.offView\(g, ownSalesIds\(who\), avail/.test(L.src(API)) && /let who = me;[\s\S]{0,400}who = \{ _openid: px\.salesOpenid \}/.test(L.src(API)), 'qOosOff 把 ownSalesIds（含换绑）传给 offView；运维代看时 who 是被代的业务经理，不是运维自己');
  // 通知金额格：业务经理的通知只按本人名下吨数、本人订单售价算；物采合计不变
  {
    S.notices = []; S.reqResults = []; stub.__clearSent();
    const sp = '三级螺纹 32';
    const inq2 = (id, cust, sales, tons, hm) => ({ _id: id, schemeCode: 'JH-' + id, status: 'pending', rev: 1, orgUnit: '', customerName: cust, salesOpenid: sales,
      rows: [{ spec: sp, weight: tons }], createTime: day + 'T' + hm + ':00+08:00', stCode: 'pending_approval', stAt: day + 'T' + hm + ':00+08:00' });
    S.plans = [inq2('Q1A', 'FAKE_丙公司', 'o-sa', 6, '09:00'), inq2('Q2B', 'FAKE_丁公司', 'o-sb', 20, '09:05'), inq2('Q3N', 'FAKE_丁公司', '', 30, '09:10')];
    S.orders = [{ _id: 'oq1', code: 'TH-Q1', mode: 'out', voided: false, date: day, salesOpenid: 'o-sb', party: 'FAKE_丁公司', customerName: 'FAKE_丁公司', totalWeight: 1, items: [{ spec: sp, weight: 1, salePrice: 4444, saleAmount: 4444 }], wenxiBills: [], logs: [] }];
    await T.oosSweep(Date.now());
    const nt = w => S.notices.filter(x => x.to === w && x.aiKind === 'oos');
    const cellsOf = w => JSON.stringify((nt(w)[0] || {}).cells || []);
    const tonOf = w => ((((nt(w)[0] || {}).cells || [])[0]) || {}).v;
    const hasAmt = w => (((nt(w)[0] || {}).cells) || []).some(c => /金额/.test(c.k));
    ok(nt('o-sa').length === 1 && nt('o-sb').length === 1 && nt('o-p').length === 1, '新规格：A、B、物采各收一条');
    ok(tonOf('o-sa') === '6.000' && cellsOf('o-sa').indexOf('56.000') < 0, 'A 的缺口只按本人 6 吨算，不含 56 吨（' + cellsOf('o-sa') + '）');
    ok(!hasAmt('o-sa') && cellsOf('o-sa').indexOf('2.667') < 0 && cellsOf('o-sa').indexOf('24.886') < 0, 'A 本人没有售价，不出金额格，也不借 B 的 4444（' + cellsOf('o-sa') + '）');
    ok(tonOf('o-sb') === '20.000' && hasAmt('o-sb'), 'B 按本人 20 吨算，金额用本人 4444（' + cellsOf('o-sb') + '）');
    ok(JSON.stringify(((nt('o-sb')[0] || {}).cells || []).filter(c => /金额/.test(c.k))) === JSON.stringify([{ k: '缺口金额（万元）', v: (20000 * 4444 * 100 / 1000 / 1e6).toFixed(3) }]), 'B 金额＝20 吨 × 4444 元');
    ok(tonOf('o-p') === '56.000' && hasAmt('o-p'), '物采通知仍是合计 56 吨并带金额（' + cellsOf('o-p') + '）');
  }
  L.done(__filename, MUTS);
})();
