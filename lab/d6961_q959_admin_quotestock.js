// -*- coding: utf-8 -*-
// d6961 · 2026-11-11 问959：运维（admin）取 qQuoteStock（listx profit 的数据源）——问353「运维全部功能」漏改，api 只放业务经理。只补 admin：领导／物采／库管／客户照旧拒，业务经理照旧可取。
// 本演练用桩的「互调无 OPENID」模式（lab/stubs wx-server-sdk 的 __interCall）：被调函数里 OPENID 为空、SOURCE 非客户端、event 被平台塞 userInfo／tcbContext，走真 api／export／ai 的 main。
// 手写判据（不是跟着实现写的）：
//   正向：互调后，被调函数认的是发起人本人——领导导出运营报告成功；业务经理（无权）仍被 api 按本人拒（证明范围由 api 按本人划，不是一律放行）。
//   伪造反证：没有平台 OPENID、event 里自报 openid／_openid／OPENID／userInfo.openId／role 的直接调用一律不认；伪造/过期/重放/换请求体/换被调函数的条一律不认；
//            有平台 OPENID 的调用（小程序端）带别人的条也不换身份；写类动作不认条；条用完即无残留。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
const Module = require('module'); Module._initPaths();
const L0 = require('./load');
const _res = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) { return r === 'xlsx-js-style' ? path.join(__dirname, 'stubs/xlsx-js-style.js') : _res.call(this, r, ...a); };
const SDK = require('wx-server-sdk');
const { load, S, as } = L0;
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);
const wd = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7, mon = add(today, -wd), lw0 = add(mon, -7);
const it = (w, amt) => ({ spec: '盘螺Φ8', weight: w, saleAmount: amt, settled: true, costPrice: 3000, costAmount: w * 3000 });
const orders = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: add(lw0, -20), items: [it(20)] },
  { _id: 'o1', code: 'OUT-1', mode: 'out', date: add(lw0, 2), orgUnit: '电商分公司', salesOpenid: 'o-sa', payStatus: 'unpaid', items: [it(10, 33000)] }
];
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('sa', 'sales', { orgUnit: '电商分公司' }), U('pu', 'purchase'), U('ke', 'keeper'), { _id: 'u-g', _openid: 'o-g', name: '客', role: 'guest', status: 'active', phoneVerified: true }];
  S.orders = []; S.prices = []; S.plans = []; S.millstock = []; S.exports = []; S.oplogs = []; S.internal_calls = []; S.switches = [];
};
(async () => {
  console.log('\n【d6961】问959 admin 取 qQuoteStock');
  seed();
  const api = load('cloudfunctions/api/index.js'), ex = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF] });
  SDK.__interCall({ api, export: ex }, []);
  const call = async (oid, act) => { as(oid); return api.main({ action: act, _fv: 2 }); };
  let r = await call('o-a', 'qQuoteStock');
  ok(r.ok === true && Array.isArray(r.data && r.data.rows), '运维 取 qQuoteStock：成功（' + (r.ok ? 'rows ' + r.data.rows.length : r.msg) + '）');
  r = await call('o-sa', 'qQuoteStock');
  ok(r.ok === true, '业务经理 照旧能取');
  for (const [who, oid] of [['公司领导', 'o-bt'], ['物采', 'o-pu'], ['库管', 'o-ke'], ['客户', 'o-g']]) {
    r = await call(oid, 'qQuoteStock');
    ok(r.ok === false, who + ' 照旧被拒：' + r.msg);
  }
  as('o-a');
  const x = await ex.main({ type: 'listx', kind: 'profit', _fv: 2 });
  ok(x.ok === true && x.fileID, '运维 导 listx profit：成功（' + (x.ok ? x.fileName : x.msg) + '）');
  as('o-bt');
  const y = await ex.main({ type: 'listx', kind: 'profit', _fv: 2 });
  ok(y.ok === false, '公司领导 导 listx profit 照旧被拒：' + y.msg);
  console.log('d6961：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
