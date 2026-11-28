// -*- coding: utf-8 -*-
// d7143_red · 问1004 乙13 W5：集采、本部单据的会签／超时升级／知会名单（bossSigners，api/index.js:1551；调用点 :5923 改单作废、:12086／:12136 超时、:16218）按账本收口
//   现红＝坐实缺陷：top 名单用 OU.isFullUnit → 贸易分公司领导（无 bookAll）、空单位老领导、杨晓锋档（集采计划不到他）被列进集采单据的会签人与推送对象
//   正确口径：集采单据的会签人＝集采领导＋公司领导单位领导（杨晓锋档只对本部）；贸易领导、空领不列入
//   反证：D7143_MUT=1 把 top 圈人改成「公司领导单位 + bookAll 且 planUnits 含该单位」→ 应转绿
const MUT = Number(process.env.D7143_MUT || 0);
const L = require('./lib_d313x');
const fs = require('fs'), path = require('path');
const ROOTD = path.join(__dirname, '..');
const FA = path.join(ROOTD, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const a = "const top = all.filter(u => OU.isFullUnit(u.orgUnit));";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "const top = all.filter(u => u.orgUnit === '公司领导' || (u.bookAll === true && (u.planUnits || []).indexOf(unit) >= 0));"));
}
const path2 = path, vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { agedSweep: agedSweep, bossSigners: bossSigners, apwSweep: apwSweep, runTimerSweeps: typeof runTimerSweeps === "function" ? runTimerSweeps : null };\n';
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
  console.log('\n【d7143_red】问1004 会签名单 bossSigners 按账本' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const NOW = Date.parse('2026-10-24T10:00:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('tb', 'boss', { orgUnit: '贸易分公司' }), U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('e0', 'boss', { orgUnit: '' }), U('bj', 'boss', { orgUnit: '集采分公司' })];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
  const J = '集采分公司', Hh = '物资贸易总部';
  const rj = (await T.bossSigners('', J)).map(x => x.openid).sort(), rh = (await T.bossSigners('', Hh)).map(x => x.openid).sort();
  ok(rj.indexOf('o-b') >= 0 && rh.indexOf('o-b') >= 0, '公司领导是两家单据的会签人（防全空假绿）');
  ok(rj.indexOf('o-tb') < 0 && rh.indexOf('o-tb') < 0, '贸易分公司领导（无 bookAll）不是集采、本部单据会签人（集 ' + rj.join(',') + '｜本 ' + rh.join(',') + '）');
  ok(rj.indexOf('o-e0') < 0 && rh.indexOf('o-e0') < 0, '空单位老领导不是集采、本部单据会签人');
  ok(rj.indexOf('o-yx') < 0, '杨晓锋档不是集采单据会签人（planUnits 不含集采）');
  ok(rh.indexOf('o-yx') >= 0, '杨晓锋档是本部单据会签人（planUnits 含本部，防全拒假绿）');
  console.log(fail ? '❌ d7143_red 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ d7143_red 全部通过（' + pass + ' 项）');
  process.exit(fail ? 1 : 0);
})();
