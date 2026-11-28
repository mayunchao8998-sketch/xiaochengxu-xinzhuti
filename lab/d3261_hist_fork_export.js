// d3261 问088 L385 另起一支、L387 历史会话导出：另起一支复制当前这支、头部记「来自」、列表并在父行下面缩进；导出按岗位脱敏钱数（业务经理、分公司领导打码，公司领导、运维原样），库管、客户拿不到。
// 反证：撤 base（上文又摆出来）／撤 from／撤脱敏／导出名单放进库管／列表撤父子合并，都必须变红
const path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { S, reset, caller, loadSess, tick, mutate, load } = require('./_d326x.js');
const { loadPage } = require('./_n15_fake.js');
// 问1226-11：ai_sessions 里同一 sid 另有一份「版本指针」文档（kind／cur，无 turns），按 sid 找会撞上它；只认带 turns 的会话文档，断言一个没动
let st = { bad: 0, n: 0 };
const ok = (name, c) => { st.n++; console.log((c ? '  ✅ ' : '  ❌ ') + name); if (!c) st.bad++; };
let HIST_PG = 'miniprogram/pages/aiask/hist/index.js';   // 反证时换成改过的副本
const MONEY = '螺纹单价 3,560.00 元，毛利 12.500 万元，¥4200，在库 86.400 吨。';
async function run(ai, tag) {
  reset();
  const call = caller(ai);
  // L385
  const F = 'sidFK0000001';
  await call('b', 'assistant', { question: '螺纹库存', sid: F });
  await call('b', 'assistant', { question: '盘螺库存', sid: F });
  const fk = await call('b', 'histFork', { sid: F });
  const nsid = fk.ok && fk.data.sid;
  ok(tag + 'L385 另起一支成功，给新 sid', fk.ok && /^[A-Za-z0-9_-]{8,40}$/.test(String(nsid)) && nsid !== F);
  let o = await call('b', 'histOpen', { sid: nsid });
  ok(tag + 'L385 新会话带上文两回合、上文不再摆出来（base＝2）', o.ok && o.data.turns.length === 2 && o.data.base === 2);
  ok(tag + 'L385 头部记「来自」原会话', o.ok && o.data.from && o.data.from.sid === F && o.data.from.title === '螺纹库存');
  ok(tag + 'L385 原会话不动', S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === F && Array.isArray(x.turns)).turns.length === 2);
  await call('b', 'assistant', { question: '换个思路看线材', sid: nsid, history: o.data.turns.map(t => [{ role: 'user', content: t.q, sig: t.qs }, { role: 'assistant', content: t.text, sig: t.hs }]).reduce((a, b) => a.concat(b), []) });
  const fs3 = S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === nsid && Array.isArray(x.turns));
  ok(tag + 'L385 在新支上接着问，追加到新会话、原会话仍两回合', fs3 && fs3.turns.length === 3 && S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === F && Array.isArray(x.turns)).turns.length === 2);
  const l = await call('b', 'histList');
  const kid = l.ok && l.data.list.find(x => x.sid === nsid);
  ok(tag + 'L385 列表里新支标题取它自己的第一句新问题、带来源', kid && kid.title === '换个思路看线材' && kid.from === F);
  const fo = await call('s', 'histFork', { sid: F });
  ok(tag + 'L385 别的账号另起别人的会话被拒', !fo.ok);
  const fg = await call('g', 'histFork', { sid: F });
  ok(tag + 'L385 客户岗调另起一支被拦', !fg.ok);
  // 列表页：父子合并
  let P = loadPage(HIST_PG, { role: 'boss', ask: (a, d) => call('b', a, d) });
  P.pg.onLoad(); await tick();
  const rows = (P.pg.data.groups[0] || {}).rows || [];
  const pi = rows.findIndex(r => r.sid === F), ci = rows.findIndex(r => r.sid === nsid);
  ok(tag + 'L385 列表页：新支并在父行下面缩进，父行带分支数 1', pi >= 0 && ci === pi + 1 && rows[ci].sub === true && rows[pi].nb === 1);
  // 内页：来自胶囊、继承的上文不摆
  const s1 = loadSess({ role: 'boss', ask: (a, d) => call('b', a, d) });
  s1.pg.onLoad({ sid: nsid }); await tick();
  ok(tag + 'L385 内页：头部「来自」胶囊，只摆新问的一问一答', s1.pg.data.from === '螺纹库存' && s1.pg.data.items.filter(x => x.k === 'q').length === 1 && s1.pg.data.items[0].text === '换个思路看线材');
  P.pg.doFork({ currentTarget: { dataset: { sid: F } } }); await tick();
  const gone = P.calls.go.pop();
  ok(tag + 'L385 列表页点「另起一支」后进新会话内页', gone && /^\/pages\/aiask\/hist\/sess\/index\?sid=f[0-9a-f]{24}$/.test(gone[1]));

  // L387 导出
  const X = 'sidEX0000001';
  await call('s', 'assistant', { question: '这单能挣多少', sid: X });
  const xs = S.ai_sessions.find(x => x.kind !== 'curobj' && x.sid === X && Array.isArray(x.turns));
  xs.turns[0].text = MONEY; xs.turns[0].cells = [{ k: '单价（元）', v: '3,560.00' }, { k: '在库（吨）', v: '86.400' }];
  const es = await call('s', 'histExport', { sid: X });
  ok(tag + 'L387 业务经理导出：钱数打码、吨数照留', es.ok && !/3,560|12\.500|4200/.test(es.data.text) && /86\.400/.test(es.data.text) && /\*\*\*/.test(es.data.text));
  ok(tag + 'L387 业务经理导出：金额数格打码，吨数数格照留', es.ok && /单价（元）：\*\*\*/.test(es.data.text) && /在库（吨）：86\.400/.test(es.data.text));
  ok(tag + 'L387 导出回报消息条数、字数，末行「内容由AI生成」', es.ok && es.data.n === 2 && es.data.chars > 10 && /内容由AI生成$/.test(es.data.text));
  const eo = await call('b', 'histExport', { sid: X });
  ok(tag + 'L387 公司领导导出别人的会话也拿不到', !eo.ok);
  // 同一份存档放到不同岗位名下导出
  const HIST = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'history.js'));
  const asOf = (id, sid) => { const u = S.users.find(v => v._id === id); const me = Object.assign({}, u); S.ai_sessions.push(Object.assign(JSON.parse(JSON.stringify(xs)), { _id: 'cp' + id, sid, openid: u._openid, role: u.role, scope: HIST.scopeOf(me) })); };
  asOf('b', 'sidEX000000b'); asOf('a', 'sidEX000000a'); asOf('b2', 'sidEX00000b2'); asOf('k', 'sidEX000000k'); asOf('g', 'sidEX000000g');
  const eb = await call('b', 'histExport', { sid: 'sidEX000000b' });
  ok(tag + 'L387 公司领导导出：钱数原样', eb.ok && /3,560\.00 元/.test(eb.data.text) && /单价（元）：3,560\.00/.test(eb.data.text));
  const ea = await call('a', 'histExport', { sid: 'sidEX000000a' });
  ok(tag + 'L387 运维导出：钱数原样', ea.ok && /3,560\.00 元/.test(ea.data.text));
  const eb2 = await call('b2', 'histExport', { sid: 'sidEX00000b2' });
  ok(tag + 'L387 分公司领导导出：钱数打码', eb2.ok && !/3,560/.test(eb2.data.text));
  const ek = await call('k', 'histExport', { sid: 'sidEX000000k' });
  ok(tag + 'L387 库管不在导出名单', !ek.ok);
  const eg = await call('g', 'histExport', { sid: 'sidEX000000g' });
  ok(tag + 'L387 客户岗导出被拦', !eg.ok);
  // 列表页导出：业务经理有按钮、复制的是服务端打好码的文字；库管没按钮也不发请求
  let clip = null;
  P = loadPage(HIST_PG, { role: 'sales', ask: (a, d) => call('s', a, d) }, { setClipboardData: o => { clip = o.data; o.success && o.success(); } });
  P.pg.onLoad(); await tick();
  await P.pg.askEx({ currentTarget: { dataset: { sid: X, title: '这单能挣多少' } } }); await tick();
  ok(tag + 'L387 列表页：导出半屏出数格（消息 2 条）', P.pg.data.canEx && P.pg.data.exShow && P.pg.data.ex.n === 2 && P.pg.data.ex.chars > 0);
  P.pg.exCopy();
  ok(tag + 'L387 列表页：复制文本＝服务端打码后的文字，提示「已复制到剪贴板」', clip && !/3,560/.test(clip) && P.pg.data.toastx === '已复制到剪贴板' && !P.pg.data.exShow);
  clearTimeout(P.pg._tx);
  P = loadPage(HIST_PG, { role: 'keeper', ask: (a, d) => call('k', a, d) });
  P.pg.onLoad(); await tick();
  P.pg.askEx({ currentTarget: { dataset: { sid: 'sidEX000000k' } } }); await tick();
  ok(tag + 'L387 列表页：库管没有导出、不发请求', !P.pg.data.canEx && !P.calls.ask.some(c => c[0] === 'histExport'));
}
(async () => {
  const log = console.log;
  const ai = load('cloudfunctions/ai/index.js');
  await run(ai, '');
  console.log('--- 反证 ---');
  await mutate(st, run, 'cloudfunctions/ai/histx.js', [
    ['撤 base（上文又摆出来）', 'base: showAll ? 0 : turns.length', 'base: 0'],
    ['撤「来自」', "from: { sid: String(src.sid || ''), title:", "from0: { sid: String(src.sid || ''), title:"],
    ['撤脱敏（谁都原样）', "const fullMoney = me => !!me && (me.role === 'admin' || (me.role === 'boss' && isFullUnit(me.orgUnit)));", 'const fullMoney = me => true;'],
    ['分公司领导也原样', "(me.role === 'boss' && isFullUnit(me.orgUnit))", "me.role === 'boss'"],
    ['另起一支不认本人', 'async function forkOwn(coll, me, sid) { const x = await own(coll, me, sid);', "async function forkOwn(coll, me, sid) { const x = ((await coll.where({ sid: String(sid) }).limit(1).get()).data || [])[0];"]
  ], log);
  await mutate(st, run, 'cloudfunctions/ai/index.js', [
    ['导出名单放进库管', "histExport:   ['boss', 'admin', 'sales'],", "histExport:   ['boss', 'admin', 'sales', 'keeper'],"]
  ], log);
  // 列表页撤父子合并：换掉页面源码重跑同一套
  const fs = require('fs'), f = path.join(__dirname, '..', 'miniprogram/pages/aiask/hist/index.js'), src0 = fs.readFileSync(f, 'utf8');
  const anchor = 'if (this.data.inner && x.from && sids[x.from] && x.from !== x.sid) return;';
  const n0 = st.n, b0 = st.bad;
  if (src0.indexOf(anchor) < 0) { st.n = n0 + 1; st.bad = b0 + 1; console.log('  ❌ 反证锚点没找到：列表页父子合并'); }
  else {
    const os = require('os'), tmp = path.join(os.tmpdir(), 'd3261_hist_mut.js');   // 副本放仓库外的临时目录，不进仓
    fs.writeFileSync(tmp, src0.split(anchor).join(''));
    HIST_PG = path.relative(path.join(__dirname, '..'), tmp);
    console.log = () => {};
    try { await run(ai, 'M:'); } catch (e) { st.bad++; }
    console.log = log; HIST_PG = 'miniprogram/pages/aiask/hist/index.js';
    const red = st.bad > b0; st.bad = b0; st.n = n0 + 1;
    console.log((red ? '  ✅ ' : '  ❌ ') + '反证：列表页撤父子合并 → 变红'); if (!red) st.bad++;
  }
  console.log(st.bad ? '失败 ' + st.bad : '全部通过 ' + st.n);
  process.exit(st.bad ? 1 : 0);
})();
