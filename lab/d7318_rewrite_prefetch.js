// d7318 · 问1053-02 M20：多轮追问「改成Φ20×12000」首答没取数就报数被拦，重写不再让模型自己选工具（两轮叠加撞 9 秒），
//   改由程序按固定流程取数（getStock）、模型单轮成文。反证：D7318_OFF=1（撤首答预取＋AI_REWRITE_PRE=0）必须有断言变红。
const cp = require('child_process'), path = require('path');
if (process.env.D7318_OFF) process.env.AI_REWRITE_PRE = '0';
const { ai, seed, as, fake, d } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d7318】编数被拦后程序先取数再成文' + (process.env.D7318_OFF ? '（撤修）' : ''));
  seed(S => { S.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', voided: false, date: d(10), party: '山西建龙实业', truck: '晋M00002', settleStatus: 'settled', verified: true, items: [{ spec: 'Φ20×12000', weight: 120, pieces: 40, settled: true, costPrice: 3000, costAmount: 360000 }], totalWeight: 120 }); });
  as('o-bT'); fake([{ say: '好的。' }], {});
  const q1 = 'Φ16×9000库存多少吨', t1 = await ai.main({ action: 'assistant', question: q1 });   // 先真问一轮，拿本服务签的 qsig／hsig 当上文
  const H = [{ role: 'user', content: q1, sig: t1.data.qsig }, { role: 'assistant', content: t1.data.text || '', sig: t1.data.hsig }];
  const rec = {}; const toolsN = [];
  fake([
    { fn: p => { toolsN.push((p.tools || []).length); return { say: 'Φ20×12000 在库 156.000 吨，库龄 35 天。' }; } },
    { fn: p => { toolsN.push((p.tools || []).length); return { say: 'Φ20×12000 在库 120.000 吨。' }; } },
    { fn: p => { toolsN.push((p.tools || []).length); return { say: 'Φ20×12000 在库 120.000 吨。' }; } }
  ], rec);
  const r = await ai.main({ action: 'assistant', question: '改成Φ20×12000', history: H });
  const steps = ((r.data && r.data.steps) || []).map(s => s.tool);
  const txt = String((r.data && r.data.text) || '');
  ok(steps.indexOf('getStock') >= 0, 'a1 程序取了 getStock（steps＝' + steps.join(',') + '）');
  ok(/120\.000/.test(txt) && !/156/.test(txt), 'a2 成稿用工具里的 120 吨，不含被拦的编数 156（' + txt.slice(0, 40) + '）');
  ok(rec.n === 0 && toolsN.length === 0, 'a3 问1091-16 直出设计：首答预取取好数、程序原样交出，模型 0 次（调用 ' + rec.n + ' 次，tools 数＝' + toolsN.join(',') + '）');   // 重钉：撤首答预取＋AI_REWRITE_PRE=0 后必须有模型调用，这条红
  if (!process.env.D7318_OFF) {
    // z 反证：合并树里首答预取已先取好数，单靠 AI_REWRITE_PRE=0 红不了；照 d7321 甲，演练里撤掉首答预取再关重写先取数，改后一定恢复，线上代码不改
    const F = path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), fs = require('fs');
    const FROM = 'prp = PR.pick(elB ? roleScrub(elB.base) : q, ', TO = 'prp = null; void (0, ';
    const src = fs.readFileSync(F, 'utf8');
    const own = src.split(FROM).length === 2;   // 已被外层（d7321）撤过预取就不再重复改、也不恢复
    let o;
    try {
      if (own) fs.writeFileSync(F, src.replace(FROM, TO));
      o = cp.spawnSync(process.execPath, [__filename], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { D7318_OFF: '1' }), encoding: 'utf8', timeout: 120000 });
    } finally { if (own) fs.writeFileSync(F, src); }
    const red = o.status === 1 && /❌/.test(o.stdout || '');
    ok(red, 'z 反证 撤首答预取＋AI_REWRITE_PRE=0' + (red ? '红' : '没红（' + o.status + '）'));
    console.log(bad ? '❌ d7318 失败 ' + bad : '✅ d7318 全过');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
