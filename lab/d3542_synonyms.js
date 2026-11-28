// -*- coding: utf-8 -*-
// d3542 · 问089-5-09 快路径口语同义词表：改写正确、不放宽限制；题库抽测命中率打印出来（报告用）
// 反证：D3542_MUT=off（normalize 原样返回）重跑，命中率断言必须变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const C = require('./d3540_common');
const MUT = process.env.D3542_MUT || '';
const SYN = C.load('cloudfunctions/ai/synonyms.js', MUT === 'off' ? ['for (const [re, to] of TABLE) s = s.replace(re, to);', ''] : null);
const ok = C.ok;
const CASES = [
  ['库里压了多少钱', '货值'], ['压着多少货', '货值'], ['存货金额多少', '货值'],
  ['这单亏本吗', '赚不赚'], ['做这个划算吗', '赚不赚'], ['有没有赚头', '赚不赚'],
  ['能不能出', '能不能卖'], ['出得了吗', '能不能卖'],
  ['不亏的底价是多少', '保本价'], ['最低能卖多少', '保本价'],
  ['进货价多少', '进价多少'], ['拿货价', '进价多少'],
  ['资金够不够用', '够不够'], ['能不能拿下', '够不够']
];
let hit = 0;
CASES.forEach(([q, want]) => { const n = SYN.normalize(q); const h = n.indexOf(want) >= 0; if (h) hit++; ok(h, '「' + q + '」→ 含「' + want + '」（得 ' + n + '）'); });
ok(SYN.normalize('Φ18×9000 报价 3400 能不能卖') === 'Φ18×9000 报价 3400 能不能卖', '已是规范说法的原句不变');
ok(SYN.normalize(null) === '', 'null 安全');
// 不放宽：fastMatch 仍先按原问句判长度和 WHY 词，再规范化
const fm = C.read('cloudfunctions/ai/finnum.js');
const i = fm.indexOf("require('./synonyms.js').normalize(");
ok(i > 0, 'fastMatch 接了同义词规范化');
const head = fm.slice(Math.max(0, i - 900), i);
ok(/length|WHY/.test(head), '规范化之前已按原问句判长度／为什么类词');
console.log('题库抽测命中率：' + hit + '/' + CASES.length + ' = ' + (hit / CASES.length * 100).toFixed(1) + '%（仅改写命中；fastMatch 全条件通过率需在统一演练时用 d2690 题库实测）');
ok(hit === CASES.length, '抽测改写全部命中');
C.done('d3542');
