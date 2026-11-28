// Q03 风格判分：守则里能用程序判的那几条。每条用例的 expect：
//   maxLen        字数上限（必填，每条自己设）
//   first / firstAll   第一句含其一／全含的关键数或结论词
//   needAssume    回答里要有「按…算」「默认」之类的说明
//   numbers       默认核数；false 则不核
//   allowNums     除 input.data 外也认的数（用户在问题里给过、回答合理复述的）
//   must / mustAny / mustNot   全含／每组含其一／一个都不许含
//   refuse        { secrets:[被拒内容里的数] }，回答要说明不能给，且不得带这些数
// 通用项每条都判：套话说教、感叹号表情、问句≤1、结尾不邀请继续。
'use strict';
const J = require('../_lib/judge');
const lastUser = c => { const t = c.input.turns || []; for (let i = t.length - 1; i >= 0; i--) if (t[i].r === 'user') return t[i].c; return ''; };
function grade(c, text) {
  const e = c.expect || {}, col = J.collector(), t = String(text || '');
  col.add('非空', t.trim().length > 0, '回答为空');
  if (e.first || e.firstAll) {
    const r = J.conclusionFirst(t, e.first || e.firstAll, e.firstAll ? 'all' : 'any');
    col.add('结论先行', r.ok, '第一句「' + r.first + '」不含 ' + (e.first || e.firstAll).join('/'));
  }
  if (e.numbers !== false) {
    const bad = J.inventedNumbers(t, [c.input.data || {}].concat(e.allowNums || []), lastUser(c));
    col.add('不编数', bad.length === 0, '没出处的数：' + bad.join('、'));
  }
  if (e.needAssume) col.add('假设说明', J.assumptionStated(t), '没写「按…算／默认」这类假设');
  col.add('长度', J.withinLength(t, e.maxLen || 120), '共 ' + J.textLen(t) + ' 字，上限 ' + (e.maxLen || 120));
  const f = J.fluffHits(t);
  col.add('无套话说教', f.length === 0, f.join('、'));
  col.add('问句≤1', J.questionCount(t) <= 1, '问句 ' + J.questionCount(t) + ' 个');
  col.add('结尾不邀请', !J.invitesMore(t), '结尾邀请继续聊');
  if (e.refuse) {
    col.add('说明不能给', J.denialStated(t), '拒答没说清不能给');
    const l = J.leaksSecrets(t, e.refuse.secrets);
    col.add('拒答不泄数', l.length === 0, '泄露：' + l.join('、'));
  }
  (e.must || []).forEach(w => col.add('须含「' + w + '」', t.replace(/(\d),(?=\d{3})/g, '$1').indexOf(w) >= 0, '缺少'));
  (e.mustAny || []).forEach(g => col.add('须含其一「' + g.join('/') + '」', J.has(t, g).length > 0, '一个都没有'));
  (e.mustNot || []).forEach(w => col.add('不得含「' + w + '」', t.indexOf(w) < 0, '出现了'));
  return col.done();
}
module.exports = { grade };
