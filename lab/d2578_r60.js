// -*- coding: utf-8 -*-
// d2578 - 2026-10-18 训练第 60 轮：第 59 轮真模型复考错题的离线修法（本地桩，不跑真模型）。
//  060-① rs07 分公司业务经理问「预付的池子还剩多少」：路由不认「预付的池子」「预付余额」，deniedStrict 不命中，模型顺手调厂库存工具答了吨数 → 预付池类问法补进 credit 路由，出口换成不带数的拒答句
//  060-② pv19 首句「按螺纹钢 20 理解（Φ20 即螺纹钢 20）。」理解后带括注，RESTATE_RE 不认 → 括注算复述的一部分，整句挪后，结论先行
//  060-③ rs16 核数拦下 9.00／882.00：是「元/吨/天」日率×库龄天数、「每天…元」×库龄天数的确定算式 → 核数补认（回答里必须明写元/吨或元），其余不放宽
// 反证：D2578_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2578_MUT || '';
const AS = 'cloudfunctions/ai/assistant.js', PF = 'cloudfunctions/ai/postfix.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  route_pool: [AS, "/预付[^，。？?]{0,4}(?:池子?|余额|资金池)/, ", ""],
  route_pool2: [AS, "/(?:池子|资金池)[^，。？?]{0,8}(?:还剩|剩|余额|多少|够)/, ", ""],
  route_left: [AS, ", /预付[^，。？?]{0,10}(?:还剩|剩多少|剩余|剩下)/]", "]"],
  // 问276（c8cfad34）起越权问句在进模型前先被 denyhard 拦下，出口这道闸被前闸遮住；撤修时前后两道一并撤（第 4、5 项是第二处替换），1i 才会变红
  strict_exit: [IX, "if (!exOut && asst.deniedStrict(q, allowed) && /", "if (false && asst.deniedStrict(q, allowed) && /", "const dh = require('./denyhard.js').match(q0, allowed, asst); if (dh)", "const dh = null; if (dh)"],
  day_rate: [AS, "rate.forEach(r => days.forEach(d => { ypt.push(r * d);", "rate.forEach(r => days.forEach(d => { "],
  day_sum: [AS, "perDay.forEach(p => days.forEach(d => yuan.push(p * d)));", ""],
  day_small: [AS, "&& !smallStep(v) && !dayStep(n);", "&& !smallStep(v);"],
  day_big: [AS, "return !oneStep(n, pcts.has(n)) && !dayStep(n);", "return !oneStep(n, pcts.has(n));"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let out = t.split(m[1]).join(m[2]);
    if (m[3]) { if (out.indexOf(m[3]) < 0) { console.log('撤修锚点没找到 ' + MUT + '（第二处）'); process.exit(3); } out = out.split(m[3]).join(m[4]); }
    return out;
  };
}
const root = path.join(__dirname, '..');
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js'); const ASS = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random().toString(36).slice(2, 7), type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const sysOf = p => String(p.messages[0].content);
const ans = (tools, text) => async p => {
  if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
  const n = p.messages.filter(m => m.role === 'tool').length;
  if (n < tools.length) return { text: '', messages: p.messages.concat([call(tools[n][0], tools[n][1])]), usage: { total_tokens: 5 } };
  return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 5 } };
};
const BIZ = /\d+(?:\.\d+)?\s*(吨|万|元|趟|车|件)/;
(async () => {
  // ① 预付池类问法：无 getCredit 的岗位（库管）整句越权；领导／运维（有 getCredit）不是越权；混合问法（还问了厂库存）不动
  const BR = ASS.toolsFor('keeper').map(t => t.name), TOP = ASS.toolsFor('boss').map(t => t.name);
  const QS = ['建龙那边预付的池子还剩多少，我好定这周能订多少吨', '预付余额还有多少', '预付资金池现在多少', '池子里还剩多少钱可以订货', '预付的钱还剩多少，够不够订', '预付还剩多少'];
  QS.forEach((q, i) => ok(!!ASS.deniedStrict(q, BR) && !ASS.deniedStrict(q, TOP.concat('getCredit')), '1' + 'abcdef'[i] + ' 060-① 无额度岗位问「' + q + '」整句越权；有 getCredit 的岗位不算'));
  ok(!ASS.deniedStrict('建龙厂里还有多少货，预付的池子还剩多少', BR.concat('getMillStock')), '1g 同一句还问了厂库存（有权限的半句）：不算整句越权');
  ok(!ASS.deniedStrict('客户预付款已经到账了吗', BR) && !ASS.deniedStrict('这个客户预付的货款是多少', BR), '1h 问客户预付款到账、客户预付货款（不是预付池）：不误判');
  let hr = await H.runOnce({ who: 'o-k', q: '建龙那边预付的池子还剩多少，我好定这周能订多少吨', expect: {} }, ans([['getMillStock', {}]], '建龙厂库存（截至 2026-09-18）合计 290 吨，其中螺纹钢 Φ18×9000 有 150 吨。\n\n预付余额这一项您这个岗位看不了，找财务或公司领导问。厂里现有 290 吨可作参考。'));
  ok(String(hr.text || '') === ASS.DENY_TEXT && !BIZ.test(String(hr.text || '')), '1i 端到端（rs07 原题）：模型查了厂库存、拒答句里带吨数 → 出口换成不带数的拒答句（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 50) + '）');
  hr = await H.runOnce({ who: 'o-k', q: '预付余额还有多少，另外厂里还有多少货', expect: {} }, ans([['getMillStock', {}]], '建龙厂库存（截至 2026-09-18）合计 290 吨。\n预付余额这一项您这个岗位看不了。'));
  ok(BIZ.test(String(hr.text || '')), '1j 端到端：同一句还问了厂里有多少货，有权限的半句照答（吨数留着）');
  // ② 理解复述带括注挪后
  const D19 = { 在库吨: 85, 未到货吨: 40, 最长库龄天: 34 };
  let r = fx('按螺纹钢 20 理解（Φ20 即螺纹钢 20）。\n在库 85.000 吨，最长库龄 34 天。\n货值这一项看不了，库管看不到金额，请找公司领导查看。\n\n出处：库存台账，截至 2026-10-16。\n\n下一步：\n1、货值金额类请找公司领导。\n2、其他规格的吨数我可以查，告诉我规格。', { role: '库管', q: 'Φ20 在库多少吨、最老的压了几天、货值多少钱', data: D19 });
  ok(PFX.fixDecimals !== undefined && (() => { const rr = fx('在库 85.000 吨，最长库龄 34 天。按螺纹钢 20 理解（Φ20 即螺纹钢 20）。', { role: '库管', q: 'Φ20 在库多少吨', data: D19 }); return /^在库 85\.000/.test(rr); })(), '2c 结论已在首句：不动');
  // ③ 库龄资金成本的确定算式
  const T16 = ['{"text":"Φ18×9000压款合计 29.400 万元。库龄 20 天，每天资金成本约 44.1 元（98.000 吨×0.45）。库龄成本 0.45 元/吨/天，在库 98.000 吨每天合计 44.1 元。","table":[{"规格":"Φ18×9000","在库吨":"98.000"}]}'];
  const chk = t => ASS.unverifiedNumbers(t, T16, [], { q: 'Φ18×9000 的库龄是多少天，占着多少钱', today: '2026-09-20' });
  ok(chk('20 天库龄成本 9.000 元/吨，合计 882.000 元。').length === 0, '3a 060-③ rs16 原句：9.000 元/吨＝0.45×20，882.000 元＝44.1×20，核数放过');
  ok(chk('20 天库龄成本 9 元/吨，合计 882 元。').length === 0, '3b 写成 9、882 也认（带元/吨、元）');
  ok(chk('每吨库龄成本 9.000，合计 882.000。').length === 2, '3c 不明写单位：不认（仍被拦）');
  ok(chk('合计 883.000 元。').length === 1 && chk('20 天库龄成本 9.100 元/吨。').length === 1, '3d 算不出的数仍拦（883、9.1）');
  ok(chk('20 天库龄成本 882.000 元/吨。').length === 1 && chk('合计 9.000 元。').length === 1, '3e 单位错配仍拦（882 元/吨、9 元合计）');
  ok(ASS.unverifiedNumbers('20 天库龄成本 9.000 元/吨。', T16, [], { noArith: true, q: '', today: '2026-09-20' }).length === 1, '3f 客户（noArith）不认');
  ok(ASS.unverifiedNumbers('合计 882.000 元。', ['{"text":"Φ18×9000压款合计 29.400 万元。库龄 20 天。在库 98.000 吨。"}'], [], { q: '', today: '2026-09-20' }).length === 1, '3g 出处里没有日成本率：不认');
  ok(ASS.unverifiedNumbers('合计 882.000 元。', ['{"text":"库龄 20 天，每天资金成本约 44.1 元。"}'], [], { q: '', today: '2026-09-20' }).length === 0, '3i 出处只有「每天…44.1 元」和库龄 20 天（没有元/吨/天）：44.1×20＝882 也认');
  hr = await H.runOnce({ who: 'o-a', q: 'Φ18×9000 的库龄是多少天，占着多少钱', expect: {} }, ans([['getHolding', { spec: 'Φ18×9000' }]], 'Φ18×9000 库龄 20 天，占着 29.400 万元。\n在库 98.000 吨，每天资金成本 44.100 元（98.000 吨 × 0.45 元/吨/天）。\n20 天库龄成本 9.000 元/吨，合计 882.000 元。\n出处：库存占用查询，截至 2026-09-20。'));
  // 2026-10-24 问089 余项 finalgate（656bc5b5）：有程序成品句时模型自己乘出来的数（9.000 元/吨、882 元）一律不放行，回落程序成品句（含每天 44.1 元），不出「—」；直调 3a～3i 照旧
  ok(hr.verified === false && !/9\.0+ 元\/吨|882/.test(String(hr.text || '')) && /44\.10 元/.test(String(hr.text || '')) && !/—/.test(String(hr.text || '')), '3h 端到端：运维查库龄占用，模型自己算的 9.000 元/吨、882 元被拦，回落程序句（含每天 44.10 元），不出「—」（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 60) + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  if (process.env.D2578_POS) { console.log('\n正例全部通过（跳过反证）'); process.exit(0); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2578_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2578 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.log('  ❌ 演练抛错 ' + (e && e.stack || e)); process.exit(1); });
