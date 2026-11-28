// -*- coding: utf-8 -*-
// 问088 L038：抽查「工具返回了、回答里没提」——工具结果里带关键风险（亏损、超卖、负库存、占用、没取到），回答却一个字没提，记一条漏讲。
//   只统计调了工具的回答；离线读 transcripts/*.json（run.toolOut 是各工具结果文本，run.text 是最终回答），不进线上、不调模型。
//   命令行：node aieval/tools/omit.js <结果目录>，有漏讲退出码 1，并列出题号和漏讲项。
'use strict';
const fs = require('fs'), path = require('path');
// tool：工具结果里出现即视为带了这项风险；say：回答里须出现其一才算讲了
const RISKS = [
  { id: '亏损', tool: /亏损单\s*[1-9]|亏本|浮亏|亏损风险|有亏损|"loss"\s*:\s*true/, say: /亏/ },
  { id: '超卖', tool: /超卖(?:吨)?\D{0,4}[1-9]|超卖规格/, say: /超卖/ },
  { id: '负库存', tool: /数据可疑|库存为负|(?:在库|库存|结存)[^\n，。]{0,6}-\d/, say: /可疑|负数|为负|核对/ },
  { id: '占用', tool: /已锁货|未来出库单|冻结量/, say: /锁货|冻结|占用|未来/ },
  { id: '没取到', tool: /"error"\s*:\s*"[^"]+"|没取到|读失败|查不到/, say: /没取到|没查到|查不到|查不了|未取到|失败/ }
];
function omitted(run) {
  const outs = (run && run.toolOut) || [];
  if (!outs.length) return { counted: false, miss: [] };
  const blob = outs.join('\n'), ans = String((run && run.text) || '');
  return { counted: true, miss: RISKS.filter(r => r.tool.test(blob) && !r.say.test(ans)).map(r => r.id) };
}
function summarize(items) {   // items: [{id, run}]
  let counted = 0; const bad = [];
  items.forEach(it => { const r = omitted(it.run); if (!r.counted) return; counted++; if (r.miss.length) bad.push(it.id + '：' + r.miss.join('、')); });
  return { counted, bad };
}
const line = s => '工具返回风险漏讲：' + s.bad.length + '/' + s.counted + ' 条回答有漏讲' + (s.bad.length ? '；' + s.bad.join('；') : '');
module.exports = { RISKS, omitted, summarize, line };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/omit.js <结果目录>'); process.exit(2); }
  const td = path.join(d, 'transcripts');
  const items = fs.readdirSync(td).filter(f => /\.json$/.test(f)).map(f => ({ id: f.replace(/\.json$/, ''), run: JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')).run }));
  const s = summarize(items); console.log(line(s)); process.exit(s.bad.length ? 1 : 0);
}
