// -*- coding: utf-8 -*-
// d8084 · 问1241：briefDesk 入口——读写两把钥匙分开、钥匙没配一律拒、正式动作要 live、测试动作只写 test_、定时器没开 live 空转、
// 小程序直调不收、交稿口拒收（串家／错数／待核／钥匙错）、六场测试经 HTTP 触发、config.json 三个触发器。钥匙值全是演练假值。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8084_q1241_router.js
'use strict';
const fs = require('fs'), path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const R = require(path.join(CF, 'router.js')), S = require(path.join(CF, 'sim.js')), D = require(path.join(CF, 'desk.js')), I = require(path.join(CF, 'intake.js')), M = require('./q1241_mut.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const RK = 'rk-fake-演练读钥匙', WK = 'wk-fake-演练写钥匙';
const DAY = '2026-12-10';
const mkDeps = (o) => { const db = S.memDb(); return Object.assign({ d: db, now: D.atBj(DAY, 1, 0), keys: { read: RK, write: WK }, live: false, load: async () => S.fixture(DAY) }, o || {}); };
const ev = (body, key, extra) => Object.assign({ httpMethod: 'POST', headers: key === undefined ? {} : { 'X-MB-Key': key }, body: JSON.stringify(body) }, extra || {});
const call = async (RM, deps, body, key, extra) => { const r = await RM.main(ev(body, key, extra), deps); return { code: r.statusCode, b: r.body ? JSON.parse(r.body) : r }; };
const allTest = db => Object.keys(db.S).every(k => k.indexOf('test_') === 0);

(async () => {
  console.log('— 钥匙：读写分开、没配一律拒');
  let deps = mkDeps(); const TD = '2026-12-10';
  ok((await call(R, deps, { action: 'testPrep', testDate: TD }, WK)).code === 200, '写钥匙可触发测试备数');
  ok((await call(R, deps, { action: 'pull', testDate: TD, aud: 'cs' }, RK)).b.items.length === 2, '读钥匙可取数：集采 2 份（行情＋日报）');
  ok((await call(R, deps, { action: 'pull', testDate: TD, aud: 'cs' }, WK)).code === 401, '写钥匙开不了读动作（两把不合并）');
  ok((await call(R, deps, { action: 'testPrep', testDate: TD }, RK)).code === 401 && (await call(R, deps, { action: 'push', testDate: TD, slot: 'daily_cs', doc: {} }, RK)).code === 401, '读钥匙开不了写动作（交稿、测试触发）');
  ok((await call(R, deps, { action: 'pull', testDate: TD, aud: 'cs' }, 'rk-wrong')).code === 401 && (await call(R, deps, { action: 'pull', testDate: TD, aud: 'cs' })).code === 401, '钥匙错、没带钥匙都 401');
  const lower = await R.main({ httpMethod: 'POST', headers: { 'x-mb-key': RK }, body: JSON.stringify({ action: 'pull', testDate: TD, aud: 'cs' }) }, deps);
  ok(lower.statusCode === 200, '请求头名大小写不拘（x-mb-key）');
  const noKeys = mkDeps({ keys: {} });
  ok((await call(R, noKeys, { action: 'pull', testDate: TD, aud: 'cs' }, '')).code === 401 && (await call(R, noKeys, { action: 'pull', testDate: TD, aud: 'cs' }, undefined)).code === 401 && (await call(R, noKeys, { action: 'pull', testDate: TD, aud: 'cs' }, 'undefined')).code === 401, '云函数没配钥匙：空钥匙、没带、字面 undefined 一律拒（不放行）');
  ok((await call(R, deps, { action: 'nope' }, WK)).code === 403 && (await R.main({ httpMethod: 'GET', headers: {}, body: '' }, deps)).statusCode === 405 && (await R.main({ httpMethod: 'POST', headers: {}, body: 'not json' }, deps)).statusCode === 400, '未知动作 403、GET 405、坏 JSON 400');
  ok((await R.main({ action: 'pull', aud: 'all3' }, deps)).ok === false, '小程序直调（无 HTTP、无定时触发）不收');

  console.log('— 交稿口（HTTP）：好稿收、坏稿拒并记原因、钥匙错不收');
  deps = mkDeps(); await call(R, deps, { action: 'testPrep', testDate: TD }, WK);
  const pk = await deps.d.get('test_brief_pack', I.idPack(TD, 'daily_cs')), pkAll = await deps.d.get('test_brief_pack', I.idPack(TD, 'daily_all3'));
  const push = async (slot, doc, key) => call(R, deps, { action: 'push', testDate: TD, slot, doc }, key === undefined ? WK : key);
  let r = await push('daily_cs', S.goodDoc(pk, 'claude')); ok(r.code === 200 && r.b.result === 'accepted', '好稿收下');
  r = await push('daily_hq', S.crossDoc(await deps.d.get('test_brief_pack', I.idPack(TD, 'daily_hq')), 'claude')); ok(r.b.result === 'rejected' && r.b.codes.indexOf('cross') >= 0, '串家拒收：' + r.b.codes.join());
  r = await push('daily_trade', S.badNumberDoc(await deps.d.get('test_brief_pack', I.idPack(TD, 'daily_trade')), 'claude')); ok(r.b.result === 'rejected' && r.b.codes.indexOf('number') >= 0, '错数拒收：' + r.b.codes.join());
  const dw = S.goodDoc(pkAll, 'claude'); dw.body += '还有待核数量。'; r = await push('daily_all3', dw); ok(r.b.result === 'rejected' && r.b.codes.indexOf('forbid') >= 0, '待核拒收：' + r.b.codes.join());
  const dp = S.goodDoc(pkAll, 'claude'); dp.body += '磅差已计入。'; r = await push('daily_all3', dp); ok(r.b.result === 'rejected', '磅差拒收');
  const before = (await deps.d.list('test_brief_draft', TD)).length;
  r = await push('market_cs', S.goodDoc(await deps.d.get('test_brief_pack', I.idPack(TD, 'market_cs')), 'claude'), 'wk-wrong'); ok(r.code === 401 && (await deps.d.list('test_brief_draft', TD)).length === before, '钥匙错：401，且没有稿入库');
  const logs = await deps.d.list('test_brief_log', TD);
  ok(logs.filter(l => l.event === 'rejected').length === 4 && logs.filter(l => l.event === 'rejected').every(l => l.codes && l.codes.length), '4 条拒收都记了原因码');
  ok(logs.filter(l => l.event === 'rejected').every(l => l.msgs && l.msgs.length <= 12 && l.body === undefined && l.doc === undefined), '拒收日志记码和原因句（≤12 条），不存整篇稿件');
  r = await call(R, deps, { action: 'fail', testDate: TD, slot: 'market_hq', reason: 'quota' }, WK); ok(r.b.result === 'failed', '没写成（额度）记录：' + r.b.result);
  ok((await call(R, deps, { action: 'fail', testDate: TD, slot: 'market_hq', reason: 'quota' }, WK)).b.result === 'failed' && (await call(R, deps, { action: 'fail', testDate: TD, slot: 'market_hq', reason: 'quota' }, WK)).b.result === 'tried_enough', '第 3 次再报：tried_enough，不死循环');
  ok(allTest(deps.d), '以上全部只写 test_ 集合');

  console.log('— 正式动作要 live、测试动作带 testDate');
  deps = mkDeps();
  ok((await call(R, deps, { action: 'prep' }, WK)).code === 403, '没开 live：正式备数 403');
  ok((await call(R, mkDeps({ live: true }), { action: 'prep', testDate: TD }, WK)).code === 403, '开了 live 也不许带 testDate 走正式动作');
  ok((await call(R, mkDeps({ live: true }), { action: 'prep' }, RK)).code === 401, '读钥匙开不了正式备数');
  ok((await call(R, deps, { action: 'testPrep' }, WK)).code === 400 && (await call(R, deps, { action: 'testRun', scenario: 'a', testDate: '2026-13-45' }, WK)).code === 400 && (await call(R, deps, { action: 'testRun', scenario: 'z', testDate: TD }, WK)).code === 400, '测试动作不带 testDate、日期不合法、场景不对：都 400');
  ok(Object.keys(deps.d.S).length === 0, '被拒的请求一条库都没写');
  const lv = mkDeps({ live: true }); r = await call(R, lv, { action: 'prep' }, WK);
  ok(r.code === 200 && Object.keys(lv.d.S).indexOf('brief_pack') >= 0 && Object.keys(lv.d.S).every(k => k.indexOf('test_') < 0), 'live＋写钥匙：正式备数写 brief_pack（不带 test_）');
  r = await call(R, lv, { action: 'pull', aud: 'cs' }, RK); ok(r.b.items.length === 2 && r.b.day === DAY, '正式取数只认北京今天 ' + DAY);

  console.log('— 定时器：没开 live 空转，开了才写正式集合');
  let t = mkDeps(); const trig = (name) => R.main({ TriggerName: name }, t);
  const names = ['briefPrep', 'briefPick', 'briefFinal'];
  for (const nm of names) { const x = await trig(nm); ok(x.ok === true && !!x.skipped, nm + '：没开 live 空转'); }
  ok(Object.keys(t.d.S).length === 0, '空转不写任何集合');
  ok((await trig('somethingElse')).ok === false, '不认识的触发器不动作');
  t = mkDeps({ live: true, now: D.atBj(DAY, 0, 31) }); await R.main({ TriggerName: 'briefPrep' }, t);
  t.now = D.atBj(DAY, 4, 31); await R.main({ TriggerName: 'briefPick' }, t);
  t.now = D.atBj(DAY, 5, 1); const fz = await R.main({ TriggerName: 'briefFinal' }, t);
  ok(fz.finalized === 8 && Object.keys(t.d.S).every(k => k.indexOf('test_') < 0) && Object.keys(t.d.S).filter(k => Object.keys(t.d.S[k]).length > 0).sort().join() === 'brief_final,brief_pack,market_briefs', '开 live：三个定时器串起来备 8、挑、定稿 8，只写正式集合');
  const final = await t.d.list('brief_final', DAY);
  ok(final.every(f => f.tier === 'program' && f.status === 'final'), '无人交稿时全是程序句档，并已定稿');
  t.now = D.atBj(DAY, 4, 59); const rd0 = await call(R, t, { action: 'final', aud: 'cs' }, RK); t.now = D.atBj(DAY, 5, 2); const rd1 = await call(R, t, { action: 'final', aud: 'cs' }, RK);
  ok(rd0.b.items.length === 0 && rd1.b.items.length === 2, '读稿：正式 04:59 读到 0 份、05:02 读到集采 2 份');

  console.log('— 六场测试经 HTTP 一键跑完（testRun）');
  const EXP = { a: '{"muse":8}', b: '{"claude":6,"muse":2}', c: '{"claude":4,"muse":4}', d: '{"program":8}', e: '{"program":8}', f: '{"claude":5,"muse":2,"program":1}' };
  const DATES = { a: '2026-12-02', b: '2026-12-03', c: '2026-12-04', d: '2026-12-05', e: '2026-12-08', f: '2026-12-09' };
  deps = mkDeps({ now: Date.parse('2026-11-22T10:00:00+08:00') });
  for (const k of Object.keys(EXP)) {
    const x = await call(R, deps, { action: 'testRun', scenario: k, testDate: DATES[k] }, WK);
    ok(x.code === 200 && JSON.stringify(x.b.status.tierCount) === EXP[k] && x.b.steps.visible0430 === 0 && x.b.steps.visible0500 === 8, '场景 ' + k + '（' + DATES[k] + '）：' + JSON.stringify(x.b.status.tierCount) + '，05:00 前 0 份、05:00 后 8 份');
  }
  ok(allTest(deps.d) && Object.keys(deps.d.S).length === 5, '六场只写五个测试集合（含 test_market_briefs）：' + Object.keys(deps.d.S).sort().join('、'));
  const st = await call(R, deps, { action: 'status', testDate: DATES.f }, RK); ok(st.b.slots.length === 8 && st.b.tierCount.program === 1, '读钥匙查 f 场状态：每份档位和原因都能查到');
  ok((await call(R, deps, { action: 'testRun', scenario: 'a', testDate: DATES.a }, WK)).code === 200 && (await deps.d.list('test_brief_final', DATES.a)).length === 8, '同一 testDate 重跑不翻倍（先到为准）');

  console.log('— 部署配置：config.json 三个触发器、环境变量名、不含钥匙值');
  const cfg = JSON.parse(fs.readFileSync(path.join(CF, 'config.json'), 'utf8'));
  const want = { briefPrep: '0 30 0 * * * *', briefPick: '0 30 4 * * * *', briefFinal: '0 0 5 * * * *' };
  ok(cfg.triggers.length === 3 && cfg.triggers.every(x => x.type === 'timer' && want[x.name] === x.config), 'config.json：00:30 备数、04:30 挑稿、05:00 定稿三个定时触发器（北京时间）');
  ok(Object.keys(R.TIMERS).sort().join() === Object.keys(want).sort().join(), '触发器名与 router 里一致');
  const idx = fs.readFileSync(path.join(CF, 'index.js'), 'utf8');
  ok(['MB_DESK_READ_KEY', 'MB_DESK_WRITE_KEY', 'BRIEF_DESK_LIVE'].every(k => idx.indexOf('process.env.' + k) >= 0), 'index.js 读的环境变量名：MB_DESK_READ_KEY、MB_DESK_WRITE_KEY、BRIEF_DESK_LIVE');
  const files = fs.readdirSync(CF).filter(f => /\.js$/.test(f));
  ok(files.every(f => !/(KEY|SECRET|TOKEN|PASSWORD)\w*\s*[:=]\s*['"][A-Za-z0-9_\-]{8,}['"]/.test(fs.readFileSync(path.join(CF, f), 'utf8').replace(/process\.env\.\w+/g, ''))), '源码里没有写死的钥匙值');
  ok(files.filter(f => f !== 'ensurecol.js' && f !== 'router.js').every(f => !/console\.(log|info|warn|error)/.test(fs.readFileSync(path.join(CF, f), 'utf8'))), '云函数自写源码不打印日志（ensurecol.js 是现网同款拷贝，只打集合名和错误码；router.js 只许下一条）');
  const rsrc = fs.readFileSync(path.join(CF, 'router.js'), 'utf8'), rlogs = rsrc.split('\n').filter(l => /console\.(log|info|warn|error)/.test(l));
  ok(rlogs.length === 1 && /catch \(e\)/.test(rlogs[0]) && !/\b(ev|event|body|keys|deps|headers|doc)\b/.test(rlogs[0].replace(/\[briefDesk\][^,]*,/, '')), 'router.js 只有 catch 里一条 console.error，只记动作名与异常，不带 ev／body／钥匙／稿件');

  console.log('— 反证：改坏 router，对应检查必红');
  const RP = path.join(CF, 'router.js');
  const loadM = muts => { const RM = M.load(RP, muts); return RM; };
  let RM = loadM([['isRead ? deps.keys.read : deps.keys.write', 'deps.keys.read']]);
  ok((await call(RM, mkDeps(), { action: 'testPrep', testDate: TD }, RK)).code === 200, '反证：两把钥匙合并 → 读钥匙能触发写动作（真代码是 401）');
  RM = loadM([['(c.test || !deps.live)', 'false']]);
  ok((await call(RM, mkDeps(), { action: 'prep' }, WK)).code !== 403, '反证：摘掉 live 闸 → 没开 live 也能正式备数');
  RM = loadM([['if (!deps.live) return', 'if (false) return']]);
  { const x = mkDeps(); await RM.main({ TriggerName: 'briefPrep' }, x); ok(Object.keys(x.d.S).length > 0, '反证：摘掉定时器 live 闸 → 没开 live 定时器也写正式集合'); }
  RM = loadM([['if (!want || typeof want !== \'string\' || !got) return false;', 'if (!got) return false; if (!want) return true;']]);
  ok((await call(RM, mkDeps({ keys: {} }), { action: 'pull', testDate: TD, aud: 'cs' }, 'x')).code !== 401, '反证：钥匙没配就放行 → 任意钥匙通过（真代码拒）');
  RM = loadM([["if (ev.action !== undefined) return handleDirect(ev, deps);", "return D.pullPacks({ d: deps.d, test: false, day: D.bjDay(deps.now), now: deps.now }, { aud: 'all3' });"]]);
  ok((await RM.main({ action: 'pull', aud: 'all3' }, mkDeps())).error === undefined && (await R.main({ action: 'pull', aud: 'all3' }, mkDeps())).error !== undefined, '反证：放开直调 → 小程序直调能取数（真代码报错拒绝）');
  RM = loadM([["if ((act === 'testPrep' || act === 'testPick' || act === 'testFinal' || act === 'testRun') && !c.test) return res(400, { ok: false, error: '测试动作必须带 testDate' });", '']]);
  { const x = mkDeps(); const q = await call(RM, x, { action: 'testPrep' }, WK); ok(q.code === 200 && Object.keys(x.d.S).some(k => k.indexOf('test_') < 0), '反证：摘掉「测试动作必须带 testDate」→ 测试夹具写进了正式集合'); }
  // 管理端直调口（审核裁定：测试不用钥匙）
  { const dd = (o, d) => R.main(o, d || mkDeps());
    let x = mkDeps(); let r = await dd({ action: 'testRun', scenario: 'a', testDate: TD }, x);
    ok(r.ok === true && r.code === 200 && r.status && allTest(x.d), '直调 testRun（带 testDate、无 OPENID、无 headers）：通过，只写 test_ 集合');
    ok((await dd({ action: 'status', testDate: TD }, x)).ok === true, '直调 status：通过');
    for (const a of ['testPrep', 'testPick']) ok((await dd({ action: a, testDate: TD })).ok === true, '直调 ' + a + '：通过');
    { const q = await dd({ action: 'testFinal', testDate: TD, simNow: D.atBj(TD, 5, 1) }); ok(q.code === 200 && q.error === undefined, '直调 testFinal：到达处理（不被直调口拦）'); }
    x = mkDeps({ openid: 'oFAKE' }); r = await dd({ action: 'testRun', scenario: 'a', testDate: TD }, x);
    ok(r.ok === false && r.code === 'deny' && Object.keys(x.d.S).length === 0, '带 OPENID 直调 testRun：拒，库一条没写');
    x = mkDeps(); r = await dd({ action: 'testRun', scenario: 'a' }, x);
    ok(r.ok === false && Object.keys(x.d.S).length === 0, '不带 testDate 直调：拒');
    ok((await dd({ action: 'testRun', scenario: 'a', testDate: '2026-13-45' })).ok === false, 'testDate 不合法直调：拒');
    for (const a of ['prep', 'pick', 'finalize', 'push', 'fail', 'pull', 'final']) { x = mkDeps({ live: true }); r = await dd({ action: a, testDate: TD, slot: 'daily_cs', doc: {} }, x); ok(r.ok === false && r.code === 'deny' && Object.keys(x.d.S).length === 0, '直调正式／写读动作 ' + a + '（即使开 live、带 testDate）：拒');
      x = mkDeps({ live: true }); r = await dd({ action: a }, x); ok(r.ok === false && Object.keys(x.d.S).length === 0, '直调 ' + a + '（不带 testDate）：拒'); }
    r = await dd({ action: 'testRun', scenario: 'a', testDate: TD, headers: {} }); ok(r.ok === false && r.code === 'deny', '直调带 headers：拒（HTTP 进来的走钥匙）');
    ok(R.keyOk('', undefined) === false && R.keyOk('x', '') === false && R.keyOk('', '') === false && R.keyOk(undefined, undefined) === false && R.keyOk('undefined', undefined) === false, 'keyOk：钥匙为空（undefined／空串）对任何值都返回 false');
    const nk = mkDeps({ keys: { read: '', write: '' } });
    for (const k of ['', ' ', 'x', 'undefined', 'null']) ok((await call(R, nk, { action: 'testRun', scenario: 'a', testDate: TD }, k)).code === 401 && (await call(R, nk, { action: 'pull', testDate: TD, aud: 'cs' }, k)).code === 401, '两把钥匙都是空串：HTTP 带「' + k + '」一律 401');
    ok((await call(R, nk, { action: 'testRun', scenario: 'a', testDate: TD })).code === 401 && Object.keys(nk.d.S).length === 0, '钥匙为空、HTTP 不带头：401，库没写');
    let RM = loadM([["if (deps.openid) return { ok: false, error: '小程序直调不收', code: 'deny' };", '']]);
    ok((await RM.main({ action: 'testRun', scenario: 'a', testDate: TD }, mkDeps({ openid: 'oFAKE' }))).ok === true, '反证：摘掉 OPENID 闸 → 小程序用户能直调 testRun');
    RM = loadM([["if (DIRECT_ACTS.indexOf(act) < 0) return", "if (false) return"]]);
    ok((await RM.main({ action: 'fail', testDate: TD, slot: 'market_hq', reason: 'quota' }, mkDeps())).ok === true && (await R.main({ action: 'fail', testDate: TD, slot: 'market_hq', reason: 'quota' }, mkDeps())).ok === false, '反证：摘掉动作白名单 → 不带钥匙的直调能走写动作 fail（真代码拒）');
    RM = loadM([["if (ev.headers !== undefined) return", "if (false) return"]]);
    ok((await RM.main({ action: 'testRun', scenario: 'a', testDate: TD, headers: {} }, mkDeps())).ok === true, '反证：摘掉 headers 闸 → 带请求头的直调也放行');
    RM = loadM([['if (!want || typeof want !== \'string\' || !got) return false;', 'if (!got) return false; if (!want) return true;']]);
    ok((await call(RM, nk, { action: 'testRun', scenario: 'a', testDate: TD }, 'x')).code !== 401, '反证：keyOk 对空钥匙放行 → 空配置下随便一个值通过');
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过' : '✅ 全部通过') + '（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
