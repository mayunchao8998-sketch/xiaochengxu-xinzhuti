// d3262 问088 L388 分享给同事与共享给我的：站内只分享给同单位的业务经理、领导（公司领导看全公司）；接收人按自己岗位脱敏；
// 「仅看」不能接着问、不能复制；「可编辑」复制到接收人名下接着问，原主人会话不动；接收人或原主人换岗、换单位、原会话删了就看不到；库管、客户拿不到。
// 反证：撤同单位核对／撤接收人身份核对／撤原主人身份核对／仅看也能复制／共享不脱敏／分享名单放进库管，都必须变红
const path = require('path');
const { S, reset, caller, loadSess, tick, mutate, load } = require('./_d326x.js');
const { loadPage } = require('./_n15_fake.js');
let st = { bad: 0, n: 0 };
const ok = (name, c) => { st.n++; console.log((c ? '  ✅ ' : '  ❌ ') + name); if (!c) st.bad++; };
const MONEY = '螺纹单价 3,560.00 元，毛利 12.500 万元，在库 86.400 吨。';
async function run(ai, tag) {
  reset();
  const call = caller(ai);
  const X = 'sidSH0000001';
  await call('s', 'assistant', { question: '这单能挣多少', sid: X });
  const xs = S.ai_sessions.find(x => x.sid === X && x.kind !== 'curobj'); xs.turns[0].text = MONEY;
  const cd = await call('s', 'histShareCands');
  const ids = cd.ok ? cd.data.list.map(c => c.id).sort().join(',') : '';
  ok(tag + 'L388 候选名单：同单位业务经理、本单位领导、公司领导；不含外单位、库管、客户、自己', ids === 'b,b2,s2');
  ok(tag + 'L388 候选名单只给名字和岗位标签，不给 openid', cd.ok && cd.data.list.every(c => Object.keys(c).sort().join() === 'id,name,tag' && !/^o-/.test(c.id)) && cd.data.list.find(c => c.id === 'b').tag === '公司领导');
  const bad3 = await call('s', 'histShare', { sid: X, to: 's3', mode: 'view' });
  const badk = await call('s', 'histShare', { sid: X, to: 'k', mode: 'view' });
  const badm = await call('s', 'histShare', { sid: X, to: 's2', mode: 'admin' });
  ok(tag + 'L388 分给外单位、库管、乱填档位一律被拒', !bad3.ok && !badk.ok && !badm.ok);
  const sv = await call('s', 'histShare', { sid: X, to: 's2', mode: 'view' });
  const se = await call('s', 'histShare', { sid: X, to: 'b', mode: 'edit' });
  ok(tag + 'L388 分享成功（仅看给同事、可编辑给公司领导）', sv.ok && se.ok);
  const sx = await call('s3', 'histShare', { sid: X, to: 's', mode: 'view' });
  ok(tag + 'L388 拿别人的 sid 去分享被拒', !sx.ok);
  // 接收人
  const l2 = await call('s2', 'histShared');
  const it = l2.ok && l2.data.list[0];
  ok(tag + 'L388 共享给我的：同事看到一条、标仅看、带来源人', l2.ok && l2.data.list.length === 1 && it.mode === 'view' && it.who === '人s' && !!it.key);
  const g2 = await call('s2', 'histSharedGet', { key: it && it.key });
  ok(tag + 'L388 业务经理打开共享：钱数按自己岗位打码', g2.ok && !/3,560|12\.500/.test(g2.data.turns[0].text) && /86\.400/.test(g2.data.turns[0].text));
  const f2 = await call('s2', 'histSharedFork', { key: it && it.key });
  ok(tag + 'L388 仅看的不能复制到自己名下', !f2.ok && !S.ai_sessions.some(x => x.openid === 'o-s2' && x.kind !== 'share'));
  const l3 = await call('s3', 'histShared');
  const g3 = await call('s3', 'histSharedGet', { key: it && it.key });
  ok(tag + 'L388 外单位的人拿同一个 key 看不到', l3.ok && l3.data.list.length === 0 && !g3.ok);
  const gk = await call('k', 'histShared');
  const gg = await call('g', 'histSharedGet', { key: it && it.key });
  ok(tag + 'L388 库管、客户调共享接口被拦', !gk.ok && !gg.ok);
  // 可编辑
  const lb = await call('b', 'histShared');
  const kb = lb.ok && lb.data.list[0] && lb.data.list[0].key;
  const gb = await call('b', 'histSharedGet', { key: kb });
  ok(tag + 'L388 公司领导打开共享：钱数原样、标可编辑', gb.ok && gb.data.mode === 'edit' && /3,560\.00 元/.test(gb.data.turns[0].text));
  const fb = await call('b', 'histSharedFork', { key: kb });
  const mine = fb.ok && S.ai_sessions.find(x => x.sid === fb.data.sid && x.kind !== 'curobj');
  ok(tag + 'L388 可编辑：复制到自己名下、上文照原样摆（base＝0）、记来自', mine && mine.openid === 'o-b' && mine.base === 0 && mine.turns.length === 1 && mine.from.sid === X);
  const ob = await call('b', 'histOpen', { sid: fb.data && fb.data.sid });
  await call('b', 'assistant', { question: '那再压一压价呢', sid: fb.data && fb.data.sid, history: [{ role: 'user', content: ob.data.turns[0].q, sig: ob.data.turns[0].qs }, { role: 'assistant', content: ob.data.turns[0].text, sig: ob.data.turns[0].hs }] });
  ok(tag + 'L388 可编辑：接着问只进自己那份，原主人会话不动', S.ai_sessions.find(x => x.sid === fb.data.sid).turns.length === 2 && S.ai_sessions.find(x => x.sid === X && x.openid === 'o-s').turns.length === 1);
  const ox = await call('s', 'histOpen', { sid: fb.data && fb.data.sid });
  ok(tag + 'L388 原主人打不开接收人的复制件', !ox.ok);
  // 换岗、换单位、删除
  const u2 = S.users.find(u => u._id === 's2'); u2.orgUnit = '华东分公司';
  const l2b = await call('s2', 'histShared');
  ok(tag + 'L388 接收人换单位后看不到', l2b.ok && l2b.data.list.length === 0);
  u2.orgUnit = '国贸分公司';
  const l2c = await call('s2', 'histShared');
  ok(tag + 'L388 换回原单位又看得到（按身份核，不是删记录）', l2c.ok && l2c.data.list.length === 1);
  const u1 = S.users.find(u => u._id === 's'); u1.role = 'keeper';
  const l2d = await call('s2', 'histShared');
  const g2d = await call('s2', 'histSharedGet', { key: it && it.key });
  ok(tag + 'L388 原主人换岗后接收人看不到、打不开', l2d.ok && l2d.data.list.length === 0 && !g2d.ok);
  u1.role = 'sales';
  await call('s', 'histDel', { sid: X });
  const l2e = await call('s2', 'histShared');
  ok(tag + 'L388 原主人删了会话，共享随之看不到', l2e.ok && l2e.data.list.length === 0);
  // 页面
  const Y = 'sidSH0000002';
  await call('s', 'assistant', { question: '螺纹库存', sid: Y });
  await call('s', 'histShare', { sid: Y, to: 's2', mode: 'view' });
  const ky = (await call('s2', 'histShared')).data.list[0].key;
  let v = loadSess({ role: 'sales', ask: (a, d) => call('s2', a, d) });
  v.pg.onLoad({ k: ky }); await tick();
  ok(tag + 'L388 内页仅看：摆出内容、不出输入栏', v.pg.data.ready && !v.pg.data.err && v.pg.data.items.length === 2 && v.pg.data.canAsk === false && v.pg.data.ro === true);
  v.pg.editQ({ currentTarget: { dataset: { i: 0 } } });
  v.pg.hold({ currentTarget: { dataset: { id: 'a0', i: 0, part: 'a' } } });
  v.pg.setData({ input: '偷问一句' }); v.pg.send(); await tick();
  ok(tag + 'L388 内页仅看：点问句、长按、发消息都不动作、不发请求', v.pg.data.editIdx === -1 && !v.pg.data.menu && v.calls.ask.length === 1);
  await call('s', 'histShare', { sid: Y, to: 'b', mode: 'edit' });
  const kby = (await call('b', 'histShared')).data.list.find(x => x.sid === Y).key;
  v = loadSess({ role: 'boss', ask: (a, d) => call('b', a, d) });
  v.pg.onLoad({ k: kby }); await tick();
  ok(tag + 'L388 内页可编辑：出输入栏', v.pg.data.canAsk === true);
  v.pg.setData({ input: '接着问' }); await v.pg.send(); await tick();
  const seq = v.calls.ask.map(c => c[0]).join('>');
  const last = v.calls.ask[v.calls.ask.length - 1];
  ok(tag + 'L388 内页可编辑：先复制到自己名下，再带新 sid 接着问', seq === 'histSharedGet>histSharedFork>histOpen>assistant>histOpen' && last && /^f/.test(String(v.pg._sid)) && v.calls.ask[3][1].sid === v.pg._sid);
  // 列表页：页签、分享半屏
  let P = loadPage('miniprogram/pages/aiask/hist/index.js', { role: 'sales', ask: (a, d) => call('s2', a, d) });
  P.pg.onLoad(); await tick();
  P.pg.tabGo({ currentTarget: { dataset: { t: 3 } } }); await tick();
  ok(tag + 'L388 列表页：共享给我的页签列出、标仅看、带来源人', P.pg.data.canSh && P.pg.data.tab === 3 && P.pg.data.shared.length === 1 && P.pg.data.shared[0].mode === '仅看' && /来自 人s/.test(P.pg.data.shared[0].t));
  P = loadPage('miniprogram/pages/aiask/hist/index.js', { role: 'sales', ask: (a, d) => call('s', a, d) });
  P.pg.onLoad(); await tick();
  await P.pg.askSh({ currentTarget: { dataset: { sid: Y } } }); await tick();
  const iS2 = P.pg.data.cands.findIndex(c => c.id === 's2');
  P.pg.shPick({ currentTarget: { dataset: { i: iS2 } } }); P.pg.shMode({ currentTarget: { dataset: { m: 1 } } });
  await P.pg.shDo(); await tick();
  const sh = P.calls.ask.filter(c => c[0] === 'histShare').pop();
  ok(tag + 'L388 列表页：选同事、选可编辑、点分享，提示已分享', P.pg.data.shShow === false && sh && sh[1].to === 's2' && sh[1].mode === 'edit' && P.calls.toast.indexOf('已分享') >= 0);
  P = loadPage('miniprogram/pages/aiask/hist/index.js', { role: 'keeper', ask: (a, d) => call('k', a, d) });
  P.pg.onLoad(); await tick();
  P.pg.tabGo({ currentTarget: { dataset: { t: 3 } } }); P.pg.askSh({ currentTarget: { dataset: { sid: Y } } }); await tick();
  ok(tag + 'L388 列表页：库管没有页签和分享、不发请求', !P.pg.data.canSh && P.pg.data.tab === 0 && !P.calls.ask.some(c => /^histShare/.test(c[0])));
}
(async () => {
  const log = console.log;
  const ai = load('cloudfunctions/ai/index.js');
  await run(ai, '');
  console.log('--- 反证 ---');
  await mutate(st, run, 'cloudfunctions/ai/histx.js', [
    ['撤同单位核对', "return String(u.orgUnit || '') === String(me.orgUnit || '');", 'return true;'],
    ['撤接收人身份核对', "&& s.toScope === HIST.scopeOf(me))", ')'],
    ['撤原主人身份核对', "if (!ownerNow || HIST.scopeOf(ownerNow) !== s.ownerScope) return null;", ''],
    ['仅看也能复制', "if (!p || p.s.mode !== 'edit') return null;", 'if (!p) return null;'],
    ['共享不脱敏', 'turns: (p.x.turns || []).map(t => scrubShare(me, view(t))), packs: []', 'turns: (p.x.turns || []).map(t => view(t)), packs: []']   // 2026-10-24 隔离审查后共享改走 scrubShare，锚点同步，撤修内容不变
  ], log);
  await mutate(st, run, 'cloudfunctions/ai/index.js', [
    ['分享名单放进库管', "histShared:   ['boss', 'sales', 'admin'],", "histShared:   ['boss', 'sales', 'admin', 'keeper'],"]
  ], log);
  console.log(st.bad ? '失败 ' + st.bad : '全部通过 ' + st.n);
  process.exit(st.bad ? 1 : 0);
})();
