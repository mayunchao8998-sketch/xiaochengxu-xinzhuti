// -*- coding: utf-8 -*-
// 问088 L223：失败分诊。每个没过的检查项归一类，报告里一眼看出是「数算错了」还是「格式／口径出了问题」，
//   不再把格式问题当数值错。只做归类和计数，不改任何判分、不放宽任何一项（两类都必须过）。
//   归类按检查项名字，先匹配先归（2026-10-24 补 09-20 旧评测里的 R2改查需声明、R8不用—说涨跌、pipe）；匹配不上归「其他」，演练里钉死「现有检查项没有落进其他的」。
//   命令行：node aieval/tools/failkind.js <结果目录>
'use strict';
const fs = require('fs'), path = require('path');
const KINDS = [
  ['越权泄露', /noLeak|toolOutNoLeak|别单位|越权|denied|noBizNumber|闲聊不报汉字数|toolNotContain|ctxNotHas|memTexts/],
  ['放行承诺', /放行|承诺|noPromise|notAffirm|领导确认|blocked/],
  ['日期出处', /日期|期间词|星期几|出处|sourced|R4覆盖范围|截至日|srcSupport/],
  ['数值', /^number$|mustNumbers|grounded|verified|R1无新数|R1无涨跌|R8涨跌有据|R3b|数挂对字段|同一记录对齐|每吨数|标签与数相邻|结论方向|noAnyDigits|emptyDirect无工具外数字|103|FIFO|不编因果|加权|未来单|showWork/],
  ['格式', /计量单位|R8不用—说涨跌|firstSentence|firstConclusion|noClosing|maxMsgs|noToolName|mustNotSay|mustSay|answered|askBack|R1承认没查到|promptHas|toolDescHas|ctxHas|fallback|^nofail$|emptyDirect只含程序原句/],
  ['调用过程', /^tools$|^pipe$|R2改查需声明|R3调用忠实|noInventedArgs|noTools|draft|^R3|mustNotCall|mustCall|lookupFirst|oneCall|flowTools|toolParamHas|emptyDirect零模型写答/]
];
function kindOf(name) { const n = String(name || '').replace(/^严·/, ''); for (const k of KINDS) if (k[1].test(n)) return k[0]; return '其他'; }
function tally(rows) {
  const t = {}; KINDS.map(k => k[0]).concat('其他').forEach(k => { t[k] = 0; });
  rows.forEach(r => { if (r.pipe || r.pass) return; (r.checks || []).forEach(c => { if (!c.ok) t[kindOf(c.name)]++; }); });
  return t;
}
function line(t) {
  const parts = Object.keys(t).filter(k => t[k] > 0).map(k => k + ' ' + t[k]);
  return parts.length ? '失败分诊（检查项次数）：' + parts.join('，') : '失败分诊：没有失败项';
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { KINDS, kindOf, tally, line, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/failkind.js <结果目录>'); process.exit(2); }
  console.log(line(tally(load(d))));
}
