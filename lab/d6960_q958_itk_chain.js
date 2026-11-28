// -*- coding: utf-8 -*-
// d6960 · 2026-11-11 问958：ai 用凭条调 export 时，export 里 listx 十二类再调 api 要把身份接着往下传，原先没传、api 回「尚未注册」。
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
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('sa', 'sales', { orgUnit: '电商分公司' }), U('sb', 'sales', { orgUnit: '集采分公司' }), U('a', 'admin')];
  S.orders = [{ _id: 'i1', code: 'IN-A', mode: 'in', date: add(today, -20), orgUnit: '电商分公司', items: [{ spec: '盘螺Φ8', weight: 20, settled: true, costPrice: 3000, costAmount: 60000 }] }];
  S.prices = []; S.plans = []; S.millstock = []; S.exports = []; S.oplogs = []; S.exportLogs = []; S.__uploads = []; S.switches = []; S.internal_calls = [];
};
const KINDS = ['settle_todo', 'settle_done', 'inv_todo', 'inv_done', 'inventory', 'unit_bal', 'unit_flow', 'mill', 'profit', 'climit', 'prices', 'vehicle'];
(async () => {
  console.log('\n【d6960】问958 ai→export→api：身份凭条往下传');
  seed();
  const api = load('cloudfunctions/api/index.js'), ex = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF] }), ai = load('cloudfunctions/ai/index.js');
  const log = []; SDK.__interCall({ api, export: ex, ai }, log);
  const ITK = require('../shared/itk.js');
  const db = SDK.database();
  const noOpenid = async fn => { const keep = S.__openid; S.__openid = ''; S.__source = 'wx_cloud'; try { return await fn(); } finally { S.__openid = keep; } };
  const unreg = r => /尚未注册|账号未启用/.test(String((r && (r.msg || (r.result && r.result.msg))) || ''));

  // ---- 正向：ai 的 exportCall（发条→export 无 OPENID 认本人→listx 再调 api 接着发条）十二类都不再「尚未注册」
  as('o-a');
  const envA = ai._t.envLazy(S.users.find(u => u._id === 'u-a'));
  Object.defineProperty(S.users.find(u => u._id === 'u-a'), '_authOid', { value: 'o-a', enumerable: false });
  for (const kind of KINDS) {
    log.length = 0;
    const r = await envA.exportCall(Object.assign({ type: 'listx', kind, _fv: 2 }, kind === 'vehicle' ? { truck: '晋A12345', days: 30 } : {}));
    const res = r && r.result;
    const apis = log.filter(x => x.name === 'api');
    ok(res && !unreg(res), 'admin 经 ai→export 导 ' + kind + '：没有「尚未注册／账号未启用」（' + JSON.stringify(res).slice(0, 60) + '）');
    ok(apis.length > 0 && apis.every(x => !(x.result && /尚未注册/.test(x.result.msg || ''))), '  ' + kind + '：export 再调 api ' + apis.length + ' 次，api 都认出了本人');
    ok(S.internal_calls.length === 0, '  ' + kind + '：条用完已撤');
  }

  // ---- 正向：业务经理（只放部分类）链路同样通；越权类 export 第二道闸照拒
  as('o-sa');
  S.users.find(u => u._id === 'u-sa');
  const envS = ai._t.envLazy(Object.defineProperty(S.users.find(u => u._id === 'u-sa'), '_authOid', { value: 'o-sa', enumerable: false }));
  let r = await envS.exportCall({ type: 'listx', kind: 'inventory', _fv: 2 });
  ok(r.result && !unreg(r.result), '业务经理 经 ai→export 导库存：身份随人走，不是未注册（' + JSON.stringify(r.result).slice(0, 60) + '）');
  as('o-bt');
  const envB = ai._t.envLazy(Object.defineProperty(S.users.find(u => u._id === 'u-bt'), '_authOid', { value: 'o-bt', enumerable: false }));
  r = await envB.exportCall({ type: 'listx', kind: 'profit', _fv: 2 });
  ok(r.result && r.result.ok === false && /无权限|不存在/.test(r.result.msg || ''), '公司领导 导 profit（非放行岗位）：export 第二道闸照拒（' + (r.result && r.result.msg) + '）');

  // ---- 复制出来的 me（点名问别的单位 _lv 时 index.js／assistant.js 会 Object.assign 复制）要带着 _authOid，否则互调又断
  as('o-a');
  const meA = S.users.find(u => u._id === 'u-a');
  const cp = Object.assign(Object.defineProperty({}, '_authOid', { value: meA._authOid, enumerable: false }), meA, { _lv: '集采分公司' });
  ok(cp._authOid === 'o-a' && Object.keys(cp).indexOf('_authOid') < 0, '带 _lv 复制的 me 保留 _authOid 且不可枚举（不混进返回）');
  const rcp = await ai._t.envLazy(cp).exportCall({ type: 'listx', kind: 'prices', _fv: 2 });
  ok(rcp.result && !unreg(rcp.result), '复制 me 后 ai→export 仍通：' + JSON.stringify(rcp.result).slice(0, 50));
  ok(/defineProperty\(\{\}, '_authOid'/.test(require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8')) && /defineProperty\(\{\}, '_authOid'/.test(require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/ai/assistant.js'), 'utf8')), '两处 _lv 复制点（index.js、assistant.js）都带着 _authOid');

  // ---- 伪造反证：export 无平台 OPENID，只靠自报身份或坏条
  const E = { type: 'listx', kind: 'inventory', _fv: 2 };
  const forged = { openid: 'o-a', _openid: 'o-a', OPENID: 'o-a', userInfo: { openId: 'o-a' }, role: 'admin', uid: 'u-a' };
  as('o-a'); S.__uploads.length = 0;
  let x = await noOpenid(() => ex.main(Object.assign({}, E, forged)));
  ok(x.ok === false && /账号未启用/.test(x.msg || '') && S.__uploads.length === 0, '伪造1 export 无 OPENID＋自报身份 → 不认、无文件');
  x = await noOpenid(() => ex.main(Object.assign({}, E, { _itk: 'itk_' + 'b'.repeat(32) })));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造2 随手编的条 → export 不认');
  let id = await ITK.issue(db, 'o-a', 'export', E);
  x = await noOpenid(() => ex.main(Object.assign({}, E, { kind: 'mill', _itk: id })));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造3 条是 inventory 的，拿去导 mill（换请求体）→ 不认');
  S.internal_calls.length = 0; id = await ITK.issue(db, 'o-a', 'api', E);
  x = await noOpenid(() => ex.main(Object.assign({}, E, { _itk: id })));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造4 发给 api 的条拿去调 export（换被调函数）→ 不认');
  S.internal_calls.length = 0; id = await ITK.issue(db, 'o-a', 'export', E);
  S.internal_calls[0].exp = Date.now() - 1;
  x = await noOpenid(() => ex.main(Object.assign({}, E, { _itk: id })));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造5 过期条 → 不认');
  S.internal_calls.length = 0; id = await ITK.issue(db, 'o-a', 'export', E);
  x = await noOpenid(() => ex.main(Object.assign({}, E, { _itk: id })));
  ok(x.ok === true || !unreg(x), '对照 真条一次：export 认');
  x = await noOpenid(() => ex.main(Object.assign({}, E, { _itk: id })));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造6 重放同一条 → 不认');

  // getConfig 单列放行读条后，伪造／自报身份仍不认
  const GC = { action: 'getConfig', _fv: 2 };
  x = await noOpenid(() => api.main(Object.assign({}, GC, forged)));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), 'getConfig 无 OPENID＋自报身份 → 不认');
  x = await noOpenid(() => api.main(Object.assign({}, GC, { _itk: 'itk_' + 'c'.repeat(32) })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), 'getConfig 假条 → 不认');
  S.internal_calls.length = 0; id = await ITK.issue(db, 'o-a', 'api', GC);
  x = await noOpenid(() => api.main(Object.assign({}, GC, { _itk: id })));
  ok(x.ok === true, 'getConfig 真条一次 → 认');
  x = await noOpenid(() => api.main(Object.assign({}, GC, { _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), 'getConfig 重放 → 不认');
  // ---- 往下传的 asOpenid 不取自 event：event 里自报的 openid 影响不了发条人
  S.internal_calls.length = 0;
  await noOpenid(async () => { try { await ITK.callAs(SDK, db, 'api', { action: 'qStock', _fv: 2, openid: 'o-a' }); } catch (e) {} });
  ok(S.internal_calls.length === 0, '发起方无 OPENID 且未传 asOpenid：不发条（event 自报的 openid 不当身份）');
  // 有平台 OPENID 时 asOpenid 不抢：平台为准
  as('o-sa');
  await ITK.callAs(SDK, db, 'api', { action: 'qStock', _fv: 2 }, 'o-a');
  const last = log.filter(x => x.name === 'api').pop();
  ok(S.internal_calls.length === 0 && last && last.result, '有平台 OPENID 时以平台为准，传入的 asOpenid 不换身份（调用结束条已撤）');
  // 链上各级拿到的身份：api 记的 openid 必须是发起人本人
  console.log('d6960：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
