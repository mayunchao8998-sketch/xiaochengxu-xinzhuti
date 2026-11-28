'use strict';
// -*- coding: utf-8 -*-
// d5626 · 问452 补漏二：单位寄存 scopeJob 物采按本单位收窄——集采、本部物采只看本单位入库任务；其他物采只看本单位及授权读单位；库管、运维照旧
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   判据：三家各岗＋运维交叉调 qUnitStockDoc（逐张三家入库任务）、qUnitStockJobs（列表）、checkUnitIn（别家任务）——
//         物采只见本单位；集采、本部库管只见本单位；自营库管、贸易分公司领导、运维三家都见（防拦多）；业务经理只见本人提的（此处都不是本人提的）
//   反证（必须变红）：D5626_MUT=0 把 scopeJob 物采分支改回只核方向和单位合法
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5626_q452b_unitjob_purchase.js
const F = require('./q452_fixture');
const { L, S, H, J, reset, ok, finish, call } = F;
const MUTS = [
  ['M0 scopeJob 物采不核本单位', "if(j.direction!=='in'||!validUnit(j.unit))fail(NOPE);const pu=(me.orgUnit==='集采分公司'||me.orgUnit==='物资贸易总部')?me.orgUnit:'';if(pu?pu!==j.unit:(j.unit==='集采分公司'||j.unit==='物资贸易总部')&&!d.authorizedUnits(me,'read').includes(j.unit))fail(NOPE);}", "if(j.direction!=='in'||!validUnit(j.unit))fail(NOPE);}"]
];
const MI = process.env.D5626_MUT ? Number(process.env.D5626_MUT) : -1;
// 反证只在内存里换：把改过的 unitstock.js 编译后预先放进 require 缓存（不写盘），api 与 unitstock_runtime 都会拿到这一份
if (MI >= 0) {
  const path = require('path'), fs = require('fs'), Module = require('module');
  const file = path.join(__dirname, '..', 'cloudfunctions/api/unitstock.js');
  const src = fs.readFileSync(file, 'utf8');
  if (src.indexOf(MUTS[MI][1]) < 0) throw new Error('反证锚点找不到：' + MUTS[MI][0]);
  const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.split(MUTS[MI][1]).join(MUTS[MI][2]), file); m.loaded = true;
  require.cache[file] = m;
}
const api = L.load('cloudfunctions/api/index.js');
const T = '贸易分公司', UN = [T, J, H], TAG = ['S', 'J', 'H'], CN = { [T]: '自营', [J]: '集采', [H]: '本部' };
// 期望：每人能看的三张（自营／集采／本部）
//   2026-11-15 问1081-45-03：按授权提交重钉——问1018 补（56cea3328）＋问1004-116～-122（e0244f432）＋问1025／问1026（b8ac85948，审核裁 11-13，
//   twobooks.js「贸易分公司运营自营＋本部两本账、集采一律不给」）：贸易分公司的物采、库管、领导在本部账拿到自营同岗权限，集采一律不给。
//   新放行格子逐条点名在 OPEN_ALLOWED（角色＋接口＋账本），实测集合须恰好相等；集采列在贸易分公司三岗上固定为 n，其余单位不因此放行。
const EXP = { 'o-a': 'YYY', 'o-sb': 'nnn', 'o-pb': 'YnY', 'o-kb': 'YnY', 'o-bb': 'YnY',
  'o-sj': 'nnn', 'o-pj': 'nYn', 'o-kj': 'nYn', 'o-bj': 'nYn',
  'o-sh': 'nnn', 'o-ph': 'nnY', 'o-kh': 'nnY', 'o-bh': 'nnY' };
const OPEN_ALLOWED = ['o-bb|qUnitStockDoc|本部', 'o-bb|qUnitStockJobs|本部', 'o-kb|qUnitStockDoc|本部', 'o-kb|qUnitStockJobs|本部',
  'o-pb|checkUnitIn|本部', 'o-pb|qUnitStockDoc|本部', 'o-pb|qUnitStockJobs|本部'];
const openSeen = [];
let seq = 0; const rid = () => 'rq-d5626-' + String(++seq).padStart(8, '0');
(async () => {
  console.log('\n【d5626】问452 补漏二 单位寄存物采按本单位' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  S.unit_stock_jobs = UN.map((u, i) => ({ _id: 'usj_00' + i, code: 'DW-RK-' + TAG[i], unit: u, orgUnit: u, direction: 'in', status: 'purchase_check', rows: [{ spec: 'Φ20×12000', pieces: 0, weight: 1 }], createdBy: 'o-x', rev: 1, logs: [] }));
  for (const u of S.users) {
    const who = u._openid, want = EXP[who];
    const docs = [];
    for (const j of S.unit_stock_jobs) { const r = await call(api, who, { action: 'qUnitStockDoc', id: j._id }); docs.push(r && r.ok === true ? 'Y' : 'n'); }
    docs.forEach((d, i) => { if (d === 'Y' && who !== 'o-a' && UN[i] !== u.orgUnit) openSeen.push(who + '|qUnitStockDoc|' + CN[UN[i]]); });
    ok(docs.join('') === want, who + '（' + u.role + '·' + (u.orgUnit || '无单位') + '）凭单号看 自营/集采/本部 入库任务 ＝ ' + want + (docs.join('') === want ? '' : '　实得 ' + docs.join('')));
    const l = await call(api, who, { action: 'qUnitStockJobs' });
    const got = UN.map((x, i) => l && l.ok === true && (l.data.rows || []).some(r => r.code === 'DW-RK-' + TAG[i]) ? 'Y' : 'n').join('');
    got.split('').forEach((d, i) => { if (d === 'Y' && who !== 'o-a' && UN[i] !== u.orgUnit) openSeen.push(who + '|qUnitStockJobs|' + CN[UN[i]]); });
    ok(l && l.ok === true && got === want, who + ' 列表 ＝ ' + want + (got === want ? '' : '　实得 ' + got + ' ' + ((l && l.msg) || '')));
  }
  // 物采对别家入库任务做采购核对：拒；对本家：放行（防拦多）
  for (const [who, mine] of [['o-pb', 0], ['o-pj', 1], ['o-ph', 2]]) {
    for (let i = 0; i < 3; i++) {
      const j = S.unit_stock_jobs[i]; j.status = 'purchase_check'; j.rev = 1; j.logs = [];   // 每次核对前还原，上一个放行不影响下一个格子
      const r = await call(api, who, { action: 'checkUnitIn', id: j._id, rev: j.rev, reqId: rid() });
      if (i !== mine && r && r.ok === true) openSeen.push(who + '|checkUnitIn|' + CN[UN[i]]);
      if (i === mine || (who === 'o-pb' && i === 2)) ok(r && r.ok === true, who + ' 核对本单位（' + CN[UN[i]] + '）入库任务 放行' + (r && r.ok ? '' : '　' + (r && (r.msg || r.thrown))));
      else ok(r && r.ok === false, who + ' 核对' + CN[UN[i]] + '入库任务 拒　' + (r && (r.msg || (r.ok ? '放行了' : ''))));
    }
  }
  { const a = openSeen.slice().sort().join(','), b = OPEN_ALLOWED.slice().sort().join(',');
    ok(a === b, '新放行格子 ＝ 授权点名（问1018 补／问1004-116～-122／问1025，共 7 格，全是贸易分公司三岗×本部账）　实得 ' + a); }
  finish('d5626 问452 补漏二 单位寄存物采按本单位');
})();
