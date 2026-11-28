// d1740 · 2026-10-10 T 路（Codex 终审 P1-2）：停写闸逐动作表驱动。对 shared/writegate.js 动作表里每个敏感动作（钱、库存、身份、AI 业务写）
// 在 api / settle / export / aitrade 四个入口各发一次最小请求，三态：
//   全停（entry.paused）→ 回「系统维护中，稍后再试」且库里除 switches 外零变化；开关读失败（超时）→ 同；单停（pause.<动作>）→ 只停它；
//   开（paused:false）→ 不回维护中。再证读、现场事实、闻喜库作业、非敏感写在全停下不回维护中。
// 撤修：D1740_REVERT=1 把四个入口的闸行在内存里去掉再跑，必须红（见 d1740_undo）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const H = require('./d1740_common');
const { S, as, WG, M, snap, U } = H;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d1740】停写闸逐动作表驱动');
  const calls = H.entries();   // [{ fn, action, cls, call(): Promise<resp> , who }]
  const sens = calls.filter(c => !WG.EXEMPT[c.cls]);
  const exempt = calls.filter(c => WG.EXEMPT[c.cls] && c.probe);
  console.log('  敏感动作 ' + sens.length + ' 个，抽查的豁免动作 ' + exempt.length + ' 个');
  const reset = async sw => { H.seed(); S.switches = []; await H.warm(); S.switches = sw; };
  for (const c of sens) {
    await reset([{ _id: 'entry', paused: true }]); let b = snap(); let r = await c.call();
    ok(!r.ok && r.msg === M && snap() === b, c.fn + '.' + c.action + '（' + c.cls + '）全停：回维护中且库零变化');
    await reset([]); S.__throwOn = { switches: 'database request timeout' }; b = snap(); r = await c.call(); S.__throwOn = null;
    ok(!r.ok && r.msg === M && snap() === b, '　开关读失败：回维护中且库零变化');
    await reset([{ _id: 'entry', pause: H.pauseOf(c) }]); b = snap(); r = await c.call();
    ok(!r.ok && r.msg === M && snap() === b, '　单停 ' + H.keyOf(c) + '：它停');
    const other = sens.find(x => x.fn === c.fn && x.action !== c.action);
    if (other && c.fn !== 'export') { await reset([{ _id: 'entry', pause: H.pauseOf(c) }]); r = await other.call(); ok(r.msg !== M, '　　同函数另一个（' + other.action + '）不被连带'); }
    await reset([{ _id: 'entry', paused: false }]); r = await c.call(); ok(r.msg !== M, '　开（paused:false）：不回维护中');
    await reset([]); S.__missing = ['switches']; r = await c.call(); S.__missing = []; ok(r.msg !== M, '　开关集合不存在：不停');
  }
  for (const c of exempt) {
    await reset([{ _id: 'entry', paused: true }]); const r = await c.call();
    ok(r.msg !== M, c.fn + '.' + c.action + '（' + c.cls + '）全停：照常，不回维护中');
    await reset([]); S.__throwOn = { switches: 'database request timeout' }; const r2 = await c.call(); S.__throwOn = null;
    ok(r2.msg !== M || H.readsSwitchesAnyway(c), '　开关读失败：不因开关停');
  }
  // 没登记的新动作：默认停
  ok(WG.sensitive('api', 'zzBrandNewWrite') && WG.sensitive('settle', 'zzNew') && WG.sensitive('aitrade', 'tradeNew') && WG.sensitive('export', 'newType') && WG.sensitive('ai', 'newWrite'), '未登记的新动作：默认按敏感，全停时被停');
  ok(WG.sensitive('api', '') && WG.sensitive('api', null) && WG.sensitive('nofn', 'qStock'), '空动作、未知函数：默认停');
  ok(!WG.sensitive('api', 'qStock') && !WG.sensitive('api', 'myPlans') && !WG.sensitive('api', 'listRequests'), 'q/my/list 前缀的读：不敏感');
  console.log(bad ? ('\n❌ d1740 有 ' + bad + ' 处不对') : '\n✅ d1740 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
