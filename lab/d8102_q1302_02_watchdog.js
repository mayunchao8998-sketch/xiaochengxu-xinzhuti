// -*- coding: utf-8 -*-
// d8102 · 问1302-02：云端看门狗（api/watchdog.js）。三种情况各带反证：缺稿、补跑失败、看门狗停跳。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8102_q1302_02_watchdog.js
'use strict';
const path = require('path'), fs = require('fs');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const W = require(path.join(CF, 'api', 'watchdog.js')), H = require(path.join(CF, 'api', 'health.js'));
const M = require('./q1241_mut.js');
const { fakeDb } = require('./q1241_fakedb.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DAY = '2026-12-02';
const NOW = Date.parse(DAY + 'T12:00:00+08:00');
const put = (db, c, id, data) => db.collection(c).doc(id).set({ data });
const get = async (db, c, id) => { try { return (await db.collection(c).doc(id).get()).data; } catch (e) { return null; } };
async function green(now) {
  const db = fakeDb();
  await put(db, 'market_briefs', DAY, { x: 1 }); await put(db, 'aidaily', DAY, { x: 1 }); await put(db, 'expert_ingest_cnt', DAY, { n: 3, day: DAY });
  for (const t of ['market', 'daily']) for (const a of ['all3', 'trade']) {
    await put(db, 'brief_pack', DAY + '_' + t + '_' + a, { day: DAY, slot: t + '_' + a, type: t });
    await put(db, 'brief_final', DAY + '_' + t + '_' + a, { day: DAY, slot: t + '_' + a, type: t });
  }
  for (const j of H.JOBS) await put(db, 'ops_job_runs', j.key, { key: j.key, lastRunAt: now - 600e3, lastOkAt: now - 600e3, lastErr: '', runs: 5 });
  await put(db, 'ops_job_runs', H.DOG, { key: H.DOG, lastRunAt: now - 600e3, lastOkAt: now - 600e3, lastErr: '', runs: 5 });
  for (const k of ['scan', 'send']) await put(db, 'ai_trade_runs', 'RUN_' + k, { lastCompletedAt: new Date(now - 300e3).toISOString(), errorCodes: [] });
  return db;
}
const delFinal = db => { delete db.S.brief_final[DAY + '_daily_trade']; };
const mkRerun = (db, good) => { const calls = []; return { calls, briefFinal: async () => { calls.push(1); if (!good) return false; await put(db, 'brief_final', DAY + '_daily_trade', { day: DAY, slot: 'daily_trade', type: 'daily' }); return true; } }; };
const mkNotify = () => { const log = []; const f = async a => { log.push(a); return 'ok'; }; f.log = log; return f; };

(async () => {
  console.log('— 基线：全绿时不补跑、不告警，只写心跳');
  { const db = await green(NOW), rr = mkRerun(db, true), nt = mkNotify();
    const r = await W.run(db, { now: NOW, reruns: { briefFinal: rr.briefFinal }, notify: nt });
    ok(r.ok && r.green && !r.red.length && !r.reran.length && !nt.log.length, '全绿：无红项、无补跑、无通知');
    const hb = await get(db, 'ops_job_runs', H.DOG); ok(hb && hb.lastOkAt === NOW && hb.runs === 6, '看门狗写心跳（lastOkAt＝本轮、runs+1）'); }

  console.log('— ① 缺稿：先补跑一次再回读，补上了就不告警');
  const sceneA = async (mod) => { const db = await green(NOW); delFinal(db); const rr = mkRerun(db, true), nt = mkNotify(); const r = await mod.run(db, { now: NOW, reruns: { briefFinal: rr.briefFinal }, notify: nt }); return { db, rr, nt, r }; };
  { const { db, rr, nt, r } = await sceneA(W);
    ok(rr.calls.length === 1 && r.reran.join() === 'briefFinal:ok', '缺日报稿：补跑一次');
    ok(!!(await get(db, 'brief_final', DAY + '_daily_trade')) && r.green && !r.red.length, '补跑后回读转绿，无红项');
    ok(!nt.log.length && !Object.keys(db.S.ops_alert || {}).length, '没有写 ops_alert、没有发通知'); }
  { const m = M.load(path.join(CF, 'api', 'watchdog.js'), [["if (typeof reruns[k] !== 'function' || tried[k]) continue;", 'continue;']]);
    const { db, r } = await sceneA(m);
    ok(!(await get(db, 'brief_final', DAY + '_daily_trade')) && r.red.indexOf('日报分析') >= 0, '反证：去掉补跑则稿仍缺、日报分析仍红（判分会红）'); }

  console.log('— ② 补跑失败：写 ops_alert、通知运维一次、同日不反复补跑');
  const sceneB = async (mod, good) => { const db = await green(NOW); delFinal(db); const rr = mkRerun(db, good), nt = mkNotify(); const reruns = { briefFinal: rr.briefFinal };
    const r1 = await mod.run(db, { now: NOW, reruns, notify: nt }); const r2 = await mod.run(db, { now: NOW + 3600e3, reruns, notify: nt }); return { db, rr, nt, r1, r2 }; };
  { const { db, rr, nt, r1, r2 } = await sceneB(W, false);
    const al = await get(db, 'ops_alert', DAY + '_日报分析');
    ok(r1.reran.join() === 'briefFinal:fail' && r1.red.indexOf('日报分析') >= 0, '补跑返回失败：回读仍红');
    ok(al && al.resolved === false && al.rerun === 'fail' && al.notified === true && al.miss.indexOf('daily_trade') >= 0, 'ops_alert 写上（未解决、补跑失败、已通知、缺 daily_trade）');
    const dn = nt.log.filter(x => x.name === '日报分析'); ok(dn.length === 1, '通知运维一次');
    ok(rr.calls.length === 1 && nt.log.filter(x => x.name === '日报分析').length === 1 && r2.red.indexOf('日报分析') >= 0, '下一小时仍红：不再补跑、不重复通知');
    const rows = await W.boardRows(db, NOW + 3600e3, ms => String(ms)); ok(rows.some(x => x.name === '自检告警：日报分析' && x.state === 'over'), '运维看板出红行'); }
  { const m = M.load(path.join(CF, 'api', 'watchdog.js'), [['await setDoc(db, ALERT, id, rec);', '']]);
    const { db } = await sceneB(m, false); ok(!(await get(db, 'ops_alert', DAY + '_日报分析')), '反证：不写 ops_alert 则无告警文档（判分会红）'); }
  { const m = M.load(path.join(CF, 'api', 'watchdog.js'), [['if (!rec.notified) {', 'if (true) {']]);
    const { nt } = await sceneB(m, false); ok(nt.log.filter(x => x.name === '日报分析').length > 1, '反证：去掉「已通知不再发」则重复通知（判分会红）'); }
  { const db = await green(NOW); delFinal(db); const nt = mkNotify(); const r = await W.run(db, { now: NOW, reruns: { briefFinal: async () => { throw new Error('boom'); } }, notify: async () => 'err' });
    const al = await get(db, 'ops_alert', DAY + '_日报分析'); ok(r.ok && al && al.notified === false, '补跑抛错当失败；通知发失败(err)不标已通知，下一小时再发'); }
  { const db = await green(NOW); delFinal(db); await W.run(db, { now: NOW, reruns: { briefFinal: async () => false }, notify: mkNotify() }); await put(db, 'brief_final', DAY + '_daily_trade', { day: DAY });
    const r = await W.run(db, { now: NOW + 3600e3, reruns: {}, notify: mkNotify() }); const al = await get(db, 'ops_alert', DAY + '_日报分析'); ok(al && al.resolved === true && r.resolved.indexOf('日报分析') >= 0, '后来补上了：告警标已解决'); }
  { const db = await green(NOW); db.S.ops_job_runs.aiDaily.lastOkAt = NOW - 40 * 3600e3; const nt = mkNotify(); const r = await W.run(db, { now: NOW, reruns: { briefFinal: async () => true }, notify: nt });
    ok(r.red.indexOf('定时任务') >= 0 && !r.reran.length && nt.log.length === 1 && nt.log[0].miss.indexOf('aiDaily') >= 0, '别的云函数的任务（aiDaily）红了：无补跑口，只告警、不假装补跑'); }

  console.log('— ③ 看门狗停跳：health／运维看板判红，跑一轮刷新心跳');
  { const db = await green(NOW); db.S.ops_job_runs[H.DOG].lastOkAt = NOW - 3 * 3600e3;
    const c = await H.check(db, NOW), dog = c.items.find(i => i.name === '看门狗');
    ok(dog && !dog.ok && !c.green, 'health：停跳 3 小时判红');
    const rows = await W.boardRows(db, NOW, ms => String(ms)); ok(rows.some(x => x.key === H.DOG && x.state === 'over'), '运维看板：云端看门狗行标红');
    await W.run(db, { now: NOW, reruns: {}, notify: mkNotify() });
    const c2 = await H.check(db, NOW); ok(c2.items.find(i => i.name === '看门狗').ok, '跑一轮后心跳刷新，转绿'); }
  { const m = M.load(path.join(CF, 'api', 'watchdog.js'), [['lastOkAt: out.ok ? now : Number(prev.lastOkAt || 0)', 'lastOkAt: Number(prev.lastOkAt || 0)']]);
    const db = await green(NOW); db.S.ops_job_runs[H.DOG].lastOkAt = NOW - 3 * 3600e3; await m.run(db, { now: NOW, reruns: {}, notify: mkNotify() });
    ok(!(await H.check(db, NOW)).items.find(i => i.name === '看门狗').ok, '反证：不刷心跳则仍判停跳（判分会红）'); }
  { const db = await green(NOW); db.S.ops_job_runs[H.DOG].lastErr = '上轮崩'; const rows = await W.boardRows(db, NOW, String); ok(rows.some(x => x.over === '最近一次出错'), '上一轮出错：运维看板标「最近一次出错」');
    const bad = { collection: () => { throw new Error('库挂了'); } }; const r = await W.run(bad, { now: NOW, reruns: {}, notify: mkNotify() }); ok(r.ok === false, '库整体读不出：本轮记失败，不抛出'); }

  console.log('— 接线核对');
  const idx = fs.readFileSync(path.join(CF, 'api', 'index.js'), 'utf8'), cfg = JSON.parse(fs.readFileSync(path.join(CF, 'api', 'config.json'), 'utf8'));
  ok(/ts\.trigger === 'cloudWatchdog'\) return done\(await runCloudWatchdog\(\)\)/.test(idx), 'api 定时分派认 cloudWatchdog（来源鉴别之后）');
  ok(cfg.triggers.some(t => t.name === 'cloudWatchdog' && t.config === '0 40 * * * * *'), 'config.json 触发器：每小时 :40');
  ok(fs.readFileSync(path.join(CF, 'expertIngest', 'health.js'), 'utf8') === fs.readFileSync(path.join(CF, 'api', 'health.js'), 'utf8'), 'api/health.js 与 expertIngest/health.js 一字不差');
  const rt = fs.readFileSync(path.join(CF, 'briefDesk', 'router.js'), 'utf8'); ok(/act === 'rerunFinal'/.test(rt) && /if \(!deps\.live\)/.test(rt), 'briefDesk 补跑口 rerunFinal：只在 live 下动');
  const R = require(path.join(CF, 'briefDesk', 'router.js'));
  { const r1 = await R.handleDirect({ action: 'rerunFinal' }, { openid: 'oX', live: true }); const r2 = await R.handleDirect({ action: 'rerunFinal', headers: {} }, { live: true }); const r3 = await R.handleDirect({ action: 'finalize' }, { live: true });
    ok(r1.code === 'deny' && r2.code === 'deny' && r3.code === 'deny', 'rerunFinal 小程序直调／带请求头一律拒；别的正式动作直调仍拒'); }
  console.log(bad ? '✗ ' + bad + ' 项不过' : '✓ d8102 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
