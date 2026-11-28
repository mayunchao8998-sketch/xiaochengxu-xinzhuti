// -*- coding: utf-8 -*-
// d8081 · 问1241：交稿口（Claude 经 briefDesk HTTP、Muse 经 expertIngest）进库前过同一道核。
// 串家、错数、待核、磅差、钥匙错各一条必拒；先到为准、挑稿之后到的只记录；gate／intake 在两个云函数里逐字相同；每条都有反证。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8081_q1241_push_port.js
'use strict';
const path = require('path'), fs = require('fs');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const BD = p => path.join(CF, 'briefDesk', p), EI = p => path.join(CF, 'expertIngest', p);
const R = require(BD('router.js')), D = require(BD('desk.js')), I = require(BD('intake.js')), S = require(BD('sim.js')), FB = require(BD('fallback.js')), M = require('./q1241_mut.js');
const { fakeDb } = require('./q1241_fakedb.js');
const core = require(EI('core.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const KEYS = { read: 'rk-test-only', write: 'wk-test-only' }, MUSE_KEY = 'mk-test-only';   // 演练用假值，不是任何真钥匙
const DAY = '2026-12-02', NOW = Date.parse(DAY + 'T01:00:00+08:00');
const post = (deps, key, body) => R.handleHttp({ httpMethod: 'POST', headers: { 'X-MB-Key': key }, body: JSON.stringify(body) }, deps).then(r => Object.assign({ code: r.statusCode }, JSON.parse(r.body)));
const museHttp = (db, key, body, now) => core.handle({ httpMethod: 'POST', headers: { 'X-Ingest-Key': key }, body: JSON.stringify(body) }, { db, key: MUSE_KEY, now: now || NOW }).then(r => Object.assign({ code: r.statusCode }, JSON.parse(r.body)));

async function fresh() {   // 一个测试日已备数的内存库
  const d = S.memDb(), deps = { d, keys: KEYS, now: NOW, live: false, load: async () => { throw new Error('测试不该读正式数据'); } };
  const r = await post(deps, KEYS.write, { action: 'testPrep', testDate: DAY });
  return { d, deps, slots: r.slots };
}
const packOf = (d, slot) => d.get('test_brief_pack', DAY + '_' + slot);
const good = (p) => FB.doc(p);
const drafts = d => Object.keys(d.S.test_brief_draft || {}).length;
const logs = (d, ev) => Object.values(d.S.test_brief_log || {}).filter(l => !ev || l.event === ev);

(async () => {
  console.log('— 两个云函数里的判分口逐字相同');
  const same = f => fs.readFileSync(BD(f)).equals(fs.readFileSync(EI(f)));
  ok(same('gate.js') && same('intake.js') && same('mbshape.js'), 'briefDesk 与 expertIngest 的 gate.js、intake.js、mbshape.js 字节一致');
  ok(!fs.readFileSync(BD('gate.js')).equals(Buffer.concat([fs.readFileSync(EI('gate.js')), Buffer.from(' ')])), '反证：差一个字符就判不一致');

  console.log('— Claude 口（HTTP push）：好稿进库，坏稿各拒');
  const { d, deps, slots } = await fresh();
  const pAll3 = await packOf(d, 'daily_all3'), pCs = await packOf(d, 'daily_cs'), pHq = await packOf(d, 'daily_hq');
  ok(slots.length === 8 && Object.keys(d.S).every(c => /^test_/.test(c)), '测试备数只写 test_ 集合，共 ' + slots.length + ' 份');
  let r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_all3', doc: good(pAll3) });
  ok(r.code === 200 && r.result === 'accepted' && drafts(d) === 1, '好稿 accepted，入 brief_draft');
  const before = JSON.stringify(d.S.test_brief_draft);
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_all3', doc: Object.assign(good(pAll3), { title: '后到的另一份' }) });
  ok(r.result === 'dup' && JSON.stringify(d.S.test_brief_draft) === before && logs(d, 'dup').length === 1, '先到为准：同一份再交只记 dup，不覆盖');
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_cs', doc: Object.assign(good(pCs), { body: good(pCs).body + '另有库存123456.789吨。' }) });
  ok(r.result === 'rejected' && r.codes.indexOf('number') >= 0 && drafts(d) === 1, '错数：拒收，原因码 number，没入库');
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_cs', doc: Object.assign(good(pCs), { body: good(pCs).body + '本部那边也看看。' }) });
  ok(r.result === 'rejected' && r.codes.indexOf('cross') >= 0 && drafts(d) === 1, '串家：集采稿里提到本部，拒收，原因码 cross');
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_hq', doc: Object.assign(good(pHq), { body: good(pHq).body + '另有待核数量。' }) });
  ok(r.result === 'rejected' && r.codes.indexOf('forbid') >= 0, '待核：拒收，原因码 forbid');
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_hq', doc: Object.assign(good(pHq), { body: good(pHq).body + '磅差已计入。' }) });
  ok(r.result === 'rejected' && r.codes.indexOf('forbid') >= 0, '磅差：拒收，原因码 forbid');
  const rej = logs(d, 'rejected');
  ok(rej.length === 4 && rej.every(l => l.codes.length && l.msgs.length && l.writer === 'claude'), '每次拒收都记下了写稿方、原因码、原因文字（共 ' + rej.length + ' 条）');
  const nLog = Object.keys(d.S.test_brief_log).length;
  r = await post(deps, 'wrong-key', { action: 'push', testDate: DAY, slot: 'daily_hq', doc: good(pHq) });
  ok(r.code === 401 && drafts(d) === 1 && Object.keys(d.S.test_brief_log).length === nLog, '钥匙错：401，库里没变化');
  r = await post(deps, KEYS.read, { action: 'push', testDate: DAY, slot: 'daily_hq', doc: good(pHq) });
  ok(r.code === 401 && drafts(d) === 1, '读钥匙开不了写动作（取数、交稿分权）');
  r = await post(deps, KEYS.write, { action: 'pull', testDate: DAY, aud: 'hq' });
  ok(r.code === 401, '写钥匙开不了取数');
  r = await post(Object.assign({}, deps, { keys: {} }), '', { action: 'push', testDate: DAY, slot: 'daily_hq', doc: good(pHq) });
  ok(r.code === 401 && drafts(d) === 1, '钥匙没配置时一律拒（不放行）');
  r = await post(deps, KEYS.write, { action: 'push', testDate: DAY, slot: 'nope_slot', doc: good(pHq) });
  ok(r.result === 'nopack' && drafts(d) === 1, '没有这份备数包：记 nopack，不入库');

  console.log('— Muse 口（expertIngest kind:draft／packs）：同一道核，沿用现有钥匙');
  // Muse 走 expertIngest 的库，另备一份
  const d2 = fakeDb();
  // 先用 briefDesk 备数写进这个 fake 库（同一套集合名）
  const dd = I.fromDb(d2, async (db, c, fn) => fn());
  await D.prepDay({ d: dd, test: true, now: NOW, day: DAY, load: async () => S.fixture(DAY) });
  let m = await museHttp(d2, 'wrong', { kind: 'packs', testDate: DAY, aud: 'hq' });
  ok(m.code === 401, 'Muse 钥匙错：401');
  m = await museHttp(d2, MUSE_KEY, { kind: 'packs', testDate: DAY, aud: 'hq' });
  ok(m.code === 200 && m.items.length === 2 && m.items.every(x => x.aud === 'hq' && x.books.join() === '物贸本部'), 'Muse 取数：只给 hq 这类的包（' + m.items.map(x => x.id).join('、') + '），不带库内部字段');
  const hqPack = await dd.get('test_brief_pack', DAY + '_daily_hq');
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', testDate: DAY, slot: 'daily_hq', doc: Object.assign(good(hqPack), { body: good(hqPack).body + '山晋自营也行。' }) });
  ok(m.code === 200 && m.result === 'rejected' && m.codes.indexOf('cross') >= 0 && !(d2.S.test_brief_draft && Object.keys(d2.S.test_brief_draft).length), 'Muse 稿串家：拒收、没入库');
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', testDate: DAY, slot: 'daily_hq', doc: Object.assign(good(hqPack), { body: good(hqPack).body + '另有库存123456.789吨。' }) });
  ok(m.result === 'rejected' && m.codes.indexOf('number') >= 0, 'Muse 稿错数：拒收');
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', testDate: DAY, slot: 'daily_hq', doc: good(hqPack) });
  ok(m.result === 'accepted' && d2.S.test_brief_draft[DAY + '_daily_hq_muse'].writer === 'muse', 'Muse 好稿：accepted，写稿方记 muse');
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', testDate: DAY, slot: 'daily_hq', doc: Object.assign(good(hqPack), { title: '另一份' }) });
  ok(m.result === 'dup', 'Muse 同一份再交：只记 dup');
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', testDate: '2026-13-45', slot: 'daily_hq', doc: good(hqPack) });
  ok(m.code === 400, 'testDate 不合法：400');
  ok(Object.keys(d2.S).every(c => /^test_|^expert_ingest_cnt$/.test(c)), 'Muse 带 testDate 只写 test_ 集合（现有观点、数据、新闻集合没碰）：' + Object.keys(d2.S).join('、'));
  m = await museHttp(d2, MUSE_KEY, { kind: 'draft', slot: 'daily_hq', doc: good(hqPack) }, NOW);
  ok(m.result === 'nopack' && !d2.S.brief_draft, 'Muse 不带 testDate 走正式集合（此处正式集合没有备数 → nopack），且没写进 test_ 以外');

  console.log('— 挑稿之后到的只记录，不覆盖');
  const ctx = { d, test: true, day: DAY, now: D.atBj(DAY, 4, 30) };
  await D.pickDay(ctx);
  const fin = JSON.stringify(await d.get('test_brief_final', DAY + '_daily_all3'));
  // 问1302-01：挑稿后到的稿，档次比定稿高（Claude ＞ Muse ＞ 程序）就覆盖定稿；档次不高于定稿的只记 late
  const finHq0 = await d.get('test_brief_final', DAY + '_daily_hq');
  r = await post(Object.assign({}, deps, { now: D.atBj(DAY, 4, 40) }), KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_hq', doc: good(pHq) });
  ok(finHq0.tier === 'program' && r.result === 'upgraded' && (await d.get('test_brief_final', DAY + '_daily_hq')).tier === 'claude' && logs(d, 'upgraded').length === 1, '挑稿后（定稿是程序稿）交来的 Claude 稿：升档覆盖定稿，记 upgraded');
  r = await post(Object.assign({}, deps, { now: D.atBj(DAY, 4, 41) }), KEYS.write, { action: 'push', testDate: DAY, slot: 'daily_hq', doc: good(pHq) });
  ok(r.result === 'late' && logs(d, 'late').length === 1 && (await d.get('test_brief_final', DAY + '_daily_hq')).tier === 'claude', '定稿已是 Claude 档，同档再来：只记 late，定稿不动');
  await D.pickDay(Object.assign({}, ctx, { now: D.atBj(DAY, 4, 50) }));
  ok(JSON.stringify(await d.get('test_brief_final', DAY + '_daily_all3')) === fin, '挑稿重跑不覆盖已挑的');

  console.log('— 反证：改坏进库逻辑，上面的拒收就失效');
  const IM = (muts) => M.load(BD('intake.js'), muts);
  async function seeded() { const dd2 = S.memDb(); await D.prepDay({ d: dd2, test: true, now: NOW, day: DAY, load: async () => S.fixture(DAY) }); return dd2; }
  const acc = (Im, dd2, slot, doc, writer) => Im.accept(dd2, { test: true, now: NOW, day: DAY, slot, writer: writer || 'claude', doc });
  { const Im = IM([['if (!v.ok)', 'if (false)']]), dd2 = await seeded(), p = await dd2.get('test_brief_pack', DAY + '_daily_cs');
    const x = await acc(Im, dd2, 'daily_cs', Object.assign(good(p), { body: good(p).body + '另有库存123456.789吨。' }));
    ok(x.result === 'accepted', '反证：摘掉「不过核就拒」，错数稿被收进库（证明拒收靠这一行）'); }
  { const Im = IM([["if (await d.get(coll('brief_draft', test), idDraft(day, slot, writer)))", 'if (false)']]), dd2 = await seeded(), p = await dd2.get('test_brief_pack', DAY + '_daily_cs');
    await acc(Im, dd2, 'daily_cs', good(p)); const x = await acc(Im, dd2, 'daily_cs', Object.assign(good(p), { title: '后到的' }));
    ok(x.result === 'accepted' && dd2.S.test_brief_draft[DAY + '_daily_cs_claude'].title === '后到的', '反证：摘掉「先到为准」，后到的覆盖了先到的'); }
  { const Im = IM([["if (fin && !up) { await logEvent(d, test, { day, slot, writer, event: 'late', at: now }); return { result: 'late', codes: [] }; }   // 挑稿之后到的：只记录", '']]), dd2 = await seeded(), p = await dd2.get('test_brief_pack', DAY + '_daily_cs');
    await acc(IM([]), dd2, 'daily_cs', good(p));   // 先交 Claude 稿 → 挑稿定成 Claude 档
    await D.pickDay({ d: dd2, test: true, day: DAY, now: D.atBj(DAY, 4, 30) }); const x = await acc(Im, dd2, 'daily_cs', good(p), 'muse');
    ok(x.result !== 'late' && dd2.S.test_brief_final[DAY + '_daily_cs'].tier === 'muse', '反证：摘掉「档次不高于定稿只记录」，低档迟到稿还能顶掉 Claude 定稿'); }
  { const RM = M.load(BD('router.js'), [["if (!want || typeof want !== 'string' || !got) return false;", 'return true;']]), dd2 = S.memDb();
    const rr = await RM.handleHttp({ httpMethod: 'POST', headers: { 'X-MB-Key': 'whatever' }, body: JSON.stringify({ action: 'testPrep', testDate: DAY }) }, { d: dd2, keys: KEYS, now: NOW, live: false });
    ok(rr.statusCode === 200, '反证：验钥匙那行改成一律放行，错钥匙就进来了'); }
  { const RM = M.load(BD('router.js'), [['isRead ? deps.keys.read : deps.keys.write', 'deps.keys.read']]), dd2 = S.memDb();
    const rr = await RM.handleHttp({ httpMethod: 'POST', headers: { 'X-MB-Key': KEYS.read }, body: JSON.stringify({ action: 'testPrep', testDate: DAY }) }, { d: dd2, keys: KEYS, now: NOW, live: false });
    ok(rr.statusCode === 200, '反证：读写钥匙不分，读钥匙就能做写动作'); }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过' : '✅ 全部通过') + '（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
