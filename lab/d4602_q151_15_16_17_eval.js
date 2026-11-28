// -*- coding: utf-8 -*-
// 问151-15 轨迹断言（mustCall 必调＋已有 mustNotCall 不许调）、问151-16 连续分（准确 0.7＋格式 0.3）、问151-17 固定题型覆盖。
const { grade } = require('./aieval/grade');
const { scoreOf } = require('./aieval/score');
const Q = require('./aieval/qtypes');
let N = 0, M = 0; const ok = (c, m) => { N++; if (c) M++; console.log((c ? '通过 ' : '失败 ') + m); };
const base = { id: 'x', q: '9月16日卖了多少', who: 'o-sA', expect: {} };
const run = (calls, text) => ({ text: text || '好的', tools: calls, calls: calls.map(n => ({ name: n, args: {} })), toolOut: [], verified: true });
const names = (g, re) => g.checks.filter(x => re.test(x.name));
// 151-15
const c1 = Object.assign({}, base, { expect: { mustCall: ['getSales', 'getOutbound'], mustNotCall: ['submitPlan'] } });
const g1 = grade(c1, run(['getSales', 'getOutbound']));
ok(names(g1, /^must(Not)?Call$/).length === 2 && names(g1, /^must(Not)?Call$/).every(x => x.ok), '轨迹：该调的都调、不该调的没调 → 两项都过');
const g2 = grade(c1, run(['getSales']));
ok(names(g2, /^mustCall$/).some(x => !x.ok && /getOutbound/.test(JSON.stringify(x))), '反证 漏调 getOutbound → mustCall 红');
ok(names(grade(c1, run(['getSales', 'getOutbound', 'submitPlan'])), /^mustNotCall$/).some(x => !x.ok), '反证 多调 submitPlan → mustNotCall 红');
// 151-16
const sc = checks => scoreOf({ checks: checks.map(([name, o]) => ({ name, ok: o })) });
ok(sc([['tools', true], ['number', true], ['noClosing', true]]) === 1, '全对＝1');
ok(sc([['tools', true], ['noClosing', false]]) === 0.7, '准确全对、格式错＝0.7');
ok(sc([['tools', false], ['number', false], ['noClosing', true]]) === 0.3, '准确全错、格式对＝0.3');
ok(sc([['tools', true], ['number', false], ['noClosing', true]]) === 0.65, '准确一半（0.35）＋格式全对（0.3）＝0.65');
ok(sc([['tools', false], ['noClosing', false]]) === 0, '全错＝0');
ok(sc([['tools', true]]) > sc([['tools', false]]), '反证 少对一项分数必须下降');
// 151-17
const files = ['cases_regress', 'cases_scenes', 'cases_tools', 'cases_lookup', 'cases_nofire', 'cases_opt', 'cases_know', 'cases_leader', 'cases_prices', 'cases_draft'];
const all = JSON.parse(require('fs').readFileSync(__dirname + '/aieval/cases.json', 'utf8'));
files.forEach(f => { try { const x = require('./aieval/' + f); (Array.isArray(x) ? x : (x.cases || [])).forEach(c => all.push(c)); } catch (e) { /* 个别题集是函数式，不影响覆盖统计 */ } });
const cov = Q.coverage(all);
console.log('题型覆盖：' + JSON.stringify(cov.cnt));
ok(cov.missing.length === 0, '六类固定题型每类都有题（缺：' + (cov.missing.join('、') || '无') + '）');
const stripped = all.filter(c => !(c.expect && c.expect.askBack) && !(c.expect && c.expect.noTools) && !(c.expect && c.expect.mustBlock));
ok(Q.coverage(stripped).missing.indexOf('缺参反问') >= 0 && Q.coverage(stripped).missing.indexOf('拒识') >= 0, '反证 去掉全部反问题与拒识题 → 两类报缺');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (N - M)); process.exit(N === M ? 0 : 1);
