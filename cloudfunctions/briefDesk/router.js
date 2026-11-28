// -*- coding: utf-8 -*-
// 问1241：briefDesk 的入口逻辑（HTTP／定时），与云开发 SDK 解耦便于本地演练。依赖注入：now、d（库）、keys、live、load。
// 规矩：钥匙只在请求头 X-MB-Key，取数（读）、交稿（写）两把分开；钥匙没配＝一律拒（不放行）；不打日志钥匙和业务数。
// 正式动作（不带 testDate）：取数、交稿、没写成只认「北京今天」；备数、挑稿、定稿的正式写只有定时器能触发，且要 BRIEF_DESK_LIVE=1。
// 测试动作（带 testDate）：只读写 test_ 开头的独立测试集合，数据用内置夹具，不碰正式库。
'use strict';
const crypto = require('crypto');
const D = require('./desk.js'), S = require('./sim.js'), I = require('./intake.js'), G = require('./gate.js');
const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
const headerOf = (h, name) => { const o = h || {}; const k = Object.keys(o).filter(x => x.toLowerCase() === name)[0]; return k ? String(o[k]) : ''; };
function keyOk(got, want) {
  if (!want || typeof want !== 'string' || !got) return false;
  const a = Buffer.from(String(got)), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const READ_ACTS = ['pull', 'status', 'final'], WRITE_ACTS = ['push', 'fail', 'testPrep', 'testPick', 'testFinal', 'testRun'];
const FORMAL_ADMIN = ['prep', 'pick', 'finalize'];   // 正式手动补跑（要 live＋写钥匙）；日常由定时器触发

function parseBody(ev) {
  let b = ev.body;
  if (typeof b === 'string') { try { b = JSON.parse(ev.isBase64Encoded ? Buffer.from(b, 'base64').toString('utf8') : b); } catch (e) { b = null; } }
  return b && typeof b === 'object' ? b : null;
}
// 取这次请求的语境：testDate 有值＝测试，日期必须合法；否则正式、日期＝北京今天
function ctxOf(b, deps) {
  if (b.testDate !== undefined && b.testDate !== null && b.testDate !== '') {
    if (!D.isDate(b.testDate)) return { error: 'testDate 要是 YYYY-MM-DD' };
    return { d: deps.d, test: true, day: String(b.testDate), now: b.simNow ? Number(b.simNow) : deps.now };
  }
  return { d: deps.d, test: false, day: D.bjDay(deps.now), now: deps.now };
}
async function handleHttp(event, deps, direct) {
  const ev = event || {};
  if (String(ev.httpMethod || 'POST').toUpperCase() !== 'POST') return res(405, { ok: false, error: '只收 POST' });
  const b = parseBody(ev);
  if (!b) return res(400, { ok: false, error: '请求体要是 JSON' });
  const act = String(b.action || ''), got = headerOf(ev.headers, 'x-mb-key');
  const isRead = READ_ACTS.indexOf(act) >= 0, isWrite = WRITE_ACTS.indexOf(act) >= 0, isAdmin = FORMAL_ADMIN.indexOf(act) >= 0;
  if (!isRead && !isWrite && !isAdmin) return res(403, { ok: false, error: '没有这个动作', code: 'deny' });
  if (!direct && !keyOk(got, isRead ? deps.keys.read : deps.keys.write)) return res(401, { ok: false, error: '钥匙不对' });   // 读钥匙开不了写动作，反之亦然
  const c = ctxOf(b, deps);
  if (c.error) return res(400, { ok: false, error: c.error });
  if (isAdmin && (c.test || !deps.live)) return res(403, { ok: false, error: '正式补跑要 live 且不带 testDate', code: 'deny' });
  if ((act === 'testPrep' || act === 'testPick' || act === 'testFinal' || act === 'testRun') && !c.test) return res(400, { ok: false, error: '测试动作必须带 testDate' });
  try {
    if (act === 'pull') return res(200, await D.pullPacks(c, b));
    if (act === 'status') return res(200, await D.statusOf(c));
    if (act === 'final') return res(200, await D.readFinal(c, b));
    if (act === 'push') return res(200, Object.assign({ ok: true }, await D.acceptPush(c, { slot: String(b.slot || ''), writer: 'claude', doc: b.doc })));   // 写稿方固定 claude；Muse 走 expertIngest
    if (act === 'fail') return res(200, Object.assign({ ok: true }, await D.reportFail(c, { slot: String(b.slot || ''), writer: 'claude', reason: String(b.reason || 'other') })));
    if (act === 'testPrep') return res(200, await D.prepDay(Object.assign({}, c, { load: async () => S.fixture(c.day), types: b.types })));
    if (act === 'testPick') return res(200, await D.pickDay(c));
    if (act === 'testFinal') return res(200, await D.finalizeDay(c));
    if (act === 'testRun') {   // 全流程：按场景（a～f）或自定义，用模拟写稿方跑完备数→挑稿→定稿，写 test_ 集合
      const sc = S.SCEN[String(b.scenario || '')];
      if (!sc) return res(400, { ok: false, error: 'scenario 要是 a～f' });
      const r = await S.runFlow(Object.assign({}, sc, { testDate: c.day }), { db: deps.d, test: true });
      return res(200, { ok: true, scenario: b.scenario, testDate: c.day, steps: r.steps, status: r.status });
    }
    if (act === 'prep') return res(200, await D.prepDay(Object.assign({}, c, { load: deps.load })));
    if (act === 'pick') return res(200, await D.pickDay(Object.assign({}, c, { load: deps.load })));
    if (act === 'finalize') return res(200, await D.finalizeDay(Object.assign({}, c, { load: deps.load })));
  } catch (e) { console.error('[briefDesk] 处理失败', act, e && (e.errCode || e.code || ''), e && String(e.stack || e.message || e).slice(0, 600)); return res(500, { ok: false, error: '处理失败' }); }   // 不把内部信息回给调用方
  return res(400, { ok: false });
}
// 定时器：触发名 briefPrep（00:30）、briefPick（04:30）、briefFinal（05:00，到点前不定稿）。没开 live 一律空转
const TIMERS = { briefPrep: 'prep', briefPick: 'pick', briefFinal: 'finalize' };
async function handleTimer(event, deps) {
  const name = String((event && (event.TriggerName || event.triggerName)) || '');
  const act = TIMERS[name];
  if (!act) return { ok: false, error: '不认识的触发器' };
  if (!deps.live) return { ok: true, skipped: '未开 BRIEF_DESK_LIVE，空转' };
  const c = { d: deps.d, test: false, day: D.bjDay(deps.now), now: deps.now };
  if (act === 'prep') return D.prepDay(Object.assign({}, c, { load: deps.load }));
  if (act === 'pick') return D.pickDay(Object.assign({}, c, { load: deps.load }));
  return D.finalizeDay(Object.assign({}, c, { load: deps.load }));
}
// 管理端直调口（问1241 审核裁定）：只收测试动作和 status，要同时满足：带合法 testDate、没有 OPENID（小程序用户直调一律拒）、event 里没有 headers（HTTP 进来的照旧走钥匙）。
// 测试动作只读写 test_ 集合，所以这个口碰不到现网；正式动作（prep／pick／finalize／push／fail／pull／final）直调一律拒。
const DIRECT_ACTS = ['testRun', 'testPrep', 'testPick', 'testFinal', 'status'];
async function handleDirect(ev, deps) {
  if (deps.openid) return { ok: false, error: '小程序直调不收', code: 'deny' };
  if (ev.headers !== undefined) return { ok: false, error: '不收带请求头的直调', code: 'deny' };
  const act = String(ev.action || '');
  // 问1302-02：云端看门狗补跑口。只收 rerunFinal（当天备数＋定稿，幂等：已有定稿的位不动），只认云函数互调（上面已拦 OPENID／请求头），
  //   只在 live 开着时动；不收任何日期、任何别的正式动作——别的正式动作直调仍一律拒
  if (act === 'rerunFinal') {
    if (!deps.live) return { ok: false, error: '未开 BRIEF_DESK_LIVE', code: 'deny' };
    const c = { d: deps.d, test: false, day: D.bjDay(deps.now), now: deps.now };
    const fin = await D.finalizeDay(Object.assign({}, c, { load: deps.load }));
    return Object.assign({ day: c.day }, fin);   // finalizeDay 自己先 pick（现场备数）再定稿
  }
  if (DIRECT_ACTS.indexOf(act) < 0) return { ok: false, error: '直调只收测试动作和 status', code: 'deny' };
  if (ev.testDate === undefined || ev.testDate === null || ev.testDate === '' || !D.isDate(ev.testDate)) return { ok: false, error: '直调必须带合法 testDate', code: 'deny' };
  const r = await handleHttp({ httpMethod: 'POST', body: JSON.stringify(ev) }, deps, true);
  const o = r.body ? JSON.parse(r.body) : {};
  o.code = r.statusCode;
  return o;
}
async function main(event, deps) {
  const ev = event || {};
  if (ev.httpMethod !== undefined) return handleHttp(ev, deps);
  if (ev.TriggerName || ev.triggerName || ev.Type === 'Timer') return handleTimer(ev, deps);
  if (ev.action !== undefined) return handleDirect(ev, deps);
  return { ok: false, error: '只收 HTTP、定时触发或管理端测试直调' };   // 小程序直调等一律不收：本函数不对客户端开放
}
module.exports = { DIRECT_ACTS, handleDirect, res, headerOf, keyOk, parseBody, ctxOf, handleHttp, handleTimer, main, TIMERS, READ_ACTS, WRITE_ACTS, FORMAL_ADMIN };
