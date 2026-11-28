// -*- coding: utf-8 -*-
// d7916 · 问1093-05：问AI 等待步骤由服务端真实工具调用驱动（liveprog.js）。
//   绿：真跑完的工具按序记步；被拒／程序兜底／坏 rid 不记；只有本人读得到；finish 后删掉。
//   反证（撤闸必红）：撤掉「本人才读」→ 串号变红；撤掉「denied/prog 不记」→ 假步骤变红；前端不再有定时推进与关键词猜步。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), Module = require('module');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'liveprog.js');
const load = mut => { const m = new Module(SRC, null); m.filename = SRC; m.paths = Module._nodeModulePaths(path.dirname(SRC)); m._compile(mut(fs.readFileSync(SRC, 'utf8')), SRC); return m.exports; };
function fakeDb() {
  const store = {};
  const coll = () => ({ doc: id => ({
    set: async ({ data }) => { store[id] = JSON.parse(JSON.stringify(data)); return {}; },
    update: async ({ data }) => { if (!store[id]) throw new Error('NOT_EXIST'); Object.assign(store[id], JSON.parse(JSON.stringify(data))); return {}; },
    get: async () => { if (!store[id]) throw new Error('NOT_EXIST'); return { data: store[id] }; },
    remove: async () => { delete store[id]; return {}; } }) });
  return { store, db: () => ({ collection: coll, createCollection: async () => ({}) }) };
}
async function suite(LP) {
  const bad = []; const t = (n, c) => { console.log((c ? '  ✓ ' : '  ✗ ') + n); if (!c) bad.push(n); };
  const F = fakeDb(), rid = 'abcd1234efgh';
  const lp = LP.make(F, 'o-me', rid);
  lp.step({ tool: 'getStock', result: { table: [1, 2, 3] } });
  lp.step({ tool: 'getOutbound', denied: true });
  lp.step({ tool: 'getPlans', prog: true, result: { table: [1] } });
  lp.step({ tool: 'getOutbound', result: { table: [] } });
  await new Promise(r => setTimeout(r, 20));
  const r1 = await LP.read(F, 'o-me', rid);
  t('真跑完的两个工具按序记步，被拒与程序兜底的不记', r1.steps.length === 2 && r1.steps[0].tool === 'getStock' && r1.steps[0].n === 3 && r1.steps[1].tool === 'getOutbound');
  t('步骤里只有工具名、行数、用时（没有数据内容）', Object.keys(r1.steps[0]).sort().join() === 'ms,n,tool');
  const r2 = await LP.read(F, 'o-other', rid);
  t('别人拿这个 rid 读不到', r2.steps.length === 0);
  t('坏 rid 不建', LP.make(F, 'o-me', 'x') === null && LP.make(F, 'o-me', '../../x') === null);
  await lp.finish();
  t('回答回来后这条被收掉', (await LP.read(F, 'o-me', rid)).steps.length === 0);
  return bad;
}
(async () => {
  const bad = await suite(load(s => s));
  const red = async (name, mut) => { const b = await suite(load(mut)); console.log((b.length ? '  ✅ ' : '  ❌ ') + '反证：' + name + (b.length ? '→ 变红 ' + b.length : '→ 仍绿（失效）')); if (!b.length) bad.push('反证失效：' + name); };
  await red('撤掉「只有本人读」', s => s.replace('d.openid !== openid', 'false'));
  await red('撤掉「被拒／兜底不记」', s => s.replace("o.denied || o.prog || ", ''));
  await red('不收尾', s => s.replace('await db.collection(COLL).doc(id(rid)).remove();', ''));
  const fe = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'index.js'), 'utf8');
  const w7 = fe.slice(fe.indexOf('  w7Wait('), fe.indexOf('  w7WaitStop()'));
  const noGuess = !/WAIT_KEYS/.test(w7) && !/1500/.test(w7) && /aiProg/.test(fe);
  console.log((noGuess ? '  ✓ ' : '  ✗ ') + '前端 w7Wait 不再按关键词猜步、不再 1500ms 定时推进，改取 aiProg');
  if (!noGuess) bad.push('前端仍在猜');
  // 取步一次失败后轮询不能停（审核补：askFull reject 后 _w7busy 须复位，下一秒仍会取）
  process.on('unhandledRejection', () => {});   // 反证变体里没 catch 的 reject 不让进程崩，靠断言判红
  const pollSurvives = async src => {
    const i0 = src.indexOf('  w7Wait('), i1 = src.indexOf('  w7WaitStop()'), i2 = src.indexOf('\n', i1);
    const ticks = []; let calls = 0;
    const askFull = () => { calls++; return calls === 1 ? Promise.reject(new Error('net')) : Promise.resolve({ ok: true, data: { steps: [] } }); };
    const setInterval = fn => { ticks.push(fn); return ticks.length; };
    const obj = new Function('askFull', 'setInterval', 'clearInterval', 'TOOL_NAME', 'Date', 'return ({' + src.slice(i0, i2) + '})')(askFull, setInterval, () => {}, {}, Date);
    obj.setData = () => {}; obj.w7Wait('q', 'r1');
    const poll = ticks[1]; poll(); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
    poll(); await new Promise(r => setImmediate(r));
    return calls >= 2;
  };
  const alive = await pollSurvives(fe);
  console.log((alive ? '  ✓ ' : '  ✗ ') + '取步 reject 一次后下一秒仍会再取');
  if (!alive) bad.push('取步失败后轮询停住');
  const dead = await pollSurvives(fe.replace(".catch(() => { this._w7busy = false; })", ''));
  console.log((!dead ? '  ✅ ' : '  ❌ ') + '反证：撤掉 catch 复位→' + (!dead ? '变红' : '仍绿（失效）'));
  if (dead) bad.push('反证失效：撤 catch 仍绿');
  console.log(bad.length ? '❌ 失败 ' + bad.length + '：' + bad.join('；') : '✅ 全部通过（含反证）');
  process.exit(bad.length ? 1 : 0);
})();
