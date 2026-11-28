// -*- coding: utf-8 -*-
// d3404 · 问088 L050／L056：口径库字面检索兜底（环境变量 AI_KB_LEX=1 才开，默认关）；搜不到＝空，说「口径库里没有」。
const L = require('./lib_d313x');
L.mutate({
  default_on: ['cloudfunctions/ai/policy.js', "process.env.AI_KB_LEX !== '1' ? hit", "false ? hit"],
  role_leak: ['cloudfunctions/ai/ragsrc.js', 'index.docs.filter(d => !opts.role || !d.roles || d.roles.indexOf(opts.role) >= 0)', 'index.docs.slice()'],
  force_fill: ['cloudfunctions/ai/ragsrc.js', 'ranked.filter(x => x.exact > 0 || x.cov >= 0.34)', 'ranked']
});
require('./load');
const P = require('../cloudfunctions/ai/policy.js'), R = require('../cloudfunctions/ai/ragsrc.js');
delete process.env.AI_KB_LEX;
L.ok(P.pick({ role: 'boss' }, '毛利怎么算').length === 1 && P.pick({ role: 'boss' }, '哪些情况可以拦').length === 0, '1 默认关：关键词没命中就是空，与从前一致');
process.env.AI_KB_LEX = '1';
L.ok(P.pick({ role: 'boss' }, '哪些情况可以拦').map(e => e.id).join() === 'P01', '2 开关开：关键词没中的问法由字面检索补上');
L.ok(P.pick({ role: 'purchase' }, '额度只给谁').length === 0 && P.pick({ role: 'keeper' }, '额度只给谁').length === 0, '3 岗位过滤：物采、库管拿不到 P05 额度条（业务经理问736 起可看）');
L.ok(P.pick({ role: 'guest' }, '哪些情况可以拦').length === 0 && P.pick(null, '事后').length === 0, '4 客户、未登录一条都拿不到');
L.ok(R.kbText(R.search(P.kbIndex(), '明天天气怎么样', { role: 'boss' })) === R.NOT_FOUND && R.NOT_FOUND === '口径库里没有', '5 搜不到＝「口径库里没有」，不硬凑');
L.ok(R.search(P.kbIndex(), '进价额度运费核减', { role: 'boss' }).length === 0, '5b 只零散沾到几个词（覆盖不足三分之一、无精确词）：当作没有，不硬凑');
delete process.env.AI_KB_LEX;
L.done(__filename, { default_on: 1, role_leak: 1, force_fill: 1 });
