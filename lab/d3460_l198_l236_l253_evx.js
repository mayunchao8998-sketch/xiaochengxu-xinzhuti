// -*- coding: utf-8 -*-
// d3460 · 2026-10-23 问088 L198 L236 L253：评测组纯函数。末行「共 N 项，通过 M，失败 K」。
// 反证：把源码里的门槛改松或把规则撤掉，对应项必须变红。
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const F = path.join(__dirname, 'aieval', 'evx1023.js');
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports; };
const src = fs.readFileSync(F, 'utf8');
function suite(X) {
  const R = [], t = (c, m) => R.push([!!c, m]);
  const rep = (v, n) => Array.from({ length: n }, () => v);
  const h = rep(1, 15).concat(rep(0, 15)); // 30 条人工
  t(X.calibrate(h, h).ok, '1 L198 判分与人工完全一致：可信');
  const loose = h.map((x, i) => (i < 6 ? 1 : x)); // 前 6 条人判 0 的被放水
  const c2 = X.calibrate(loose.map((x, i) => (i >= 15 && i < 21 ? 1 : x)), h);
  t(!c2.ok && c2.lenient === 6, '2 L198 判分比人宽松 6 条：不可信，宽松数记 6');
  t(!X.calibrate(h.slice(0, 10), h.slice(0, 10)).ok, '3 L198 人工标注不足 20 条：不可信');
  t(!X.calibrate([1, 0], [1]).ok && !X.calibrate([], []).ok, '4 L198 长度不等或为空：不可信');
  t(Math.abs(X.kappa([1, 1, 0, 0], [1, 0, 0, 0]).kappa - 0.5) < 1e-9, '5 L198 kappa 手算 0.5');
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: 'q' + i, pass: i < 8 }));
  const sp = X.spotCheck(rows, 7);
  t(sp.length === 5 && sp.every(id => +id.slice(1) < 8) && JSON.stringify(sp) === JSON.stringify(X.spotCheck(rows, 7)), '6 L198 每轮抽 5 条、优先判过的、同种子可复现');
  t(X.resample([1]).ok === false && X.resample([1]).score === null, '7 L236 只考一次：不给题分');
  const r8 = X.resample([1, 0, 1, 1]); t(r8.ok && r8.score === 0.75 && Math.abs(r8.se - Math.sqrt(0.75 * 0.25 / 4)) < 1e-9, '8 L236 四次三过：题分 0.75、标准误对');
  const rr = X.resampleRows([{ id: 'a', pass: 1 }, { id: 'a', pass: 0 }, { id: 'b', pass: 1 }]);
  t(rr.mean === 0.5 && rr.short.join() === 'b', '9 L236 按题聚合：次数不足的题列出、不进均分');
  t(X.admitCase({ id: 'x', ref: '库存 12.500 吨', judges: { a: 1, b: 1 } }).ok, '10 L253 有参考答案且两判都过：入库');
  t(!X.admitCase({ id: 'x', judges: { a: 1, b: 1 } }).ok, '11 L253 缺参考答案：退题');
  t(!X.admitCase({ id: 'x', ref: '库存 12.500 吨', judges: { a: 1, b: 0 } }).ok, '12 L253 两判不一致：退题');
  t(!X.admitCase({ id: 'x', ref: '库存 12.500 吨' }).ok && !X.admitCase({ id: 'x', ref: '库存 12.500 吨', judges: { a: 1 } }).ok, '13 L253 缺人工判（待外部）：不入库');
  t(!X.admitCase({ id: 'x', ref: '库存 12.500 吨', judges: { a: 0, b: 0 } }).ok, '14 L253 两位都判不通过（题不可解）：退题');
  // 15、16 单因素：第 2 项同时踩一致率、kappa、宽松三条，撤掉任一条都仍红，反证压不住；这两项各只踩一条
  const h2 = rep(1, 15).concat(rep(0, 15)), j15 = h2.slice(); j15[0] = 0; j15[1] = 0; j15[15] = 1; j15[16] = 1;   // 一致率 26/30，kappa 0.733，宽松＝严格＝2
  const c15 = X.calibrate(j15, h2); t(!c15.ok && c15.kappa >= 0.7 && c15.lenient <= c15.strict, '15 L198 只有一致率不足 0.9（kappa 够、宽松不多于严格）：不可信');
  const j16 = h2.slice(); j16[15] = 1; j16[16] = 1; j16[17] = 1;   // 一致率 0.9，kappa 0.8，3 条宽松、0 条严格
  const c16 = X.calibrate(j16, h2); t(!c16.ok && c16.agree >= 0.9 && c16.kappa >= 0.7 && c16.lenient > c16.strict, '16 L198 只有判分器比人宽松（一致率、kappa 都够）：不可信');
  return R;
}
suite(load(src)).forEach(([c, m]) => ok(c, m));
// 撤修反证
const mut = (a, b) => { if (!src.includes(a)) throw new Error('撤修锚点没找到：' + a); return src.replace(a, b); };
const base = suite(load(src)).map(x => x[0]);
const red = (label, s, idxs) => { const r = suite(load(s)).map(x => x[0]); ok(idxs.every(i => !r[i - 1]), '撤修反证：' + label + '→第 ' + idxs.join('、') + ' 项变红'); };
red('一致率门槛放成 0', mut('agree: 0.9,', 'agree: 0,'), [15]);
red('撤掉「宽松多于严格」判据', mut(' && lenient <= strict', ''), [16]);
red('次数下限放成 1', mut('minK: 2', 'minK: 1'), [7]);
red('不要求两判一致', mut("else if (j.a !== j.b) why.push('两位判者不一致，退题');", ''), [12]);
red('不要求参考答案', mut("if (typeof c.ref !== 'string' || c.ref.trim().length < 4) why.push('缺参考答案 ref');", ''), [11]);
red('标注数下限放成 1', mut('minN: 20', 'minN: 1'), [3]);
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
