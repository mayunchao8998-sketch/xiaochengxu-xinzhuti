// d2767 · 2026-10-19 审核：089-6-04 按需展开 × 问088 L121 重复收尾，两路合在一起的接缝
// 场景：模型先调了本轮没展开的工具（回 retry「请重新调用」，没真查），下一步照原参数重调——这次是第一次真查，不能当成「同工具同参数重复」收尾，
//       之后模型还要调别的工具也得照常执行。
// 正例：retry 那次不进「调过」名单；重调真执行；第三步的 getStock 照常执行；中途没被强制收尾
// 反证：D2767_MUT=<k> 重跑本文件（child），撤掉对应实现，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2767_MUT || '';
const root = path.join(__dirname, '..');
const LLM = 'cloudfunctions/ai/llm.js', SRV = 'cloudfunctions/ai/index.js';
const MUTS = {
  llm_count_retry: [LLM, "const keys = prep.filter((it, i) => !(results[i] && results[i].retry)).map(", "const keys = prep.map("],
  srv_no_flag: [SRV, "return { retry: true, error: '本轮还没展开这个工具的说明'", "return { error: '本轮还没展开这个工具的说明'"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  if (m[0] !== SRV) {
    require('./load');
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const { ai, seed, as, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d2767】没展开的工具重调不算重复' + (MUT ? '（撤修：' + MUT + '）' : ''));
  seed();
  const rec = {}; const forced = [];
  const note = p => { const u = (p.messages || []).filter(m => m.role === 'user').pop(); if (u && /不要再调用工具/.test(String(u.content || ''))) forced.push(rec.n); };
  fake([
    { fn: p => { note(p); return { call: 'getMargin', args: {} }; } },
    { fn: p => { note(p); return { call: 'getMargin', args: {} }; } },
    { fn: p => { note(p); return { call: 'getStock', args: {} }; } },
    { fn: p => { note(p); return { say: '好的。' }; } }
  ], rec);
  as('o-bT');
  const r = await ai.main({ action: 'assistant', question: '这几天情况怎么样', history: [] });
  const steps = ((r.data && r.data.steps) || []).map(s => s.tool);
  ok(steps.filter(t => t === 'getMargin').length === 1, 'a1 getMargin 重调那次真执行、只记一次（steps＝' + steps.join(',') + '）');
  ok(steps.indexOf('getStock') >= 0, 'a2 重调之后模型再调 getStock，照常执行（steps＝' + steps.join(',') + '）');
  // 问652-②点3：取数最多两轮——getMargin（重调那次）、getStock 是两轮真取数，到限后第 4 次（作答那次）才收到「不要再调用工具」；retry 那次不算轮、不得提前收尾（提前＝出现在第 4 次之前）
  ok(forced.join() === '4', 'a3 只有作答那一次（第 4 次）收到收尾提示，中途没被强制收尾（强制于第 ' + forced.join(',') + ' 次）');
  ok(rec.n === 4, 'a4 模型被调 4 次：retry、重调、getStock、作答（实际 ' + rec.n + '）');
  if (!MUT) {
    let red = 0; const keys = Object.keys(MUTS);
    for (const k of keys) {
      const o = cp.spawnSync(process.execPath, [__filename], { cwd: root, env: Object.assign({}, process.env, { D2767_MUT: k }), encoding: 'utf8', timeout: 120000 });
      const isRed = o.status === 1 && /❌/.test(o.stdout || '');
      console.log('  反证 ' + k + '：' + (isRed ? '红' : '没红（' + o.status + '）'));
      if (isRed) red++;
    }
    ok(red === keys.length, 'z 反证 ' + red + '/' + keys.length + ' 全红');
    console.log(bad ? '❌ d2767 失败 ' + bad : '✅ d2767 正例全过，反证 ' + red + '/' + keys.length + ' 全红');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
