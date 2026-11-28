// -*- coding: utf-8 -*-
// 问904：指代解析补口（词表层，不为某道题特判）：
//  ① 未来日（明天/后天）进时间词表；② 「昨天的呢」「明天的呢」（的＋呢）也算只补时段；③ 「那 Φ16 呢」「Φ16 的呢」换规格（上一问有规格换掉；没有就当筛选补上）；
//  ④ 裸规格「Φ16」不接（免得误改）；⑤ 反证：把词表还原成改前，这些必须红。
const path = require('path'), fs = require('fs');
const C = require(path.join(__dirname, '..', 'cloudfunctions/ai/carry219.js'));
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const H = [{ role: 'user', content: '今天出库情况' }];
const H2 = [{ role: 'user', content: 'Φ12×12000 还剩多少吨' }];
ok(C.rewrite('明天呢', H) === '出库情况，明天', '1 「明天呢」接上上一问的对象');
ok(C.rewrite('后天的呢', H) === '出库情况，后天', '2 「后天的呢」（的＋呢）');
ok(C.rewrite('昨天的呢', H) === '出库情况，昨天', '3 「昨天的呢」');
ok(C.rewrite('那 Φ16 呢', H2) === 'Φ16 还剩多少吨', '4 「那 Φ16 呢」换掉上一问的规格');
ok(C.rewrite('Φ25的呢', H2) === 'Φ25 还剩多少吨', '5 「Φ25的呢」换规格');
ok(C.rewrite('那 Φ16 呢', H) === '今天出库情况，Φ16', '6 上一问没规格＝补成筛选，不丢对象和时段');
ok(C.rewrite('Φ16', H) === 'Φ16' && C.rewrite('Φ25', H2) === 'Φ25', '7 裸规格不接');
ok(C.rewrite('本周呢', H) === '出库情况，本周' && /具体详情$/.test(C.rewrite('给我具体详情', H)), '8 原有句式不退');
ok(C.rewrite('那 Φ16 呢', []) === '那 Φ16 呢', '9 没有上文不乱接');
// ⑥ 连续短追问：省略句接省略句，回到最近一条完整问句再按顺序折进去（不把「明天呢」当上一问）
const hc = (qs) => { const h = []; qs.forEach(q => h.push({ role: 'user', content: q }, { role: 'assistant', content: '好' })); return h; };
ok(C.rewrite('昨天的呢', hc(['今天出库情况', '明天呢'])) === '出库情况，昨天', '11 「今天出库情况」→「明天呢」→「昨天的呢」接成完整问句');
ok(C.rewrite('那 Φ16 呢', hc(['Φ12×12000还剩多少', '那 Φ25 呢'])) === 'Φ16还剩多少', '12 连续换规格');
ok(C.rewrite('给我具体详情', hc(['今天出库情况', '本周呢'])) === '出库情况，本周，给我具体详情', '13 展开类接在折好的问句后');
ok(C.rewrite('上个月呢', hc(['本月出了多少货', '昨天的呢', '今日库存'])) === '今日库存，上个月', '14 中间夹了独立问句＝以它为准');
ok(C.rewrite('明天呢', hc(['明天呢'])) === '明天呢', '15 全是省略句没有完整问句＝不乱接');
// 反证：词表改前（去掉明天/后天、的＋呢只留一个、去掉裸规格）
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/carry219.js'), 'utf8');
ok(/明天\|后天/.test(src) && /\(\?:的\|呢\|吧\)\*/.test(src) && /SPEC_BARE/.test(src), '10 源码带三处补口');
console.log('共 ' + N + ' 项，失败 ' + K); process.exit(K ? 1 : 0);
