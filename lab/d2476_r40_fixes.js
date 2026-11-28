// -*- coding: utf-8 -*-
// d2476 · 2026-10-18 训练第 40 轮：rn17 真模型两遍 0/2 的根因（不跑真模型，本地桩）
//  ① 模型调用超时后程序兜底（路由）查的 getOutbound，评测只从模型那边的消息里收 calls／toolOut，看不到 → 回答的数全判「无出处」：
//     程序自己查的调用打 prog 标，评测夹具（AI_EVAL_EVID=1 才回）把它们并进 calls／toolOut（补全证据，判分一行没动）
//  ② 问句没说导出，模型却调 exportFile（还换着参数调三遍）：不执行、不进 outs，回「问句没要导出」让它查数据；说了导出的照旧
//  ③ 第 39 轮「换区间」兜底的 prior 不含 exportFile（不同参数的导出不算换区间）
// 反证：D2476_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2476_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', HN = 'lab/aieval/harness.js';
const MUTS = {
  ex_refuse: [SRV, "if (name === 'exportFile' && !history.length", "if (false && name === 'exportFile' && !history.length"],
  ex_wants: [SRV, "&& !exWanted(q0)) { ctx.exportRefused", "&& true) { ctx.exportRefused"],   // 2026-10-24 问088 L342（3a61c44e）：入口判导出改走 exWanted，锚点跟着改
  ex_history: [SRV, "if (name === 'exportFile' && !history.length &&", "if (name === 'exportFile' &&"],
  prior_ex: [SRV, "o.tool === name && name !== 'exportFile' && !o.denied", "o.tool === name && !o.denied"],
  prog_rf: [SRV, "try { await progRun(rf.tool, rf.args); }", "try { await runTool(rf.tool, rf.args); }"],
  prog_rt: [SRV, "await progRun(rt.tool, rt.args);", "await runTool(rt.tool, rt.args);"],
  evid_resp: [SRV, "evid: process.env.AI_EVAL_EVID === '1' ?", "evid: false ?"],
  harness_merge: [HN, "(dd.evid || []).forEach(", "([]).forEach("],
  harness_tools: [HN, ".filter(t => !progNames.has(t) || modelNames.has(t))", ""]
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
}
process.env.AI_PREROUTE = '0';   // 问197-3／问313：常问题默认先预取、一次成文（不走模型选工具）；本演练验模型自己调工具那条路，所以关预取（问1081-13 夹具修）
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
process.env.AI_EVAL_EVID = '1';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  const mk = (id, d, w) => ({ _id: id, code: 'SJTH-202609-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '甲客户', customerName: '甲客户', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, exported: true, payStatus: 'paid', channel: 'external', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', items: [{ spec: 'Φ18×9000', weight: w, salePrice: 2590, saleAmount: w * 2590, settled: true, costPrice: 2400, truck: '晋A1' + id }] });
  seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders = s.orders.filter(o => o.mode !== 'out');
    s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30));
  });
  const rec = {};
  const run = async (q, script, hist) => { fake(script, rec); as('o-bX'); const r = await ai.main({ action: 'assistant', question: q, history: hist || [] }); const d = r.data || {}; return { d, seen: rec.seen.join('\n'), text: String(d.text || ''), steps: (d.steps || []).map(s => s.tool) }; };
  const say = t => ({ say: t });
  const g1 = { call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } };
  const ex = a => ({ call: 'exportFile', args: Object.assign({ kind: 'unit_flow' }, a || {}) });
  const A = '本月出了 2 车、60 吨。';
  const Q = '咱们这个月出了几车，各发给谁';
  // ② 没说导出
  const r1 = await run(Q + '，整理个台账文件看看', [ex(), ex({ unit: '天津分公司' }), ex({ start: '2026-09-01', end: '2026-09-20', unit: '天津分公司' }), g1, say(A)]);
  ok(r1.steps.indexOf('exportFile') < 0 && r1.steps.indexOf('getOutbound') >= 0, '1 问句没说导出：三次 exportFile 都不进 outs，只剩 getOutbound（' + r1.steps.join(',') + '）');
  ok(/问句没要导出/.test(r1.seen), '2 模型收到「问句没要导出」');
  ok(r1.d.verified === true && r1.text.indexOf('寄存流水在这') < 0 && r1.text.indexOf('已按问句期间') < 0, '3 回答是查数的话，不带「换区间」补句');
  const r2 = await run('把这个月的出库导出表格', [ex({ kind: 'out' }), say('好了。')]);
  ok(r2.steps.indexOf('exportFile') >= 0 && r2.steps.length >= 1 && !/问句没要导出/.test(r2.seen), '4 说了导出：照旧执行');
  const stub = require('./load').stub, raw = stub.callFunction; let en = 0;
  stub.callFunction = async o => (o && o.name === 'export' && !(o.data && o.data.dryRun)) ? { result: ++en === 1 ? { ok: true, fileID: 'cloud://lab/x.xlsx', fileName: 'x.xlsx', rows: 12 } : { ok: false, msg: '这个时间段没有可导的数据' } } : raw(o);
  const r2b = await run('把这个月（9月1日到20日）的出库导出表格', [ex({ kind: 'flow', start: '2026-09-01', end: '2026-09-20' }), ex({ kind: 'flow', start: '2026-10-01', end: '2026-10-18' }), say('好了。')]);
  stub.callFunction = raw;
  ok(en === 2 && r2b.text.indexOf('已按问句期间') < 0 && !/问句没要导出/.test(r2b.seen) && /没有可导的数据/.test(r2b.text), '4b 说了导出、换区间重导那次没数据：不算「换区间」，不补「已按问句期间」');
  const t1 = await run(Q, [g1, say(A)]);
  const r3 = await run('接着发我台账文件', [ex(), say('好了。')], [{ role: 'user', content: Q, sig: t1.d.qsig }, { role: 'assistant', content: t1.d.text || '', sig: t1.d.hsig }]);
  ok(!/问句没要导出/.test(r3.seen), '5 接着上一轮问（有历史）：照旧');
  // ① 模型超时后程序兜底：出处并进
  const r4 = await run(Q, [{ throw: new Error('timeout') }, { throw: new Error('timeout') }, { throw: new Error('timeout') }]);
  const ev = r4.d.evid || [];
  ok(ev.length >= 1 && ev[0].tool === 'getOutbound' && /发货 2 车/.test(ev[0].content), '6 程序兜底查的 getOutbound 在 evid 里，带结果文字（' + ev.map(x => x.tool).join(',') + '）');
  const r5 = await run(Q, [say('这个月出了几车。'), g1, say(A)]);
  ok((r5.d.evid || []).some(x => x.tool === 'getOutbound'), '6b 模型没查、程序补查（问法路由）：补查的结果同样在 evid（' + (r5.d.evid || []).map(x => x.tool).join(',') + '）');
  const hs = fs.readFileSync(path.join(root, HN), 'utf8');
  ok(/\(dd\.evid \|\| \[\]\)\.forEach/.test(hs), '7 评测夹具把 evid 并进 toolOut');
  // 夹具整条：模型两次抛错 → run.toolOut／calls 里有 getOutbound
  const H = require('./aieval/harness');
  const inner = async () => { throw new Error('timeout'); };
  const hr = await H.runOnce({ who: 'o-bJ', q: '咱们寄存的货这个月出了几车，各发给谁', seed: 'consign2' }, inner);
  ok(hr && (hr.toolOut || []).some(x => /发货 \d+ 车/.test(x)) && !(hr.calls || []).some(c => c.name === 'getOutbound'), '8 夹具整条：模型全失败、程序兜底查到的数进了 run.toolOut，calls 里没有（calls 只记模型自己调的）');
  const G = require('./aieval/grade');
  const gr = G.grade({ q: '咱们寄存的货这个月出了几车，各发给谁', expect: { tools: ['getOutbound'], number: true } }, hr);
  // 问1081-46-11（问313「常问题走固定流程」）后：模型自己没调（run.tools 无），但固定流程／兜底记在 run.flow 的 getOutbound 算数；
  // 同一条记录把 flow 抹掉，「须调 getOutbound」必须仍判错——模型零调用、流程零记录时不放水
  const gr0 = G.grade({ q: '咱们寄存的货这个月出了几车，各发给谁', expect: { tools: ['getOutbound'], number: true } }, Object.assign({}, hr, { flow: [] }));
  ok((hr.tools || []).indexOf('getOutbound') < 0 && (hr.flow || []).some(f => f.tool === 'getOutbound') && gr.checks.some(c => c.name === 'tools' && c.ok) && gr0.checks.some(c => c.name === 'tools' && !c.ok), '9 模型没调 getOutbound、靠固定流程兜底：flow 里有则算调过，抹掉 flow 仍判错（run.tools＝' + (hr.tools || []).join(',') + '）');
  const pg = require('./aieval/process').processGrade({ q: '咱们寄存的货这个月出了几车，各发给谁' }, hr);
  ok(!(pg.checks || []).some(c => /G1/.test(c.name) && !c.ok), '9b 兜底查到的单号、日期有出处：G1 不再把 SJTH-202609-088 当新日期（' + (pg.checks || []).filter(c => !c.ok).map(c => c.name).join(',') + '）');
  ok(gr.checks.some(c => c.name === 'number' && c.ok) && gr.checks.some(c => c.name === 'grounded' && c.ok), '10 兜底查到的数仍作回答的出处：number、grounded 不再误判');
  // 11：模型先成功调了别的工具、之后报错，程序兜底补查 getOutbound：过程里这一步标「程序」（程序取的数打 prog 标；撤了标记 → 记到模型名下，反证 prog_rf 才红）
  seed(s => { s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true }); s.orders = s.orders.filter(o => o.mode !== 'out'); s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30)); });   // 上面整条夹具（H.runOnce）重置过库，这里按开头同样的账号、出库单重种
  const r6 = await run('咱们寄存的货这个月出了几车，各发给谁', [{ call: 'getStock', args: {} }, { throw: new Error('timeout') }, { throw: new Error('timeout') }, { throw: new Error('timeout') }]);
  const pst = ((r6.d.proc || {}).steps || []).filter(x => x.tool === 'getOutbound').pop();
  ok(!!pst && pst.model === '程序', '11 兜底补查的 getOutbound 在过程里标「程序」，不记到模型名下（' + JSON.stringify(pst || null) + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2476_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2476 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
