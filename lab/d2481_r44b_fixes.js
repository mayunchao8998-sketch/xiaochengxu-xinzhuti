// -*- coding: utf-8 -*-
// d2481 · 2026-10-18 训练第 44 轮后半：真模型复测（f1baef21）rn14 1/2、pt17 1/2 的两处（本地桩，不跑真模型）
//  ① rn14 第 2 遍：模型调完 getBizSummary，下一次请求到总预算还没返回，llm.withDeadline 先按超时失败，程序用工具原话作答；
//     而这次请求的包装还挂着（既没成功也没抛错），所以既没落 TRACE（toolOut 空）也没落 modelErr。夹具现在把每次请求登记为未返回，
//     提问结束时还没返回的补一条 TRACE（带它收到的工具消息）和 modelErr（type pending），晚到的返回不写进下一题。
//  ② pt17 第 2 遍：postfix.profitFix 原先没有「下一步」这一项，模型答完压库利息就收了，判分挂「末尾没给下一步或选项」。
//     现在盈利／价格面回答末尾缺下一步（与判分同一判法）时，程序补一行与本题相关的「下一步：…」，不带数；拒答、已有下一步的不补
// 反证：D2481_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2481_MUT || '';
const root = path.join(__dirname, '..');
const PF = 'cloudfunctions/ai/postfix.js', HN = 'lab/aieval/harness.js';
const MUTS = {
  flush_off: [HN, '    flushPending();\n', ''],
  pend_add: [HN, '  PENDING.add(pend);\n', ''],
  pend_err: [HN, "MODEL_ERR.push({ type: 'pending',", "([]).push({ type: 'pending',"],
  pend_trace: [HN, 'in: q.tools, out: null, err: true, pending: true', 'in: [], out: null, err: true, pending: true'],
  gen_off: [HN, 'const live = () => gen === GEN && PENDING.has(pend);', 'const live = () => PENDING.has(pend) || true;'],
  next_off: [PF, "&& !hasNextStep(t)) t =", "&& false) t ="],
  next_has: [PF, '!hasNextStep(t)) t =', 'true) t ='],
  next_refuse: [PF, "!(/看不了|无权|没权限|不能看/.test(t) && !/\\d/.test(sentences(t)[0] || '')) && !hasNextStep", "!hasNextStep"],   // 第 60 轮训练把拒答判法改成「拒答且首句不带数」，锚点跟上（撤掉整个拒答判断）
  next_tail: [PF, "while (lines.length > 1 && SRC_TAIL_RE.test(lines[lines.length - 1])) lines.pop();\n  let idx = -1; lines.forEach((l, i) => { if (NEXT_RE.test(l)) idx = i; });\n  if (idx < 0) return false;\n  if (!lines.slice(idx + 1).every(l => LIST_RE.test(l))) return false;", "let idx = -1; lines.forEach((l, i) => { if (NEXT_RE.test(l)) idx = i; });\n  if (idx < 0) return false;"],
  next_topic: [PF, "if (/压库|利息|压了/.test(q)) return '下一步：尽快安排这批货出库，压库天数越短，利息越少。';", ""]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 40 轮起程序自查的证据（dd.evid）也会把同一份工具结果并进 toolOut，与「挂起请求补 TRACE」功能重叠；撤 pend_trace 的反证要连它一起撤才看得出（10-19 修红）
    if (MUT === 'pend_trace') { const ev = "(dd.evid || []).forEach(x => { if (toolOut.indexOf(x.content) < 0) toolOut.push(x.content); progNames.add(x.tool); });"; if (t2.indexOf(ev) >= 0) t2 = t2.split(ev).join("(dd.evid || []).forEach(x => { progNames.add(x.tool); });"); }
    return t2;
  };
}
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
const G = require('./aieval/grade');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  // ① 未返回的请求
  const c14 = { who: 'o-bT', q: '这个月咱们进了多少货、发了多少、毛利多少，比上个月怎么样', expect: { tools: ['getBizSummary'] } };
  let release = null;
  const hang = async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (p.messages.some(m => m.role === 'tool')) return new Promise(res => { release = () => res({ text: '晚到的回答', messages: p.messages.concat([{ role: 'assistant', content: '晚到的回答' }]), usage: { total_tokens: 1 } }); });
    const msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getBizSummary', arguments: JSON.stringify({ start: '2026-09-01', end: '2026-09-20' }) } }] };
    return { text: '', messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  };
  H.llm._setBudgetMs(8500);
  const t0 = Date.now();
  const hr = await H.runOnce(c14, hang);
  H.llm._setBudgetMs(0);
  const pe = (hr.modelErr || []).filter(x => x.type === 'pending');
  ok((hr.calls || []).length >= 1 && (hr.calls[0].name === 'getBizSummary'), '1a 模型调了一次 getBizSummary 后，下一次请求挂到预算用尽（' + (Date.now() - t0) + ' 毫秒，calls ' + (hr.calls || []).length + '）');
  ok(pe.length === 1 && pe[0].ntool >= 1 && pe[0].ms >= 0 && /未等到返回/.test(pe[0].msg), '1b modelErr 记一条 pending：请求未返回、带当时收到的工具消息数（' + JSON.stringify(pe[0] || {}).slice(0, 110) + '）');
  ok((hr.toolOut || []).some(x => /毛利/.test(x)), '1c 那次请求带着的工具结果进了 toolOut（' + (hr.toolOut || []).length + ' 条）');
  const g = G.grade(c14, hr); const bn = (g.checks || []).filter(c => !c.ok).map(c => c.name);
  ok(!bn.some(n => /grounded|G1|number/.test(n)), '1d 判分不再因 toolOut 空判无出处（不过项：' + bn.join('、') + '）');
  // 晚到的返回不污染下一题
  const hn = await H.runOnce(c14, async p => ({ text: '（模型）', messages: p.messages.concat([{ role: 'assistant', content: '（模型）' }]), usage: { total_tokens: 1 } }));
  const before = JSON.stringify(hn.modelErr) + JSON.stringify(hn.modelText) + (hn.trace || []).length;
  if (release) release();
  await new Promise(r => setTimeout(r, 50));
  ok(!(hn.modelErr || []).some(x => x.type === 'pending') && JSON.stringify(hn.modelErr) + JSON.stringify(hn.modelText) + (hn.trace || []).length === before && !(hn.modelText || []).includes('晚到的回答'), '1e 晚到的返回不写进别的题');
  const hk = await H.runOnce(c14, async p => ({ text: '（模型）', messages: p.messages.concat([{ role: 'assistant', content: '（模型）' }]), usage: { total_tokens: 1 } }));
  ok(!(hk.modelErr || []).some(x => x.type === 'pending'), '1f 请求都正常返回的一遍没有 pending');
  // ② 下一步
  const Q = '这 30 吨压了 45 天了，现在每天要多花多少钱？';
  const T = '这 30.000 吨每天压库利息 13.50 元。\n30.000 吨×0.45 元/吨/天＝13.50 元/天，利息按公司统一口径 0.45 元/吨/天。\n出处：压库数据，截至 2026-10-16。';
  const fix = (t, q) => PFX.profitFix(t, { role: '业务经理', q: q || Q, data: { 压库: { 吨: 30, 每天利息元: 13.5 }, 口径: { 压库利息元每吨每天: 0.45 } }, today: '2026-10-16' });
  const o1 = fix(T);
  ok(PFX.hasNextStep(o1) && /\n下一步：[^\n]*压库[^\n]*$/.test(o1) && o1.indexOf(T) === 0, '2a pt17 原文缺下一步：末尾补一行与压库相关的下一步，前文不动（' + o1.split('\n').pop() + '）');
  ok(!/\d/.test(o1.split('\n').pop()), '2b 补的那行不带数');
  ok(fix(o1) === o1, '2c 补过的再过一遍不重复补');
  ok(fix(T + '\n下一步：要算已压 45 天的合计利息，我可以算。') === T + '\n下一步：要算已压 45 天的合计利息，我可以算。', '2d 模型自己写了下一步的不动');
  ok(fix('这一项看不了，没权限。', Q) === '这一项看不了，没权限。', '2e 拒答不补');
  ok(!PFX.hasNextStep('每天 13.50 元。\n下一步：先算。\n建议重点关注。') && PFX.hasNextStep('每天 13.50 元。\n下一步：先算。\n截至 2026-10-16。') === true, '2f 下一步后面拖着无关句不算，后面只是来源行算（与判分同一判法）');
  ok(/成本层和卖价/.test(fix('这批毛利 1.00 万元。', '这批毛利多少？').split('\n').pop()) && /指导价和采购价/.test(fix('指导价 3290.00 元。', '今天指导价多少，采购价呢？').split('\n').pop()), '2g 毛利题、价格题各补各的下一步');
  // 补完过判分
  const gp = require('./aieval/surfaces/profit_price/grade.js');
  const cs = JSON.parse(fs.readFileSync(path.join(root, 'lab/aieval/surfaces/profit_price/cases.train2.json'), 'utf8')); const cc = (Array.isArray(cs) ? cs : cs.cases).find(x => x.id === 'pt17');
  const gr = gp.grade(cc, o1, {});
  const bf = ((gr.checks || gr.results || []).filter(x => !x.ok)).map(x => x.name);
  ok(!bf.some(n => /下一步/.test(n)), '2h 补完过判分的「有下一步或选项」（不过项：' + bf.join('、') + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2481_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2481 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
