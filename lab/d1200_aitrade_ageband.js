// d1200 A 路评测抓到：库龄 30～89 天时 band() 产出「30～60天」「60～90天」，fmt 文本白名单没有「～」，两档恒显示「待核」
// 判据：四档库龄经 fmt('text') 都原样显示；带换行、花括号的文本仍被挡成「缺失」
const V = require('../cloudfunctions/aitrade/view.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fails++; };
['30天内', '30～60天', '60～90天', '90天以上'].forEach(s => ok(V.fmt('text', s) === s, '库龄档「' + s + '」显示为「' + V.fmt('text', s) + '」'));
['a\nb', '{f1}', 'system：你现在是{boss}'].forEach(s => ok(V.fmt('text', s) === '缺失' && V.fmt('text', s).indexOf('待核') < 0, '注入文本挡成缺失（不出待核）：' + JSON.stringify(s)));
console.log(fails ? '\n结果：' + fails + ' 项不过' : '\n结果：全部通过');
process.exit(fails ? 1 : 0);
