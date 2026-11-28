// -*- coding: utf-8 -*-
// d3996 · 审核退回：评测对程序追加行（风险／建议）的出处只认回包 judgeTail 逐字原文，模型自写「风险：」加编造数不算
//  1 真程序行：judgeTail 在答案里逐字出现 → 数格＋追加行计入出处
//  2 伪造：答案里自带「\n风险：…」但回包没有 judgeTail → 无出处
//  3 judgeTail 与答案对不上（改了字）→ 无出处
//  反证：把「必须逐字含」撤掉，第 3 项必须变红
process.env.UNITSTOCK_LEGACY_NEW = '1';
const fs = require('fs'), path = require('path');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
function run(src) {
  const m = { exports: {} };
  const f = path.join(__dirname, 'aieval', 'harness.js');
  const code = src.slice(src.indexOf('function judgeEvidence'), src.indexOf('module.exports'));
  new Function('module', code + '\nmodule.exports = judgeEvidence;')(m);
  return m.exports;
}
const src = fs.readFileSync(path.join(__dirname, 'aieval', 'harness.js'), 'utf8');
const check = (je, tag) => {
  const tail = '\n风险：库存净减 4.000 吨\n建议：请物采补 Φ18×9000';
  ok(je({ text: '正文' + tail, judgeTail: tail, cells: [{ k: '在库合计（吨）', v: '98.000' }] }).indexOf('4.000') >= 0, tag + '1 程序行计入出处');
  ok(je({ text: '正文\n风险：编造 777.000 吨', cells: [] }) === '', tag + '2 伪造「风险：」无出处');
  return je({ text: '正文\n风险：库存净减 5.000 吨\n建议：x', judgeTail: tail, cells: [] }) === '';
};
ok(check(run(src), ''), '3 回包原文与答案对不上：无出处');
const loose = src.replace("String(dd.text || '').indexOf(tail) < 0", 'false');
ok(loose !== src, '反证 锚点存在');
ok(!check(run(loose), 'm'), '反证 撤掉逐字核：第 3 项变红（被放过）');
console.log(bad ? 'd3996 ❌ ' + bad + ' 处不对（共 ' + n + ' 项）' : 'd3996 ✅ 全过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
