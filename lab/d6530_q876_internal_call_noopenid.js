// -*- coding: utf-8 -*-
// d6530 · 2026-11-11 问876：云函数互调（export→api、export→ai、ai→api、ai→export）线上拿不到 OPENID，运营报告导出一直「数据暂不可用」。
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
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('sa', 'sales', { orgUnit: '电商分公司' }), U('a', 'admin')];
  S.orders = JSON.parse(JSON.stringify(orders)); S.prices = []; S.plans = [];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'f', date: add(today, -90), amount: 20000000 }] }];
  S.exports = []; S.oplogs = []; S.exportLogs = []; S.__uploads = []; S.switches = [{ _id: 'formalReport', open: true }];
  S.internal_calls = [];
};
(async () => {
  console.log('\n【d6530】云函数互调无 OPENID：export→api／ai，ai→api／export');
  seed();
  const api = load('cloudfunctions/api/index.js'), ex = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF] }), ai = load('cloudfunctions/ai/index.js');
  const log = []; SDK.__interCall({ api, export: ex, ai }, log);
  const errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.join(' ')); };
  const ITK = require('../shared/itk.js');
  const db = SDK.database();

  // ---- 正向：运营报告（本月至今）互调取数成功
  as('o-bt'); S.__uploads.length = 0;
  let r = await ex.main({ type: 'oprreport', period: { kind: 'month' } });
  ok(r.ok === true && S.__uploads.length === 1, '领导 导出运营报告（互调 export→api）成功：' + (r.ok ? r.fileName : r.msg));
  const apiRes = log.filter(x => x.name === 'api' && x.action === 'qWeeklyReport').pop();
  ok(apiRes && apiRes.result && apiRes.result.ok === true, 'api 在无 OPENID 的互调里认出了本人并回数（不是「尚未注册」）');
  ok(!errs.some(x => /API_NOT_OK|API_THROW/.test(x)), '没有再打「运营报告取数被拒 API_NOT_OK」');
  ok(log.some(x => x.name === 'ai' && x.action === 'qOprReportAI' && !(x.result && x.result.msg === '账号未启用')), 'export→ai 的三段文字调用：ai 认出了本人（没回「账号未启用」）');
  ok(S.internal_calls.length === 0, '互调结束条已撤，集合无残留');

  // ---- 范围仍由 api 按本人划：同一条链，换成无权的业务经理，被拒的是 api 按本人角色拒，不是一律放行
  as('o-sa'); log.length = 0;
  const rs = await ITK.callAs(SDK, db, 'api', { action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 });
  ok(rs.result && rs.result.ok === false && !/尚未注册/.test(rs.result.msg || ''), '业务经理 经互调取周报：api 按本人角色拒（' + (rs.result && rs.result.msg) + '），不是未注册也不是放行');
  const rb = await ITK.callAs(SDK, db, 'api', { action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 }).catch(() => null);
  as('o-bt');
  const rb2 = await ITK.callAs(SDK, db, 'api', { action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 });
  ok(rb2.result && rb2.result.ok === true, '同一调用换领导身份：回数（身份确实随发起人走）');

  // ---- ai 侧互调：envLazy.apiCall / exportCall 以本人调
  as('o-bt');
  const env = ai._t.envLazy(S.users.find(u => u._id === 'u-bt'));
  const ra = await env.apiCall({ action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 });
  ok(ra.result && ra.result.ok === true, 'ai→api（apiCall）以本人取数成功');
  const re = await env.exportCall({ type: 'flow', start: add(today, -3), end: today, _fv: 2 });
  ok(re.result && !/账号未启用|无权导出/.test(re.result.msg || '') , 'ai→export（exportCall）export 认出了本人：' + JSON.stringify(re.result).slice(0, 80));
  ok(S.internal_calls.length === 0, 'ai 互调结束条已撤');

  // ---- 伪造反证 1：无平台 OPENID，event 里自报身份
  as('o-bt');
  const forged = { openid: 'o-bt', _openid: 'o-bt', OPENID: 'o-bt', userInfo: { openId: 'o-bt', openid: 'o-bt' }, role: 'admin', uid: 'u-bt' };
  const noOpenid = async fn => { const keep = S.__openid; S.__openid = ''; S.__source = 'wx_cloud'; try { return await fn(); } finally { S.__openid = keep; } };
  let x = await noOpenid(() => api.main(Object.assign({ action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 }, forged)));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '伪造1 api：无 OPENID＋自报 openid／role／userInfo → 不认（尚未注册）');
  const upN = S.__uploads.length;
  x = await noOpenid(() => ex.main(Object.assign({ type: 'oprreport', period: { kind: 'month' } }, forged)));
  ok(x.ok === false && /账号未启用/.test(x.msg || '') && S.__uploads.length === upN, '伪造1 export：同上不认、不多出文件');
  x = await noOpenid(() => ai.main(Object.assign({ action: 'qOprReportAI', period: { kind: 'month' } }, forged)));
  ok(x.ok === false && /账号未启用/.test(x.msg || ''), '伪造1 ai：同上不认');

  // ---- 伪造反证 2：伪造/不存在的条
  const A = { action: 'qWeeklyReport', period: { kind: 'month' }, reportExt: true, _fv: 2 };
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: 'itk_' + 'a'.repeat(32) })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '伪造2 随手编的条 id（库里没有）→ 不认');
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: 'o-bt' })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '伪造2 把 openid 当条 id 塞进 _itk → 不认');
  // 直接往集合里塞一张格式对的条但 id 不对格式
  S.internal_calls.push({ _id: 'x1', to: 'api', action: A.action, openid: 'o-bt', dig: ITK.digest(A), exp: Date.now() + 5e4 });
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: 'x1' })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '伪造2 条 id 格式不对 → 不认');
  S.internal_calls.length = 0;

  // ---- 伪造反证 3：真条的各种滥用
  as('o-bt');
  const mk = async (to, data) => ITK.issue(db, 'o-bt', to, data);
  let id = await mk('api', A);
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: id })));
  ok(x.ok === true, '对照 真条一次：认');
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '重放 同一张条第二次 → 不认（一次即废）');
  id = await mk('api', A);
  x = await noOpenid(() => api.main(Object.assign({}, A, { period: { kind: 'lastMonth' }, _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '换请求体 条是 month 的，拿去取 lastMonth → 不认');
  S.internal_calls.length = 0; id = await mk('ai', A);
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '换被调函数 发给 ai 的条拿去调 api → 不认');
  S.internal_calls.length = 0; id = await mk('api', A);
  S.internal_calls[0].exp = Date.now() - 1;
  x = await noOpenid(() => api.main(Object.assign({}, A, { _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || '') && S.internal_calls.length === 0, '过期 条超过 60 秒 → 不认且当场清掉');
  // 写类动作不认条
  const W = { action: 'submitPlan', _fv: 2 };
  S.internal_calls.length = 0; id = await mk('api', W);
  x = await noOpenid(() => api.main(Object.assign({}, W, { _itk: id })));
  ok(x.ok === false && /尚未注册/.test(x.msg || ''), '写类动作（submitPlan）带真条 → api 不认条');
  S.internal_calls.length = 0;
  // 有平台 OPENID 的调用带别人的条：身份仍是调用者本人（业务经理），不是条里的领导
  id = await mk('api', A);
  as('o-sa');
  x = await api.main(Object.assign({}, A, { _itk: id }));
  ok(x.ok === false && !/尚未注册/.test(x.msg || ''), '小程序端（有 OPENID）业务经理带领导的条：仍按业务经理本人判（被拒），没换成领导：' + x.msg);
  ok(S.internal_calls.length === 1, '……而且那张条没被消耗');
  S.internal_calls.length = 0;
  // 发条方没有 OPENID：不发条（不凭空造身份）
  as('o-bt');
  await noOpenid(async () => { try { await ITK.callAs(SDK, db, 'api', A); } catch (e) {} });
  ok(S.internal_calls.length === 0, '发起方自己没有 OPENID（如定时任务）不发条');
  let thrown = false; try { await ITK.issue(db, '', 'api', A); } catch (e) { thrown = true; }
  ok(thrown, 'issue 拒绝空 openid');

  console.error = ce;
  console.log('d6530：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
