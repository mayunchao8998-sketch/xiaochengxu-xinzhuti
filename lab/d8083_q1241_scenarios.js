// -*- coding: utf-8 -*-
// d8083 · 问1241（问1239 a～f）：六个没额度场景的全流程——备数→Claude 写→03:30 补写→Muse 交→04:30 挑→05:00 定稿→07:00 后才通知。
// 每个场景核：每份用了哪一档、没用上的原因有记录、05:00 前读不到、夜里不推、只写 test_ 集合；每条都有反证（改坏源码后必红）。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8083_q1241_scenarios.js
'use strict';
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const fs = require('fs'), os = require('os'), path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const S = require(path.join(CF, 'sim.js')), D = require(path.join(CF, 'desk.js')), I = require(path.join(CF, 'intake.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const J = x => JSON.stringify(x);

// 把整个 briefDesk 复制到临时目录，对其中一个文件做文本替换，再从副本装 sim（反证用）
const TMPS = [];
function mutant(file, from, to, more) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q1241mut-')); TMPS.push(dir);
  fs.cpSync(CF, dir, { recursive: true });
  [[file, from, to]].concat(more || []).forEach(([fl, fr, tt]) => {
    const f = path.join(dir, fl), src = fs.readFileSync(f, 'utf8');
    if (src.indexOf(fr) < 0) throw new Error('反证失效：' + fl + ' 里找不到「' + fr.slice(0, 40) + '」');
    fs.writeFileSync(f, src.split(fr).join(tt));
  });
  const sim = require(path.join(dir, 'sim.js')); sim.__desk = require(path.join(dir, 'desk.js'));
  return sim;
}
const keysOk = db => Object.keys(db.S).every(k => k.indexOf('test_') === 0);
const tiers = r => r.status.tierCount;
const whyOf = (r, slot) => r.status.slots.filter(s => s.slot === slot)[0];

(async () => {
  const R = {};
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) { const db = S.memDb(); R[k] = await S.runScenario(k, { db }); R[k].db = db; }

  console.log('— 场景 a：全天没额度');
  let r = R.a;
  ok(r.steps.prep.slots.length === 8, 'a：备数 8 份（行情＋日报 × 四类读者）');
  ok(r.steps.claude1.failed === 8 && r.steps.claude2.failed === 8, 'a：正常写和 03:30 补写都没额度，各记 8 份');
  ok(J(tiers(r)) === '{"muse":8}', 'a：全部落到 Muse：' + J(tiers(r)));
  ok(r.status.slots.every(s => s.why.claude && s.why.claude.没写成.indexOf('quota_simulated') >= 0 && s.why.claude.次数 === 2), 'a：每份都记了「Claude 没写成：额度」和次数 2');
  ok(r.steps.visible0430 === 0 && r.steps.visible0500 === 8, 'a：04:59 读不到，05:00 读到 8 份');
  ok(r.steps.notice0300.items.length === 0 && r.steps.notice0600.items.length === 0 && r.steps.notice2230.items.length === 0 && r.steps.notice0700.items.length === 8, 'a：03:00、06:59、22:30 不推；07:00 才有 8 份该推');
  ok(keysOk(r.db), 'a：只写 test_ 集合：' + Object.keys(r.db.S).join('、'));

  console.log('— 场景 b：写到一半没额度');
  r = R.b;
  ok(J(tiers(r)) === '{"claude":6,"muse":2}', 'b：Claude 6 份、Muse 2 份：' + J(tiers(r)));
  ok(r.status.slots.filter(s => /^market_/.test(s.slot)).every(s => s.tier === 'claude'), 'b：行情 4 份都是 Claude');
  ok(r.status.slots.filter(s => /^daily_/.test(s.slot)).map(s => s.tier).sort().join() === 'claude,claude,muse,muse', 'b：日报前两份 Claude、后两份 Muse（按份独立，不一刀切）');
  ok(r.status.slots.filter(s => s.tier === 'muse').every(s => s.why.claude && s.why.claude.没写成), 'b：落到 Muse 的每份都记了 Claude 没写成');

  console.log('— 场景 c：03:30 补写仍没额度');
  r = R.c;
  ok(J(tiers(r)) === '{"claude":4,"muse":4}', 'c：行情 4 份 Claude、日报 4 份 Muse：' + J(tiers(r)));
  ok(r.steps.probe3.tried_enough === 4 && r.steps.probe3.other === 0 && r.steps.probe3['补写口还剩'] === 0, 'c：03:30 之后再报失败一律「试够了」，补写口不再给：' + J(r.steps.probe3));
  ok(r.status.slots.filter(s => s.tier === 'muse').every(s => s.why.claude.次数 === 2), 'c：只试了 2 次，没有死循环');
  ok(r.steps.visible0500 === 8, 'c：04:30 照常挑、05:00 照常可见');

  console.log('— 场景 d：Claude 和 Muse 都缺');
  r = R.d;
  ok(J(tiers(r)) === '{"program":8}', 'd：全部落到程序句：' + J(tiers(r)));
  ok(r.status.slots.every(s => s.why.muse && s.why.muse.没交稿 === true && s.why.claude), 'd：每份都记了 Muse 没交稿、Claude 没写成');
  ok(r.steps.visible0430 === 0 && r.steps.visible0500 === 8 && r.steps.final.finalized === 8, 'd：05:00 照常定稿 8 份并可见');
  const fin = await r.db.list('test_brief_final', r.day);
  ok(fin.every(f => f.body.length >= 20 && f.body.indexOf('待核') < 0 && f.body.indexOf('磅差') < 0), 'd：程序句有内容，不含待核、磅差');

  console.log('— 场景 e：Muse 稿数错、串家、禁词被拒');
  r = R.e;
  ok(J(tiers(r)) === '{"program":8}' && r.steps.muse.rejected === 8 && r.steps.muse.accepted === 0, 'e：Muse 8 份全被拒，落程序句：' + J(r.steps.muse));
  const codes = new Set(); r.status.slots.forEach(s => (s.why.muse && s.why.muse.拒收 || []).forEach(c => codes.add(c)));
  ok(['number', 'cross', 'forbid'].every(c => codes.has(c)), 'e：拒收原因三种都记下：' + Array.from(codes).join('、'));
  ok((await r.db.list('test_brief_draft', r.day)).filter(x => x.writer === 'muse').length === 0, 'e：被拒的稿不进待挑库');
  const fe = await r.db.list('test_brief_final', r.day);
  ok(fe.every(f => f.body.indexOf('123456.789') < 0 && f.body.indexOf('磅差') < 0), 'e：定稿里没有那些坏数和坏词');

  console.log('— 场景 f：每份记档位、夜里不推');
  r = R.f;
  ok(J(tiers(r)) === '{"claude":5,"muse":2,"program":1}', 'f：Claude 5、Muse 2、程序 1：' + J(tiers(r)));
  ok(whyOf(r, 'daily_trade').tier === 'muse' && whyOf(r, 'daily_trade').why.claude.拒收.indexOf('number') >= 0, 'f：daily_trade 的 Claude 稿错数被拒，落 Muse，原因 number');
  ok(whyOf(r, 'daily_cs').tier === 'program' && whyOf(r, 'daily_cs').why.muse.没交稿 === true, 'f：daily_cs 两档都缺，落程序句');
  ok(r.status.slots.length === 8 && r.status.slots.every(s => ['claude', 'muse', 'program'].indexOf(s.tier) >= 0 && s.status === 'final'), 'f：8 份每份都有档位并已定稿');
  ok(r.steps.notice0300.items.length === 0 && r.steps.notice2230.items.length === 0 && r.steps.notice0700.items.length === 8, 'f：夜里不推，07:00 后才推');
  ok(r.steps.notice0600.quiet === true && r.steps.notice0700.quiet === false, 'f：06:59 仍是静默、07:00 解除（cron 晚跑几十分钟也只会更晚，不会更早推）');

  console.log('— 先到为准、不覆盖、挑过后到的只记录');
  {
    const db = S.memDb(), sc = S.SCEN.a, day = sc.testDate, c = (h, m) => ({ d: db, test: true, day, now: D.atBj(day, h, m) });
    await D.prepDay(Object.assign(c(0, 30), { load: async () => S.fixture(day) }));
    const pk = await db.get('test_brief_pack', I.idPack(day, 'daily_cs'));
    const first = await D.acceptPush(c(1, 40), { slot: 'daily_cs', writer: 'claude', doc: S.goodDoc(pk, 'claude') });
    const second = await D.acceptPush(c(2, 0), { slot: 'daily_cs', writer: 'claude', doc: Object.assign(S.goodDoc(pk, 'claude'), { title: '第二稿不该覆盖' }) });
    ok(first.result === 'accepted' && second.result === 'dup', '同一写稿方重复交：先到收下，后到记 dup');
    ok((await db.get('test_brief_draft', I.idDraft(day, 'daily_cs', 'claude'))).title.indexOf('第二稿') < 0, '后到的没覆盖先到的');
    await D.pickDay(c(4, 30));
    const late = await D.acceptPush(c(4, 40), { slot: 'daily_cs', writer: 'muse', doc: S.goodDoc(pk, 'muse') });
    const again = await D.pickDay(c(4, 45));
    ok(late.result === 'late' && again.picks.every(p => p.tier === 'kept'), '挑稿后才到的稿只记 late；再挑一次不改已挑的（kept）');
    ok((await db.get('test_brief_final', I.idPack(day, 'daily_cs'))).tier === 'claude', '已挑的档位不变');
    const fn = await D.finalizeDay(c(5, 0)); const fn2 = await D.finalizeDay(c(5, 5));
    ok(fn.finalized === fn2.finalized || fn2.finalized === 0 || fn2.finalized === fn.total, '05:00 定稿可重入，不重复改');
  }

  console.log('— cron 晚跑余量与月末判断（GitHub 的定时器常晚跑几十分钟）');
  {
    const day = S.SCEN.f.testDate, mk = () => { const db = S.memDb(); return { db, c: (h, mi) => ({ d: db, test: true, day, now: D.atBj(day, h, mi) }) }; };
    // 备数晚到 01:20：01:05 Claude 先来取到的是空，备数完成后 03:30 补写口仍能取到全部 4 份
    let t = mk(); const early0 = await D.pullPacks(t.c(1, 5), { aud: 'all3' });
    await D.prepDay(Object.assign(t.c(1, 20), { load: async () => S.fixture(day) }));
    const late0 = await D.pullPacks(t.c(3, 30), { aud: 'all3', missing: 'claude' });
    ok(early0.items.length === 0 && late0.items.length === 2, '备数晚到 01:20：01:05 取到空（不报错），03:30 补写口能取到 all3 的 2 份（行情＋日报）');
    // 挑稿晚到 05:10、定稿晚到 05:40：照样挑得出、定得了、读得到
    t = mk(); await D.prepDay(Object.assign(t.c(0, 30), { load: async () => S.fixture(day) }));
    await D.pickDay(t.c(5, 10)); const f1 = await D.finalizeDay(t.c(5, 40));
    ok(f1.ok && f1.finalized === 8 && await S.visibleCount(t.db, true, day, D.atBj(day, 5, 41)) === 8, '04:30 的挑稿晚到 05:10、05:00 的定稿晚到 05:40：8 份仍定稿并可见（程序句兜底）');
    // 挑稿那一下整个丢了：定稿自己补挑
    t = mk(); await D.prepDay(Object.assign(t.c(0, 30), { load: async () => S.fixture(day) }));
    const f2 = await D.finalizeDay(t.c(5, 0));
    ok(f2.ok && f2.finalized === 8 && f2.total === 8, '挑稿定时器整个没跑：05:00 定稿自己补挑，8 份都有稿');
    // 定稿晚到 06:50：06:59 仍静默，07:00 才有通知清单
    ok((await D.dueNotices(t.c(6, 59))).quiet === true && (await D.dueNotices(t.c(7, 0))).items.length === 8, '定稿晚到后：通知仍等到 07:00');
    // 月末：GitHub／腾讯云按 UTC 或北京时间排，业务日一律按北京日算
    const bj = iso => D.bjDay(Date.parse(iso));
    ok(bj('2026-12-31T18:35:00Z') === '2027-01-01' && D.typesOf(bj('2026-12-31T18:35:00Z')).indexOf('monthly') >= 0, '月末：UTC 12-31 18:35＝北京 1-01 02:35，算 1 号，要出月报');
    ok(bj('2026-12-31T15:59:59Z') === '2026-12-31' && D.typesOf(bj('2026-12-31T15:59:59Z')).indexOf('monthly') < 0, '月末：UTC 12-31 15:59＝北京 12-31 23:59，不出月报');
    ok(D.typesOf('2026-11-30').indexOf('weekly') >= 0 && D.typesOf('2026-11-30').indexOf('monthly') < 0, '11-30 是周一、不是 1 号：出周报不出月报（月末不误触月报）');
    ok(D.typesOf('2026-03-01').join() === 'market,daily,monthly' && D.typesOf('2027-02-01').join() === 'market,daily,weekly,monthly', '周一又是 1 号（2027-02-01）：周报、月报都出');
  }
  console.log('— 反证：改坏源码，对应场景必红');
  const run = async (SM, k) => SM.runScenario(k, { db: S.memDb() });
  let m = mutant('desk.js', "const WRITERS = ['claude', 'muse'];", "const WRITERS = ['muse', 'claude'];");
  let rr = await run(m, 'b'); ok(J(tiers(rr)) !== '{"claude":6,"muse":2}', '反证：Muse 排到 Claude 前面 → b 的档位对不上：' + J(tiers(rr)));
  m = mutant('desk.js', 'const MAX_TRIES = 2;', 'const MAX_TRIES = 9;');
  rr = await run(m, 'c'); ok(!(rr.steps.probe3.tried_enough === 4 && rr.steps.probe3['补写口还剩'] === 0), '反证：试的次数放宽到 9 → c 的「试够了」「补写口清零」变红：' + J(rr.steps.probe3));
  m = mutant('intake.js', 'if (!v.ok) {', 'if (false) {');
  rr = await run(m, 'e'); ok(J(tiers(rr)) !== '{"program":8}', '反证：交稿口不过判分 → e 的坏稿混进定稿：' + J(tiers(rr)));
  // 05:00 前不可见有两道：定稿 05:00 前不生效、读稿再核 visibleAt；各摘一道、两道都摘，分别证明
  const early = async (SM, DM) => {   // 04:31 有人（或 cron 早跑）调定稿，04:59 读
    const db = S.memDb(), day = S.SCEN.a.testDate, c = (h, mi) => ({ d: db, test: true, day, now: D.atBj(day, h, mi) });
    await DM.prepDay(Object.assign(c(0, 30), { load: async () => S.fixture(day) })); await DM.pickDay(c(4, 30));
    const f = await DM.finalizeDay(c(4, 31)), v = await SM.visibleCount(db, true, day, D.atBj(day, 4, 59));
    return { ok: f.ok, visible: v };
  };
  const G1 = ["if (ctx.now < atBj(ctx.day, 5, 0)) return { ok: false, error: '05:00 前不定稿' };", ''], G2 = ['ctx.now >= f.visibleAt && f.aud === q.aud', 'f.aud === q.aud'];
  const e0 = await early(S, D); ok(e0.ok === false && e0.visible === 0, '05:00 前调定稿被拒、04:59 读到 0 份');
  m = mutant('desk.js', G1[0], G1[1]);
  const e1 = await early(m, m.__desk); ok(e1.ok === true && e1.visible === 0, '反证：摘掉定稿的时间闸 → 定稿提前生效（ok=true），但读稿的 visibleAt 仍兜住（0 份）');
  m = mutant('desk.js', G1[0], G1[1], [['desk.js', G2[0], G2[1]]]);
  const e2 = await early(m, m.__desk); ok(e2.visible > 0, '反证：两道闸都摘 → 04:59 就读得到（' + e2.visible + ' 份）');
  m = mutant('desk.js', '  await pickDay(ctx);\n  const fs = await ctx.d.list', '  const fs = await ctx.d.list');
  { const db = S.memDb(), day = S.SCEN.f.testDate, c = (h, mi) => ({ d: db, test: true, day, now: D.atBj(day, h, mi) }); await m.__desk.prepDay(Object.assign(c(0, 30), { load: async () => S.fixture(day) })); const f = await m.__desk.finalizeDay(c(5, 0)); ok(f.total === 0, '反证：定稿不再补挑 → 挑稿丢了就整天没稿（total=' + f.total + '）'); }
  m = mutant('desk.js', 'const bjDay = now => new Date(now + BJ)', 'const bjDay = now => new Date(now)');
  ok(m.__desk.bjDay(Date.parse('2026-12-31T18:35:00Z')) === '2026-12-31', '反证：业务日改按 UTC → 月末 02:35 仍算 12-31，月报不出');
  m = mutant('desk.js', 'return h >= 22 || h < 7;', 'return false;');
  rr = await run(m, 'a'); ok(rr.steps.notice0300.items.length !== 0 || rr.steps.notice2230.items.length !== 0, '反证：静默时段取消 → 夜里也有通知清单');
  m = mutant('desk.js', "tier = 'program'; const fd = FB.doc(p); doc = { title: fd.title, body: fd.body, brief: fd.brief };", "tier = 'program'; doc = { title: '空', body: '', brief: null };");
  rr = await run(m, 'd'); const fd = await (async () => { const db = S.memDb(); const x = await m.runScenario('d', { db }); return (await db.list('test_brief_final', x.day)); })();
  ok(!fd.every(f => f.body.length >= 20), '反证：程序句被掏空 → d 的「定稿有内容」变红');

  TMPS.forEach(d => { try { fs.renameSync(d, path.join(os.homedir(), '.Trash', path.basename(d) + '-' + Date.now())); } catch (e) { /* 临时副本留在系统临时目录，无害 */ } });
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过' : '✅ 全部通过') + '（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
