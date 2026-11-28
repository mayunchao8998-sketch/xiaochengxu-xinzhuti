// -*- coding: utf-8 -*-
// d2486 · 2026-10-18 训练第 53 轮：同一工具换了区间重查而回答没说改查过（rq02，R2 改查需声明）的程序侧修法（本地桩，不跑真模型）
//  线上原有的改查声明只有 ctx.rangeKept（换的那次是空的、已按问句期间的结果作答才补「已按问句期间」），rq02 两次都有数，不触发；
//  新增 assistant.reQueryNote：同一轮同一工具区间参数不同、回答没有改查类说法，首句后补「先查了 A，改查 B。」（A、B 取自调用参数；先查那次是空的才写「没有数据」），index.js 核数之后调用
// 反证：D2486_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2486_MUT || '';
const root = path.join(__dirname, '..');
const AS = 'cloudfunctions/ai/assistant.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  note_off: [AS, "if (!t.trim() || REQ_DECL.test(t)", "if (true || !t.trim() || REQ_DECL.test(t)"],
  decl_skip: [AS, "if (!t.trim() || REQ_DECL.test(t) ||", "if (!t.trim() ||"],
  same_args: [AS, "n => byTool[n].length >= 2 && byTool[n].some(o => sig(o.args) !== sig(byTool[n][0].args))", "n => byTool[n].length >= 2", "if (A === B) return t;", ""],   // 问235 起前后区间一样另有一道 A===B 守卫，撤修要两道一起撤
  empty_word: [AS, "(allEmptyOuts([first]) ? '，没有数据' : '')", "'，没有数据'"],
  prog_skip: [AS, "!o.denied && (!o.prog || o.pre) && !o.kept", "!o.denied"],
  wire_off: [IX, "text = asst.reQueryNote(outs, text);", "text = text;"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    let u = t;
    for (let i = 1; i + 1 < m.length; i += 2) { if (u.indexOf(m[i]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } u = u.split(m[i]).join(m[i + 1]); }
    return u;
  };
}
process.env.AI_PREROUTE = '0';   // 问197-3／问313：常问题默认先预取、一次成文；本演练验模型自己换区间重查那条路，所以关预取（问1081-13 夹具修）
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
const A = require('../cloudfunctions/ai/assistant.js');
const T2m = require('../cloudfunctions/ai/tools2.js');
const { grade } = require('./aieval/surfaces/profit_price/grade');
const { postfix } = require('./aieval/surfaces/_lib/postfix');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const jf = f => { const d = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); return Array.isArray(d) ? d : d.cases; };
// 真链路：桩模型按指定工具调一次，返回该次工具结果文本（没有这个工具就记 NOTOOL）
async function viaChain(who, name, args, q) {
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!(p.tools || []).some(t => t.function.name === name)) return { text: 'NOTOOL', messages: p.messages.concat([{ role: 'assistant', content: 'NOTOOL' }]) };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r = await H.runOnce({ who, q: q || '帮我查一下', expect: {} }, script);
  return { called: (r.calls || []).some(x => x.name === name), calls: r.calls || [], out: (r.toolOut || []).join('\n'), text: String(r.text || '') };
}
// 真链路：桩模型按指定工具调一次，返回该次工具结果文本（没有这个工具就记 NOTOOL）
async function viaChain(who, name, args, q) {
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!(p.tools || []).some(t => t.function.name === name)) return { text: 'NOTOOL', messages: p.messages.concat([{ role: 'assistant', content: 'NOTOOL' }]) };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r = await H.runOnce({ who, q: q || '帮我查一下', expect: {} }, script);
  return { called: (r.calls || []).some(x => x.name === name), calls: r.calls || [], out: (r.toolOut || []).join('\n'), text: String(r.text || '') };
}
(async () => {
  const P = require('./aieval/process');
  const mkText = '本月您名下共卖出 42.000 吨，销售额 13.884 万元。\n\n客户只有一家：甲家客户有限公司，42.000 吨、13.884 万元。';
  const o = (tool, args, text, table) => ({ tool, args, result: { text, table: table || [{ 客户: '甲' }] } });
  const two = [o('getMySales', {}, '本周您名下销售 42.000 吨'), o('getMySales', { start: '2026-09-01', end: '2026-09-20', period: 'custom' }, '2026-09-01 至 2026-09-20您名下销售 42.000 吨')];
  const t1 = A.reQueryNote(two, mkText);
  ok(/^本月您名下共卖出 42\.000 吨，销售额 13\.884 万元。先查了 默认区间，改查 2026-09-01 至 2026-09-20。\n/.test(t1), '1a 先默认、再写明起止日：首句后补「先查了默认区间，改查…」（' + t1.split('\n')[0] + '）');
  ok(t1.indexOf('客户只有一家') > 0 && t1.split('\n').length === mkText.split('\n').length, '1b 补的句不动后文');
  ok(A.reQueryNote(two, t1) === t1, '1c 已补过的再过一遍不重复补');
  ok(A.reQueryNote(two, '已按本月起止日查，42.000 吨。') === '已按本月起止日查，42.000 吨。', '1d 回答里已有改查类说法（已按…）不补');
  const emp = [o('getOutbound', { date: '2026-09-20' }, '这天没有出库记录', []), o('getOutbound', { date: '2026-09-19' }, '9月19日出库 3 车')];
  ok(/先查了 2026-09-20，没有数据，改查 2026-09-19。/.test(A.reQueryNote(emp, '9月19日出库 3 车。')), '2a 先查那次是空的：写「没有数据」；A、B 按调用参数的实际写法');
  ok(!/没有数据/.test(A.reQueryNote(two, mkText)), '2b 先查那次有数：不写「没有数据」');
  const same = [o('getMySales', { start: '2026-09-01' }, '甲 1 吨'), o('getMySales', { start: '2026-09-01' }, '甲 1 吨')];
  ok(A.reQueryNote(same, mkText) === mkText, '3a 两次参数一样：不补');
  ok(A.reQueryNote([two[0]], mkText) === mkText, '3b 只调一次：不补');
  ok(A.reQueryNote([two[0], Object.assign({}, two[1], { tool: 'getStock' })], mkText) === mkText, '3c 两个不同的工具：不补');
  ok(A.reQueryNote([two[0], Object.assign({}, two[1], { prog: true })], mkText) === mkText, '3d 第二次是程序补查的：不算模型改查，不补');
  ok(A.reQueryNote(two, '这一项看不了，只有领导能看。') === '这一项看不了，只有领导能看。', '3e 拒答不补');
  // 评测判分器：补前 R2 红，补后 R2 绿（判分不动）
  const run = txt => ({ text: txt, toolOut: ['x'], calls: [{ name: 'getMySales', args: {} }, { name: 'getMySales', args: { start: '2026-09-01', end: '2026-09-20' } }], today: '2026-09-20' });
  const r2 = (txt) => { const g = P.processGrade({ q: '我这个月卖了多少' }, run(txt)); return (g.checks.find(x => x.name === 'R2改查需声明') || {}).ok; };
  ok(r2(mkText) === false && r2(t1) === true, '4a 判分器 R2：补之前红、补之后绿');
  // 真链路：桩模型先 getMySales 默认、再写明起止，回答不声明 → 线上最终回答带补句
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    const nTool = p.messages.filter(m => m.role === 'tool').length;
    if (nTool === 0) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getMySales', arguments: '{}' } }] }]), usage: { total_tokens: 5 } };
    if (nTool === 1) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c2', type: 'function', function: { name: 'getMySales', arguments: JSON.stringify({ start: '2026-09-01', end: '2026-09-20' }) } }] }]), usage: { total_tokens: 5 } };
    return { text: '您名下卖出的货见表。', messages: p.messages.concat([{ role: 'assistant', content: '您名下卖出的货见表。' }]) };
  };
  const r = await H.runOnce({ who: 'o-sA', q: '我这个月卖出多少', expect: {} }, script);
  const gms = (r.calls || []).filter(x => x.name === 'getMySales');
  ok(gms.length >= 2 && /先查了.*改查/.test(String(r.text || '')), '5a 真链路：模型调两次 getMySales 区间不同，最终回答带「先查了…改查…」（' + String(r.text || '').replace(/\n/g, '⏎').slice(0, 70) + '）');
  const mk = (id, d, w) => ({ _id: id, code: 'SJTH-202609-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '甲客户', customerName: '甲客户', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, exported: true, payStatus: 'paid', channel: 'external', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', items: [{ spec: 'Φ18×9000', weight: w, salePrice: 2590, saleAmount: w * 2590, settled: true, costPrice: 2400, truck: '晋A1' + id }] });
  const C = require('./d2050_common');
  C.seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders = s.orders.filter(o => o.mode !== 'out');
    s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30));
  });
  const rec6 = {};
  C.fake([{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { call: 'getOutbound', args: { from: '2026-09-21', to: '2026-09-22' } }, { say: '本月出了 2 车、60 吨。' }], rec6);
  C.as('o-bX');
  // 问717 O1b5afb force-range：问句只说「这个月」时模型写的别的区间会被程序纠正成问句期间，根本没有「换区间」；要走换回路径，问句须带具体月份（9月）
  const r6 = await C.ai.main({ action: 'assistant', question: '咱们这个月（9月）出了几车，各发给谁', history: [] });
  const t6 = String((r6.data && r6.data.text) || '');
  ok(/已按问句期间 2026-09-01 至 2026-09-20 查/.test(t6) && !/改查 /.test(t6), '6a 换区间那次是空的、线上原有「已按问句期间」已声明：不再叠补「改查」（' + t6.replace(/\n/g, '⏎').slice(-50) + '）');
  // 问717 force-range：问句只说「这个月」，模型把区间写成 09-21～09-22，程序按问句期间纠正——两次同区间，既不「已按问句期间」也不「先查…改查」
  C.seed(s => { s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true }); s.orders = s.orders.filter(o => o.mode !== 'out'); s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30)); });
  const rec6b = {};
  C.fake([{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { call: 'getOutbound', args: { from: '2026-09-21', to: '2026-09-22' } }, { say: '本月出了 2 车、60 吨。' }], rec6b);
  C.as('o-bX');
  const r6b = await C.ai.main({ action: 'assistant', question: '咱们这个月出了几车，各发给谁', history: [] });
  const t6b = String((r6b.data && r6b.data.text) || '');
  ok(!/改查 /.test(t6b) && t6b.indexOf('已按问句期间') < 0 && t6b.indexOf('没有数据') < 0 && /60\.000 吨/.test(t6b) && r6b.data.verified === true, '6b 问句只说这个月、模型写成别的区间：程序按问句期间纠正，不补「已按问句期间」「改查」，核数仍过（' + t6b.replace(/\n/g, '⏎').slice(-40) + '）');
  // 问260-4 补：空参调用现在由程序按问句期间补成与首次相同的区间——前后实际区间一样，不写「先查 A，改查 A」（原 6a 的 {} 写法实际测的是这条）
  C.seed(s => { s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true }); s.orders = s.orders.filter(o => o.mode !== 'out'); s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30)); });
  const rec6c = {};
  C.fake([{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { call: 'getOutbound', args: {} }, { say: '本月出了 2 车、60 吨。' }], rec6c);
  C.as('o-bX');
  const r6c = await C.ai.main({ action: 'assistant', question: '咱们这个月出了几车，各发给谁', history: [] });
  const t6c = String((r6c.data && r6c.data.text) || '');
  ok(!/改查 /.test(t6c) && /60\.000 吨/.test(t6c), '6c 空参调用被程序补成与首次相同的区间：不写「先查 A，改查 A」（' + t6c.replace(/\n/g, '⏎').slice(-40) + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2486_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2486 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
