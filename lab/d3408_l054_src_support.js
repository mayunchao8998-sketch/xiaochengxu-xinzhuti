// -*- coding: utf-8 -*-
// d3408 · 问088 L054 出处支持度：单值格的数必须在它挂的出处行附近的工具原文里；万元还原。grade 里 ex.srcSupport 才启用。
const L = require('./lib_d313x');
L.mutate({
  unit_off: ['cloudfunctions/ai/ragsrc.js', "unit === '万元' ? Math.round(n * 10000 * 1e6) / 1e6 : n", 'n'],
  grade_hook: ['lab/aieval/grade.js', "if (ex.srcSupport) {", "if (false) {"]
});
const S = require('./aieval/srcsupport.js'), G = require('./aieval/grade.js');
const out = JSON.stringify({ rows: [{ code: 'SJTH-202610-001', line: 1, 吨: 12.48, 货款: 1234500 }] });
const raw = { cells: [{ k: '提货（吨）', v: '12.480', chk: 'one' }, { k: '货款（万元）', v: '123.45', chk: 'one' }], csrc: { '提货（吨）': [{ code: 'SJTH-202610-001', line: 1 }], '货款（万元）': [{ code: 'SJTH-202610-001', line: 1 }] } };
L.ok(S.check(raw, [out]).bad.length === 0 && S.check(raw, [out]).checked === 2, '1 吨原样、万元还原成元，都在出处行里');
const bad = JSON.parse(JSON.stringify(raw)); bad.cells[0].v = '99.000';
L.ok(S.check(bad, [out]).bad.length === 1, '2 数不在出处行里＝红');
const gone = JSON.parse(JSON.stringify(raw)); gone.csrc['提货（吨）'] = [{ code: 'SJTH-209999-999', line: 1 }];
L.ok(S.check(gone, [out]).bad.some(b => /找不到/.test(b.why)), '3 出处单号在工具原文里找不到＝红');
const sum = { cells: [{ k: '在库（吨）', v: '30.000', chk: 'sum' }], csrc: { '在库（吨）': [{ code: 'SJTH-202610-001', line: 1 }] } };
L.ok(S.check(sum, [out]).bad.length === 0, '4 合计格只查单号在原文里，不拿合计去单行里找');
const g = G.grade({ q: '提货多少', expect: { srcSupport: true } }, { text: '12.480 吨', calls: [], toolOut: [out], raw: bad });
L.ok(g.checks.some(c => c.name === 'srcSupport' && !c.ok), '5 grade 开了 ex.srcSupport 才判，数不对判红');
const g0 = G.grade({ q: '提货多少', expect: {} }, { text: '12.480 吨', calls: [], toolOut: [out], raw: bad });
L.ok(!g0.checks.some(c => c.name === 'srcSupport'), '6 没开不判，现有题判分一字不变');
L.done(__filename, { unit_off: 1, grade_hook: 1 });
