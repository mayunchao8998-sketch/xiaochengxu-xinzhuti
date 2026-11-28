// d3260 问088 L381 改问生成分支、L383 长按回退、L384 已压缩分隔线：真云函数存两问→改第一问重答（原支收起、可切回）→回退到回答／问句→压缩此条之前，分隔线里能看到原问题；
// 别人的 sid、客户岗一律拿不到；内页沙盒走同一套真云函数。反证：撤身份核对／撤分支收起／撤回退截断／撤压缩底稿／页面撤岗位白名单，都必须变红
const { S, reset, caller, loadSess, tick, mutate, load } = require('./_d326x.js');
let st = { bad: 0, n: 0 };
const ok = (name, c) => { st.n++; console.log((c ? '  ✅ ' : '  ❌ ') + name); if (!c) st.bad++; };
async function run(ai, tag) {
  reset();
  const call = caller(ai);
  const SID = 'sidHB0000001';
  await call('b', 'assistant', { question: '螺纹库存', sid: SID });
  await call('b', 'assistant', { question: '盘螺库存', sid: SID });
  let o = await call('b', 'histOpen', { sid: SID });
  ok(tag + 'L381 存档两回合，打开不带分支', o.ok && o.data.turns.length === 2 && o.data.turns[0].br === null && o.data.base === 0);
  ok(tag + 'L381 打开带签名，续问接得上', o.ok && !!o.data.turns[0].qs && !!o.data.turns[0].hs);
  // 别人、客户岗
  const ot = await call('s', 'histOpen', { sid: SID });
  ok(tag + 'L381 别的账号打开同一 sid 拿不到', !ot.ok);
  const og = await call('g', 'histOpen', { sid: SID });
  ok(tag + 'L381 客户岗调 histOpen 被拦', !og.ok);
  const ob = await call('s', 'histBranch', { sid: SID, idx: 0, question: '偷改' });
  ok(tag + 'L381 别的账号改问被拒、原会话不动', !ob.ok && S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === SID).turns[0].q === '螺纹库存');
  // 改第一问
  const a0 = o.data.turns[0].text;
  const br = await call('b', 'histBranch', { sid: SID, idx: 0, question: '螺纹 25 库存' });
  ok(tag + 'L381 改问重答成功，回报第 2 支／共 2 支', br.ok && br.data.br && br.data.br.c === 1 && br.data.br.n === 2);
  o = await call('b', 'histOpen', { sid: SID });
  ok(tag + 'L381 新支只留改过的问句，后面的回合随原支收起', o.ok && o.data.turns.length === 1 && o.data.turns[0].q === '螺纹 25 库存' && o.data.turns[0].br.c === 1 && o.data.turns[0].br.n === 2);
  ok(tag + 'L381 新答是服务端现调模型得到的（和原支回答不同）', o.ok && /^第\d+答/.test(o.data.turns[0].text) && o.data.turns[0].text !== a0);
  const pk = await call('b', 'histPick', { sid: SID, idx: 0, k: 0 });
  o = await call('b', 'histOpen', { sid: SID });
  ok(tag + 'L381 切回第 1 支，原两回合原样回来', pk.ok && o.data.turns.length === 2 && o.data.turns[0].q === '螺纹库存' && o.data.turns[1].q === '盘螺库存' && o.data.turns[0].br.c === 0);
  await call('b', 'histPick', { sid: SID, idx: 0, k: 1 });
  o = await call('b', 'histOpen', { sid: SID });
  ok(tag + 'L381 再切到第 2 支，改过的问答还在', o.data.turns.length === 1 && o.data.turns[0].q === '螺纹 25 库存');
  const pbad = await call('b', 'histPick', { sid: SID, idx: 0, k: 7 });
  ok(tag + 'L381 切到不存在的支被拒', !pbad.ok);
  ok(tag + 'L381 改问重答照常占额度（不在免额度清单）', ai._t.NO_QUOTA.indexOf('histBranch') < 0 && ai._t.NO_QUOTA.indexOf('histOpen') >= 0);
  // 分支上限
  for (let i = 0; i < 3; i++) await call('b', 'histBranch', { sid: SID, idx: 0, question: '再改' + i });
  const full = await call('b', 'histBranch', { sid: SID, idx: 0, question: '第六支' });
  ok(tag + 'L381 每句最多 5 支，第 6 支被拒', !full.ok && S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === SID).turns[0].br.alts.length === 5);

  // L383 回退
  const R = 'sidRW0000001';
  for (const q of ['问一', '问二', '问三']) await call('b', 'assistant', { question: q, sid: R });
  const ra = await call('b', 'histRewind', { sid: R, idx: 1, part: 'a' });
  o = await call('b', 'histOpen', { sid: R });
  ok(tag + 'L383 长按回答恢复到这条：留两回合，移除后续 2 条', ra.ok && ra.data.removed === 2 && o.data.turns.length === 2 && o.data.turns[1].q === '问二');
  const rq = await call('b', 'histRewind', { sid: R, idx: 1, part: 'q' });
  o = await call('b', 'histOpen', { sid: R });
  ok(tag + 'L383 长按问句恢复到这条：这句的回答也移除（1 条），存档只剩它之前', rq.ok && rq.data.removed === 1 && o.data.turns.length === 1 && o.data.turns[0].q === '问一');
  const rx = await call('s', 'histRewind', { sid: R, idx: 0, part: 'a' });
  ok(tag + 'L383 别的账号回退被拒', !rx.ok && S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === R).turns.length === 1);

  // L384 压缩
  const P = 'sidPK0000001';
  for (const q of ['甲问', '乙问', '丙问']) await call('b', 'assistant', { question: q, sid: P });
  const pb = await call('b', 'histPack', { sid: P, idx: 2, dir: 'before' });
  o = await call('b', 'histOpen', { sid: P });
  ok(tag + 'L384 压缩此条之前：上下文只剩这条，分隔线记 2 条', pb.ok && pb.data.n === 2 && o.data.turns.length === 1 && o.data.turns[0].q === '丙问' && o.data.packs.length === 1 && o.data.packs[0].n === 2 && o.data.packs[0].pos === 0);
  ok(tag + 'L384 点分隔线能看到被压缩的原问题', o.data.packs[0].qs.map(x => x.q).join('|') === '甲问|乙问');
  await call('b', 'assistant', { question: '丁问', sid: P });
  const pa = await call('b', 'histPack', { sid: P, idx: 0, dir: 'after' });
  o = await call('b', 'histOpen', { sid: P });
  ok(tag + 'L384 压缩此条之后：两处压缩都在，底稿不丢', pa.ok && o.data.turns.length === 1 && o.data.packs.reduce((a, p) => a + p.n, 0) === 3);
  const px = await call('s', 'histPack', { sid: P, idx: 0, dir: 'before' });
  ok(tag + 'L384 别的账号压缩被拒', !px.ok);

  // 内页沙盒：同一套真云函数
  const S2 = 'sidPG0000001';
  await call('b', 'assistant', { question: '页一', sid: S2 });
  await call('b', 'assistant', { question: '页二', sid: S2 });
  let { pg, calls } = loadSess({ role: 'boss', ask: (a, d) => call('b', a, d) });
  pg.onLoad({ sid: S2 }); await tick();
  ok(tag + '内页：一问一答各两条，问句可点', pg.data.ready && !pg.data.err && pg.data.items.filter(x => x.k === 'q').length === 2 && pg.data.items.filter(x => x.k === 'a').length === 2);
  pg.editQ({ currentTarget: { dataset: { i: 0 } } });
  ok(tag + '内页 L381：点问句进编辑态，原话带进去', pg.data.editIdx === 0 && pg.data.editText === '页一');
  pg.editInput({ detail: { value: '页一改' } }); await pg.reask(); await tick();
  const q0 = pg.data.items.find(x => x.k === 'q');
  ok(tag + '内页 L381：重问后出分支切换，当前 2／共 2', q0 && q0.text === '页一改' && q0.br && q0.br.cur === 2 && q0.br.tot === 2);
  await pg.brGo({ currentTarget: { dataset: { i: 0, k: 0 } } }); await tick();
  ok(tag + '内页 L381：点上一个分支切回原问答', pg.data.items.filter(x => x.k === 'q').length === 2 && pg.data.items[0].text === '页一' && pg.data.items[0].br.cur === 1);
  pg.hold({ currentTarget: { dataset: { id: 'a0', i: 0, part: 'a' } } });
  ok(tag + '内页 L383：长按出回退菜单、这条描边', pg.data.menu && pg.data.hl === 'a0');
  await pg.menuDo({ currentTarget: { dataset: { op: 'rew' } } }); await tick();
  ok(tag + '内页 L383（问088补 L386 改：恢复到这一轮开头，这一轮连同后续一并移除）：显示移除 3 条', !pg.data.menu && pg.data.rest && pg.data.rest.n === 3 && pg.data.items.filter(x => x.k === 'q').length === 1);
  await call('b', 'assistant', { question: '页一', sid: S2 });   // 恢复到这一轮开头后整段已空，重新补一问作为被压缩的那条
  await call('b', 'assistant', { question: '页三', sid: S2 });
  await pg.load();
  pg.hold({ currentTarget: { dataset: { id: 'q1', i: 1, part: 'q' } } });
  await pg.menuDo({ currentTarget: { dataset: { op: 'before' } } }); await tick();
  ok(tag + '内页 L343：压缩前先弹重点半屏，没点压缩之前不发请求', pg.data.focusShow && !calls.ask.some(c => c[0] === 'histPack'));
  await pg.focusOk(); await tick();
  const dv = pg.data.items.find(x => x.k === 'p');
  ok(tag + '内页 L384：压缩此条之前出分隔线「已压缩 1 条」', dv && dv.n === 1 && pg.data.items[0].k === 'p');
  pg.packOpen({ currentTarget: { dataset: { id: dv && dv.id } } });
  ok(tag + '内页 L384：点分隔线半屏列出原问题', pg.data.packShow && pg.data.pack.qs[0].q === '页一');
  // 客户岗、名单外不发请求
  ({ pg, calls } = loadSess({ role: 'guest', ask: (a, d) => call('g', a, d) }));
  pg.onLoad({ sid: S2 }); await tick();
  ok(tag + '内页：客户岗进来空着、不发请求', pg.data.err && calls.ask.length === 0 && !pg.data.canAsk);
  ({ pg, calls } = loadSess({ role: 'boss', ask: (a, d) => call('s', a, d) }));
  pg.onLoad({ sid: S2 }); await tick();
  ok(tag + '内页：换个账号拿同一 sid 打不开', pg.data.err === true);
}
(async () => {
  const log = console.log;
  const ai = load('cloudfunctions/ai/index.js');
  await run(ai, '');
  console.log('--- 反证 ---');
  await mutate(st, run, 'cloudfunctions/ai/histx.js', [
    ['撤身份核对（own 不认 openid）', "if (!x || x.openid !== me._openid || x.scope !== HIST.scopeOf(me) || x.kind === 'share') return null;", "if (!x) { const r2 = await coll.where({ sid: String(sid) }).limit(1).get(); return ((r2 && r2.data) || [])[0] || null; }"],
    ['撤分支收起（原支不进 alts）', 'br.alts[br.c] = { t: bare(cur), tail: turns.slice(i + 1).map(cp) };   // 当前这支收起来', ''],
    ['撤回退截断', "turns: turns.slice(0, keep), packs, sum", "turns, packs, sum"],
    ['撤压缩底稿（只删不留）', "turns: (dir === 'before' ? inner.concat(gone.map(t => bare(t))) : gone.map(t => bare(t)).concat(inner))", "turns: []"]
  ], log);
  await mutate(st, run, 'cloudfunctions/ai/index.js', [
    ['改问重答挪进免额度清单', "'histOpen', 'histPick'", "'histOpen', 'histBranch', 'histPick'"]
  ], log);
  // 页面侧：撤岗位白名单，客户岗也会去请求
  const before = st.bad; console.log = () => {};
  try {
    reset(); const call = caller(ai); await call('b', 'assistant', { question: '页一', sid: 'sidPG0000001' });
    const { pg, calls } = loadSess({ role: 'guest', ask: (a, d) => call('g', a, d) }, [['if (INNER.indexOf(role) < 0)', 'if (false)']]);
    pg.onLoad({ sid: 'sidPG0000001' }); await tick();
    if (calls.ask.length === 0) st.bad++;
  } catch (e) { st.bad++; }
  console.log = log; const red = st.bad === before; st.bad = before; st.n++;
  console.log((red ? '  ✅ ' : '  ❌ ') + '反证：页面撤岗位白名单 → 客户岗会发请求（说明白名单真在拦）'); if (!red) st.bad++;
  console.log(st.bad ? '失败 ' + st.bad : '全部通过 ' + st.n);
  process.exit(st.bad ? 1 : 0);
})();
