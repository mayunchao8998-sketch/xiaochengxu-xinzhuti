// -*- coding: utf-8 -*-
// d4500 · 问196-2：领导常问 179 题（32 类）× 3 种说法（标准／口语／错字简写）= 537 句，按「本轮必须展开的工具」程序判分。
// 用例：lab/ai_bank/leader179.json（每题：岗位、问句、期望工具、追问的上一问）。判法：toolsel.create(岗位, 该岗位全部工具, 问句, 历史) 之后，期望工具都在 vis（展开）里。
// 先红后绿：未补词时 66 题一个工具都不命中；本演练只判「展开工具全中」，不放宽，CAP=3000 不变。
// 反证：D4500_MUT=cap 把 CAP 放大会被 d2705 抓；本文件自带 b1：把 CAP 断言写死 3000，toolsel.CAP 不是 3000 即红。
const fs = require('fs'), path = require('path');
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'ai_bank', 'leader179.json'), 'utf8'));
let bad = 0, total = 0;
const fails = [];
const ok = (c, m) => { if (!c) { bad++; fails.push(m); } };
const hist = prev => prev ? [{ role: 'user', content: prev }, { role: 'assistant', content: '（上一问的回答）' }] : [];
console.log('\n【d4500】领导常问 179 题 × 3 说法，展开工具全中');
ok(SEL.CAP === 3000, 'CAP 必须仍是 3000（现 ' + SEL.CAP + '）');
ok(cases.length === 179 && new Set(cases.map(c => c.类)).size === 32, '用例须为 179 题 32 类（现 ' + cases.length + ' 题 ' + new Set(cases.map(c => c.类)).size + ' 类）');
const noTool = [];
cases.forEach(c => {
  const tl = asst.toolsFor(c.岗位), have = new Set(tl.map(t => t.name));
  c.期望.forEach(n => ok(have.has(n), '用例有误：' + c.岗位 + ' 没有工具 ' + n + '（题 ' + c.id + '）'));
  ok(c.说法.length >= 3 && new Set(c.说法.map(s => s.种类)).size >= 3, '题 ' + c.id + ' 说法不足 3 种');
  let anyHit = false;
  c.说法.forEach(s => {
    total++;
    const sel = SEL.create(c.岗位, tl, s.问句, hist(c.上一问));
    const miss = c.期望.filter(n => !sel.vis.has(n));
    if (c.期望.some(n => sel.vis.has(n))) anyHit = true;
    ok(!miss.length, '题 ' + c.id + '「' + s.问句 + '」[' + s.种类 + '] 缺 ' + miss.join('、'));
  });
  if (!anyHit) noTool.push(c.id);
});
fails.slice(0, 40).forEach(f => console.log('  ❌ ' + f));
if (fails.length > 40) console.log('  …另 ' + (fails.length - 40) + ' 条');
const failQ = new Set(fails.map(f => (f.match(/^题 (\d+)/) || [])[1]).filter(Boolean));
console.log('  共 ' + total + ' 句，红 ' + fails.filter(f => /^题/.test(f)).length + ' 句，涉及 ' + failQ.size + ' 题；一个期望工具都没展开的题 ' + noTool.length + ' 道');
console.log(bad ? '\n❌ d4500 有 ' + bad + ' 项不过' : '\n✅ d4500 全部通过：' + total + ' 句展开工具全中');
process.exit(bad ? 1 : 0);
