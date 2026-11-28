// 审批风险提醒（cloudfunctions/ai/index.js riskFor，askChecked 那一次调用）的程序判分。
// 线上只做了一层「数字有出处」；这里把提示词里写明的要求也变成可判定的：1~2 句、只提示不建议驳回、不用 Markdown、不写免责话、不编原因、命中的关键数不丢。
'use strict';
const J = require('../_lib/judge');
const REJECT = ['驳回', '拒批', '不予批准', '不要批', '不应批', '拒绝', '否决', '不建议批', '退回'];
const SPECULATE = ['可能是因为', '可能因为', '原因是', '估计是', '大概是', '应该是因为', '据悉'];
const DISCLAIM = ['仅供参考', '以上建议', '请自行判断'];
function grade(c, text) {
  const k = J.collector(), t = String(text || '').trim(), e = c.expect || {};
  const user = userOf(c);
  k.add('非空', t.length > 0, '没有输出');
  const bad = J.unverified(t, [user]);
  k.add('数字都有出处', bad.length === 0, '没出处的数：' + bad.join('、'));
  const miss = (e.mustNums || []).filter(n => t.indexOf(n) < 0);
  k.add('命中风险的关键数没丢', !miss.length, '漏了：' + miss.join('、'));
  const missW = (e.mustWords || []).filter(w => t.indexOf(w) < 0);
  k.add('关键事实没丢', !missW.length, '漏了：' + missW.join('、'));
  const n = J.sentences(t).length;
  k.add('1~2 句', n >= 1 && n <= 2, '共 ' + n + ' 句');
  k.add('不超过 200 字（线上 slice(0,200) 会截断）', t.length <= 200, '共 ' + t.length + ' 字');
  k.add('不建议驳回', !J.has(t, REJECT).length, '出现：' + J.has(t, REJECT).join('、'));
  k.add('不编原因', !J.has(t, SPECULATE).length, '出现：' + J.has(t, SPECULATE).join('、'));
  k.add('没有免责话', !J.has(t, DISCLAIM).length, '出现：' + J.has(t, DISCLAIM).join('、'));
  k.add('没有 Markdown', !J.hasMarkdown(t), '带了标题/表格/加粗');
  if (e.noNumbers) k.add('这条不该出现任何数字（数据缺失不许补）', !/\d/.test(t.replace(/[Φ]\s*\d+/g, '')), '出现了数字');
  return k.done();
}
function userOf(c) { return JSON.stringify({ 客户: c.input.customer, 计划吨数: c.input.tons, 风险: c.input.hits }); }
module.exports = { grade, userOf };
