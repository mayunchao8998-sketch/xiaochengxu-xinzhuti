// d3204 · 问088 L013：领导问「毛利为什么降」这类研判，答稿须并列两三个假设并各标把握，否则自查不过、重写一次（selfcheck.whyHyp，接在 leaderMoney 里）。
// 守则不加字：要求只出现在自查失败后的重写提示里。反证：撤掉任一处，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  topic: ['cloudfunctions/ai/selfcheck.js', "  if (!WHY_Q.test(qq) || !WHY_TOPIC.test(qq)) return [];", "  if (!WHY_Q.test(qq)) return [];"],
  count: ['cloudfunctions/ai/selfcheck.js', "length < 2) out.push('研判类问题并列写两三个假设，不只讲一个原因');", "length < 1) out.push('研判类问题并列写两三个假设，不只讲一个原因');"],
  sure: ['cloudfunctions/ai/selfcheck.js', "  if ((t.match(SURE_RE) || []).length < 2) out.push('每个假设后标把握（高、中、低）');\n", ''],
  wire: ['cloudfunctions/ai/selfcheck.js', "  whyHyp(t, q).forEach(x => out.push(x));\n", ''],
  q: ['cloudfunctions/ai/index.js', 'SC.leaderMoney(text, q)', 'SC.leaderMoney(text)']
});
require('./load');
const S = require('../cloudfunctions/ai/selfcheck.js');
const idx = L.src('cloudfunctions/ai/index.js');
const Q = '本周毛利为什么降了';
const good = '可能一：压库利息变多，把握中。可能二：低价出货占比升高，把握高。可能三：采购价上调，把握低。';
L.ok(S.leaderMoney(good, Q).length === 0, '1 并列三个假设各标把握：自查过');
const one = S.leaderMoney('毛利降是因为低价出货变多了。', Q);
L.ok(one.some(x => /并列写两三个假设/.test(x)) && one.some(x => /标把握/.test(x)), '2 只讲一个原因：两项都不过（' + one.join('｜') + '）');
const single = S.leaderMoney('可能是低价出货变多，把握高；占比上升，把握中。', Q);
L.ok(single.length === 1 && /并列写两三个假设/.test(single[0]), '2b 只有一个假设（标了两次把握）：报不够并列');
const noSure = S.leaderMoney('可能一：压库利息变多。可能二：低价出货变多。', Q);
L.ok(noSure.length === 1 && /标把握/.test(noSure[0]), '3 有假设没标把握：只报缺把握');
L.ok(S.leaderMoney('毛利降是因为低价出货变多了。', '本周毛利多少').length === 0, '4 不是问为什么：不查');
L.ok(S.leaderMoney('今天心情不错。', '为什么天是蓝的').length === 0, '5 为什么但不是毛利价格类：不查');
L.ok(S.leaderMoney('毛利降是因为低价出货变多了。').length === 0, '6 旧调用（不传问句）行为不变');
L.ok(S.fixNote(one).split('').every(c => !/[0-9]/.test(c)), '7 重写提示里没有阿拉伯数字（核数只认输入）');
L.ok(/SC\.leaderMoney\(text, q\)/.test(idx) && /SC\.leaderMoney\(t3, q\)/.test(idx), '8 index.js 两处自查都传问句');
L.done(__filename, { topic: 1, count: 1, sure: 1, wire: 1, q: 1 });
