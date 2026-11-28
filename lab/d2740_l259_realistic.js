// d2740 · 问088 L259：题面不带演练味，已有 7 道车牌题豁免，名单只减不增。
// 反证：删掉 aieval/tools/realistic.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const R = require('./aieval/tools/realistic');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const q = s => [{ id: 'x', q: s }];
ok(R.scan(q('测试客户 A 这个月欠多少')).length === 1 && R.scan(q('张三的库存')).length === 1, '1 「测试客户 A」「张三」被抓');
ok(R.scan(q('晋A11111 最近拉了几趟')).length === 1 && R.scan(q('单号 123456 的计划')).length === 1, '2 11111、123456 这类顺子号被抓');
ok(R.scan(q('Φ18×9000 还有多少')).length === 0 && R.scan(q('晋B7K286 这个月拉了几趟')).length === 0 && R.scan(q('天津分公司这个月卖了多少')).length === 0, '3 真实风格的规格、车牌、问句不误抓');
ok(R.scan([{ id: 'truck', q: '晋A11111 最近拉了几趟' }]).length === 0, '4 豁免名单里的老题不报');
ok(R.EXEMPT.length <= 7, '5 豁免名单只许减不许增（上限 7）');
const bad = R.scan(R.allCases());
ok(R.allCases().length >= 250 && bad.length === 0, '6 现有全部 ' + R.allCases().length + ' 道题，除豁免外没有演练味题面' + (bad.length ? '：' + bad.map(b => b.id).join('、') : ''));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
