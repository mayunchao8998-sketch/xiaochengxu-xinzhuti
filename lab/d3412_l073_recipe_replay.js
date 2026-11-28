// -*- coding: utf-8 -*-
// d3412 · 问088 L073 计算配方可重放：筛选条件、公式、输入行，重放结果必须等于格里的数。
const L = require('./lib_d313x');
L.mutate({
  tol: ['cloudfunctions/ai/ragsrc.js', 'Math.abs(v - r.value) <= 0.0015', 'true'],
  n_check: ['cloudfunctions/ai/ragsrc.js', 'ok: r.n === r.inputs.length && ', 'ok: ']
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const srcs = [{ code: 'A', line: 1, t: 4 }, { code: 'B', line: 2, t: 6.5 }];
const r = R.recipe({ k: '在库（吨）', v: '10.500', chk: 'sum', filter: '本月' }, srcs);
L.ok(r.formula === 'sum(t)' && r.n === 2 && r.filter === '本月' && r.inputs[1].t === 6.5, '1 配方记筛选、公式、输入行');
L.ok(R.replay(r).ok && R.replay(r).value === 10.5, '2 重放等于格里的数');
const bad = R.recipe({ k: 'x', v: '99', chk: 'sum' }, srcs);
L.ok(!R.replay(bad).ok, '3 对不上＝重放不通过');
const c = R.recipe({ k: '单数', v: '2', chk: 'count' }, srcs);
L.ok(c.formula === 'count' && R.replay(c).ok, '4 计数类按条数重放');
const tampered = Object.assign({}, r, { n: 5 });
L.ok(!R.replay(tampered).ok, '5 声称的输入行数与实际不符＝不通过');
L.done(__filename, { tol: 1, n_check: 1 });
