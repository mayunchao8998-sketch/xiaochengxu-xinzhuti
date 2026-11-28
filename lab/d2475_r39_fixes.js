// -*- coding: utf-8 -*-
// d2475 · 2026-10-18 训练第 39 轮：rn17 模型换区间重查拿空结果作答（不跑真模型，本地桩）
//  问句只说了一个期间（这个月）、同一工具按这个期间已查到数，之后换区间重查的那次是空的：
//  把按问句期间查到的那次交还给模型，回答末尾由程序补「已按问句期间 … 查」；问句同时说了两个期间（上月）、换区间那次有数据、先前那次就是空的，都不动
// 反证：D2475_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2475_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', RN = 'lab/aieval/surfaces/roles/run.js';
const MUTS = {
  kept: [SRV, 'if (pr[0] === qrg[0] && pr[1] === qrg[1] && (nr[0] !== qrg[0]', 'if (false && pr[0] === qrg[0] && (nr[0] !== qrg[0]'],
  append: [SRV, "text.indexOf('已按问句期间') < 0) text =", "text.indexOf('已按问句期间') < 0 && false) text ="],
  cmp_guard: [SRV, '!/上个?月|上月|上周|上星期|去年|同期|对比|相比|比上|环比|同比|分别|各月|每月/.test(String(q0 || \'\'))', 'true'],
  prior_nonempty: [SRV, '&& !o.kept && !asst.allEmptyOuts([o])).pop()', '&& !o.kept).pop()'],
  rows_calls: [RN, 'calls: (run.calls || []).map(x => ({ tool: x.name, args: x.args })),', '']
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
process.env.AI_PREROUTE = '0';   // 问197-3／问313：常问题默认先预取、一次成文（不走模型选工具）；本演练验的是模型自己选工具、换区间重查的那条路，所以关预取（问1081-13 夹具修）
const { ai, as, seed, fake, S, asst, llm } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rn = fs.readFileSync(path.join(root, RN), 'utf8');
ok(/calls: \(run\.calls \|\| \[\]\)\.map\(x => \(\{ tool: x\.name, args: x\.args \}\)\)/.test(rn) && /steps: \(run\.raw && run\.raw\.steps\)/.test(rn), '0 评测落盘带工具调用（tool、args）和每次结果行数（steps）');
(async () => {
  const mk = (id, d, w) => ({ _id: id, code: 'SJTH-202609-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '甲客户', customerName: '甲客户', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, exported: true, payStatus: 'paid', channel: 'external', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', items: [{ spec: 'Φ18×9000', weight: w, salePrice: 2590, saleAmount: w * 2590, settled: true, costPrice: 2400, truck: '晋A1' + id }] });
  seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders = s.orders.filter(o => o.mode !== 'out');
    s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30), mk('077', '2026-08-10', 20));
  });
  const rec = {};
  const run = async (q, script) => { fake(script, rec); as('o-bX'); const r = await ai.main({ action: 'assistant', question: q, history: [] }); return { d: r.data || {}, seen: rec.seen.join('\n'), text: String((r.data && r.data.text) || '') }; };
  const say = t => ({ say: t });
  const g1 = { call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } };
  const gToday = { call: 'getOutbound', args: {} };
  const gOct = { call: 'getOutbound', args: { from: '2026-10-01', to: '2026-10-18' } };
  const A = '本月出了 2 车、60 吨。';
  // 换区间那次是空的（默认只算今天 / 写成别的月）
  for (const [nm, g2] of [['默认只算今天', gToday], ['写成十月', gOct]]) {
    const r = await run('咱们这个月出了几车，各发给谁', [g1, g2, say(A)]);
    if (nm === '默认只算今天' || nm === '写成十月') {   // 问239（37df87b3）／问717 O1b5afb force-range（c1a9dfd96）：模型没给起止、或把单一日历时段「这个月」写成十月，程序都按 rangeOf 的问句期间纠正参数，第二次查就有数据，不再有「空结果换回」；两次都要有数、回答不带补句
      const st = (r.d.steps || []);
      ok(st.length === 2 && st.every(x => x.n === 1) && (r.seen.match(/发货 2 车/g) || []).length >= 2 && (r.seen.match(/按客户共 1 项/g) || []).length >= 2 /* 照现行输出重钉：getOutbound 回包按客户汇总，两车同一客户＝表 1 行，steps.n 是表行数；车数仍由「发货 2 车」把关，两次查都要带「按客户共 1 项」（只更严，未删探针） */, '1 ' + nm + '：程序按问句期间补了起止，第二次查也有 2 车的数（不再是空结果）');
      ok(r.d.verified === true && /2 车/.test(r.text) && /60\.000 吨/.test(r.text) && r.text.indexOf('没有数据') < 0 && r.text.indexOf('已按问句期间') < 0, '2 ' + nm + '：回答核数仍过、不带换区间补句（' + r.text.replace(/\n/g, '|').slice(-60) + '）');
      continue;
    }
    ok(/下面这个期间|已按问句期间的结果/.test(r.seen) && /发货 2 车/.test(r.seen.split('已按问句期间的结果')[1] || ''), '1 ' + nm + '：换区间的空结果换回问句期间那次');
    ok(/（已按问句期间 2026-09-01 至 2026-09-20 查，换了区间的那次没有数据）$/.test(r.text) && r.d.verified === true, '2 ' + nm + '：回答末尾程序补「已按问句期间」，核数仍过（' + r.text.replace(/\n/g, '|').slice(-60) + '）');
  }
  // 问句同时写明具体月份（这个月（9月））时 force-range（问717 O1b5afb）不动参数，模型换成的十月空区间仍走「换回问句期间那次」
  {
    const r = await run('咱们这个月（9月）出了几车，各发给谁', [g1, gOct, say(A)]);
    ok(/下面这个期间|已按问句期间的结果/.test(r.seen) && /发货 2 车/.test(r.seen.split('已按问句期间的结果')[1] || ''), '1b 问句写明本月（9月）、模型写成十月：换区间的空结果换回问句期间那次');
    ok(/（已按问句期间 2026-09-01 至 2026-09-20 查，换了区间的那次没有数据）$/.test(r.text) && r.d.verified === true, '2b 问句写明本月（9月）、模型写成十月：回答末尾程序补「已按问句期间」，核数仍过（' + r.text.replace(/\n/g, '|').slice(-60) + '）');
  }
  // 不动的情形
  const n1 = await run('咱们这个月比上月出了几车', [g1, gToday, say(A)]);
  ok(n1.text.indexOf('已按问句期间') < 0, '3a 问句同时说了上月：换区间是对比的需要，不动');
  // 问239 起 gToday（没给起止）会被程序补成问句期间，不再是「空结果」；这两条改用明写十月的空区间，让 cmp_guard／prior_nonempty 两个反证仍有断言可红
  const n1b = await run('咱们这个月比上月出了几车', [g1, gOct, say(A)]);
  ok(n1b.text.indexOf('已按问句期间') < 0, '3a2 问句同时说了上月、换成明写十月的空区间：对比的需要，不动');
  const n2 = await run('咱们这个月出了几车，各发给谁', [g1, { call: 'getOutbound', args: { from: '2026-08-01', to: '2026-08-31' } }, say(A)]);
  ok(n2.text.indexOf('已按问句期间') < 0, '3b 换区间那次有数据：不动');
  const n3 = await run('咱们这个月出了几车，各发给谁', [{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20', spec: 'Φ25×9000' } }, gToday, say('这个月没有出库。')]);
  ok(n3.text.indexOf('已按问句期间') < 0, '3c 先前那次就是空的：不动');
  // 注意：成功空表一出现 llm.js 就程序直出（问1004 回考113b），模型没有机会在空结果后再换区间；要让「先前那次是空的」再遇到第二次换区间，只能同一轮里并发两个调用
  const n3b = await (async () => {
    fake([], rec);
    llm._setModel(async p => {
      if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
      const mkc = (id, a) => ({ id, type: 'function', function: { name: 'getOutbound', arguments: JSON.stringify(a) } });
      const nTool = p.messages.filter(m => m.role === 'tool').length;
      if (nTool === 0) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [mkc('c1', { from: '2026-09-01', to: '2026-09-20', spec: 'Φ25×9000' }), mkc('c2', { from: '2026-10-01', to: '2026-10-18' })] }]), usage: { total_tokens: 5 } };
      return { text: '这个月没有出库。', messages: p.messages.concat([{ role: 'assistant', content: '这个月没有出库。' }]), usage: { total_tokens: 5 } };
    });
    as('o-bX'); const r = await ai.main({ action: 'assistant', question: '咱们这个月（9月）出了几车，各发给谁', history: [] });
    return { d: r.data || {}, text: String((r.data && r.data.text) || '') };
  })();
  ok(n3b.text.indexOf('已按问句期间') < 0 && /没查到|没有/.test(n3b.text), '3c2 先前那次（带规格）是空的、同轮第二次明写十月的空区间（问句带「9月」，force-range 不改参数）：不动，不把空的先前那次当问句期间结果交还（' + n3b.text.replace(/\n/g, '⏎').slice(0, 40) + '）');
  const n4 = await run('咱们这个月出了几车，各发给谁', [g1, g1, say(A)]);
  ok(n4.text.indexOf('已按问句期间') < 0, '3d 同区间重复查：不动');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2475_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2475 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
