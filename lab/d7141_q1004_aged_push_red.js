// -*- coding: utf-8 -*-
// d7141_red · 问1004 乙13 W5：自营「压库」推送（agedSweep）的收件人与内容按账本收口
//   现红＝坐实缺陷：api/index.js:20578 agedSweep 只滤了 boss 的单位（isFullUnit，空单位老领导也算），库管、物采、运维一律不看单位 →
//     集采分公司、物资贸易总部的物采收到自营规格的压库提醒（规格＋库龄＝自营库存信息）；空单位老领导收到自营规格并带「在库货值（万元）」资金格
//   正确口径：集采、本部的物采不收自营压库；空单位老领导不算公司领导，不收（至少不带货值）；库管库房共用（问487）照收
//   反证：D7141_MUT=1 把 agedSweep 的收件人改成按单位收口（物采只收贸易分公司／空单位以外的自营物采；boss 只收 公司领导／贸易分公司）→ 应转绿
const MUT = Number(process.env.D7141_MUT || 0);
const L = require('./lib_d313x');
const fs = require('fs'), path = require('path');
const ROOTD = path.join(__dirname, '..');
const FA = path.join(ROOTD, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const a = "      if (role === 'boss' && !OU.isFullUnit(u.orgUnit)) return;\n";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "      if (role === 'boss' && ['公司领导', '贸易分公司'].indexOf(String(u.orgUnit || '')) < 0) return;\n      if (role === 'purchase' && ['集采分公司', '物资贸易总部'].indexOf(String(u.orgUnit || '')) >= 0) return;\n"));
}
const path2 = path, vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { agedSweep: agedSweep, apwSweep: apwSweep, runTimerSweeps: typeof runTimerSweeps === "function" ? runTimerSweeps : null };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const H = 3600e3;
function reset(now) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('ub', 'boss', { orgUnit: '某分公司' }), U('tb', 'boss', { orgUnit: '贸易分公司' }), U('s', 'sales'), U('p', 'purchase'), U('a', 'admin'), U('k', 'keeper'), U('g', 'guest')];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
}

const ymd = ago => new Date(Date.now() + 8 * H - ago * 24 * H).toISOString().slice(0, 10);   // 北京日 往前 ago 天
let seq = 0;
const inO = (spec, ago, w, x) => Object.assign({ _id: 'I' + (++seq), code: 'RK' + seq, mode: 'in', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const outO = (spec, ago, w, x) => Object.assign({ _id: 'O' + (++seq), code: 'CK' + seq, mode: 'out', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const SPEC = n => '三级螺纹 ' + n;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
(async () => {
  console.log('\n【d7141_red】问1004 压库推送收件人按账本' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const NOW = Date.parse('2026-10-24T10:00:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('tb', 'boss', { orgUnit: '贸易分公司' }), U('e0', 'boss', { orgUnit: '' }), U('a', 'admin'),
    U('pb', 'purchase', { orgUnit: '贸易分公司' }), U('pj', 'purchase', { orgUnit: '集采分公司' }), U('ph', 'purchase', { orgUnit: '物资贸易总部' }), U('k', 'keeper', { orgUnit: '' }), U('s', 'sales')];
  S.notices = []; S.orders = [{ _id: 'I1', code: 'RK1', mode: 'in', date: ymd(80), items: [{ spec: '三级螺纹 20', weight: 10, price: 3300 }] }]; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
  await T.agedSweep(Date.now());
  const got = id => S.notices.filter(x => x.to === id && x.aiKind === 'aged');
  ok(got('o-b').length === 1 && got('o-tb').length === 1 && got('o-a').length === 1 && got('o-pb').length === 1 && got('o-k').length === 1, '公司领导、贸易领导、运维、自营物采、库管照收（防全空假绿）');
  ok(got('o-pj').length === 0, '集采分公司物采不收自营压库（实收 ' + got('o-pj').length + '）');
  ok(got('o-ph').length === 0, '物资贸易总部物采不收自营压库（实收 ' + got('o-ph').length + '）');
  ok(got('o-e0').length === 0, '空单位老领导不收自营压库（实收 ' + got('o-e0').length + '，带货值格 ' + JSON.stringify((got('o-e0')[0] || {}).cells || []) + '）');
  console.log(fail ? '❌ d7141_red 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ d7141_red 全部通过（' + pass + ' 项）');
  process.exit(fail ? 1 : 0);
})();
