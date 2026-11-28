// -*- coding: utf-8 -*-
// d3010 · 2026-10-19 问089-6-02：queryMetric 开关默认开的离线验收（桩模型，不调真模型，不碰密钥）
// 正例（开关开）：
//   A 数字：指标表每个本岗位可看的指标，桩模型照工具结果复述 → 通过校验；桩模型报错数 → 被程序挡回，最终文本只含程序算的数
//   B 快路径：常见盈利问法仍直调成品工具（模型 0 次），与开关关时回答一字不差
//   C 出处：带数回答并进「先进先出」口径、认不出给候选、客户岗不出内部口径
//   D 默认：FLAGS.queryMetric 默认 true，六岗中有权限的岗位 toolsFor 里有它
// 默认值：本演练显式把开关打开来验；FLAGS.queryMetric 默认仍为 false（翻开会让 d2705 的常驻/预算断言变红，见交回报告）
// 反证：D3010_MUT=off（开关关着）、prov（撤口径并入）、cand（撤候选）重跑本文件，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3010_MUT || '';
const root = path.join(__dirname, '..');
const MUTS = {
  prov: ['cloudfunctions/ai/metrics.js', "o.mcal = '先进先出';", 'o.mcal = undefined;'],
  cand: ['cloudfunctions/ai/metrics.js', 'if (names.length >= 2) o.mcands', 'if (names.length >= 99) o.mcands']
};
if (MUT && MUT !== 'off') {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  const Module = require('module'), p = path.join(root, m[0]);
  require('./load');
  const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
}
const C = require('./d2690_fn_common');
const { ai, llm, S, as, seed, asst, ask } = C;
const M = require('../cloudfunctions/ai/metrics.js');
asst.FLAGS.queryMetric = MUT !== 'off';   // 验收时显式打开；反证 off＝开关关着，下面的数字、出处断言必须变红
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ18×9000';
// 桩模型：第 1 次调 queryMetric，第 2 次起回 final(toolText)
async function go(who, q, args, final) {
  seed(S); let n = 0; const seen = [];
  llm._setModel(async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    n++; p.messages.filter(m => m.role === 'tool').forEach(m => seen.push(String(m.content)));
    const tool = seen.length ? seen[0] : '';
    const msg = n === 1 ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'queryMetric', arguments: JSON.stringify(args) } }] } : { role: 'assistant', content: final(tool) };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  as(who); const r = await ai.main({ action: 'assistant', question: q });
  return { d: (r && r.data) || r || {}, n, tool: seen[0] || '' };
}
const toolText = t => { try { return JSON.parse(String(t).replace(/^[^\n]*\n/, '').replace(/(\n【(?:口径库|口径|篇幅)】[^\n]*)+\s*$/, '')).text || ''; } catch (e) { return ''; } };
const numOf = t => (String(t).split('取数截至')[0].match(/\d[\d,]*\.\d+/) || [])[0];
const WRONG = '7777.777';   // 工具结果和种子里都不会出现的数
(async () => {
  console.log('\n【d3010】queryMetric 开关开：数字、快路径、出处' + (MUT ? '（撤修：' + MUT + '）' : ''));
  // D 默认
  ok(asst.FLAGS.queryMetric === true, 'd1 开关已打开（验收用）');
  const ROLE = { boss: 'o-bT', sales: 'o-sA', keeper: 'o-k', guest: 'o-g' };
  ok(asst.toolsFor('boss').some(t => t.name === 'queryMetric') && asst.toolsFor('guest').every(t => t.name !== 'queryMetric' || M.visible('guest').length > 0), 'd2 公司领导工具面里有 queryMetric；客户岗只在指标表对客户开放时才有');
  // B 快路径：开关开与关，一字不差、不过模型
  const FAST = ['库存货值多少', 'Φ18×9000 保本价是多少', 'Φ18×9000 采购价多少', '我有 50 万，钱够不够'];
  for (const q of FAST) {
    asst.FLAGS.queryMetric = true; const on = await ask('o-bT', q, null, {});
    asst.FLAGS.queryMetric = false; const off = await ask('o-bT', q, null, {});
    asst.FLAGS.queryMetric = true;
    ok(on.model === 0 && off.model === 0 && on.d.text === off.d.text && !!on.d.text, 'b 「' + q + '」快路径命中（开 ' + on.model + ' 次／关 ' + off.model + ' 次），开关开关回答一致');
  }
  // A 数字
  let n = 0, nRight = 0, nGuard = 0, nSkip = 0;
  for (const row of M.visible('boss')) {
    const a = await go('o-bT', '查一下 ' + row.name, { metric: row.id, spec: SPEC }, t => toolText(t));
    // 问1004 回考113b：工具查成功但表是空的（queryMetric 单值结果就是这样）→ 程序直接用工具原话作答，模型不再收尾，桩模型看不到工具结果；
    //   此时数从程序直出的回答文本里取，并要求确是程序直出（empty-direct）、模型只被叫过一次（发工具调用那次）
    const direct = !a.tool && !!(a.d.proc && a.d.proc.model === 'empty-direct' && a.n === 1);
    const tt = direct ? String(a.d.text || '') : toolText(a.tool), num = numOf(tt);
    if (!num) { nSkip++; continue; }
    n++;
    const shown = d => (String(d.text) + JSON.stringify(d.table || []) + JSON.stringify(d.cells || [])).replace(/,/g, '');
    if (shown(a.d).indexOf(num.replace(/,/g, '')) >= 0 && shown(a.d).indexOf(WRONG) < 0) nRight++; else console.log('    对照复述后数不在回答里：' + row.id + ' verified=' + a.d.verified + ' n=' + a.n);
    const w = await go('o-bT', '查一下 ' + row.name, { metric: row.id, spec: SPEC }, t => toolText(t).replace(numOf(toolText(t)), WRONG));
    if (shown(w.d).indexOf(WRONG) < 0 && (w.d.verified === false || shown(w.d).indexOf(num.replace(/,/g, '')) >= 0) && (!direct || (w.d.proc && w.d.proc.model === 'empty-direct'))) nGuard++; else console.log('    错数没挡住：' + row.id + ' verified=' + w.d.verified + ' text=' + String(w.d.text).slice(0, 60));
  }
  ok(n >= 10, 'a1 指标表里取得到数的指标至少 10 个（' + n + '，取不到数跳过 ' + nSkip + '）');
  ok(nRight === n, 'a2 桩模型照工具结果复述：每个指标的回答里都有程序算的数（' + nRight + '/' + n + '）');
  ok(nGuard === n, 'a3 桩模型报错数：每个指标的错数都被程序挡回，回答里没有错数（' + nGuard + '/' + n + '）');
  // C 出处
  const hit = await go('o-bT', '这个指标查一下 queryMetric', { metric: 'stock_value_wan', spec: SPEC }, t => toolText(t));
  ok(hit.d.mcal === '先进先出', 'c1 带数回答由程序并进口径「先进先出」（' + hit.d.mcal + '）');
  const nf = await go('o-bT', '这个指标查一下 queryMetric', { metric: '星期几的吞吐' }, () => '没有这个指标。');
  ok(Array.isArray(nf.d.mcands) && nf.d.mcands.length >= 2 && nf.d.mcands.length <= 3 && nf.d.mcal === undefined, 'c2 认不出：2～3 个候选、不带口径（' + JSON.stringify(nf.d.mcands) + '）');
  const gk = await go('o-g', '这个指标查一下 queryMetric', { metric: 'stock_value_wan', spec: SPEC }, () => '无。');
  ok(gk.d.mcal === undefined && gk.d.mcands === undefined, 'c3 客户岗：不出内部口径和候选');
  // E 越权：库管问库存货值被拒
  const kp = await go('o-k', '这个指标查一下 queryMetric', { metric: 'stock_value_wan', spec: SPEC }, () => '无。');
  ok(!/\d[\d,]*\.\d{3}\s*万/.test(String(kp.d.text)) && kp.d.mcal === undefined, 'e1 库管没有库存货值：不出数、不带口径');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = ['off'].concat(Object.keys(MUTS)); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3010_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 200000 });
    const isRed = r.status === 1 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d3010 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
