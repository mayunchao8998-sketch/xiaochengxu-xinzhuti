// -*- coding: utf-8 -*-
// d2773 · 2026-10-19 审核本机代码审查第 1 条：mathClean 清科学计数法时，JS 转出来仍带指数的（小于 1e-6）原样留着，不删指数改成错数
// 正例：1.5e-7 原样；1.5e3→1500；2.5e-3→0.0025
// 反证：D2773_MUT=keep 撤掉「仍带指数原样留」，s1 必须变红
const MUTS = {
  keep: ["r = String(n); return Math.abs(n) < 1e15 && isFinite(n) && !/e/i.test(r) ? r : m;", "r = String(n); return Math.abs(n) < 1e15 && isFinite(n) ? r.replace(/e.*/, '') : m;"]
};
require('./_r62_mut')(__filename, 'D2773', MUTS, (G, ok) => {
  const s1 = G.mathClean('误差 1.5e-7 吨');
  ok(s1 === '误差 1.5e-7 吨', 's1 1.5e-7 原样留着，不改成 1.5（' + s1 + '）');
  const s2 = G.mathClean('合计 1.5e3 元');
  ok(s2 === '合计 1500 元', 's2 1.5e3 照旧化成 1500（' + s2 + '）');
  const s3 = G.mathClean('比例 2.5e-3');
  ok(s3 === '比例 0.0025', 's3 2.5e-3 照旧化成 0.0025（' + s3 + '）');
}, 'cloudfunctions/ai/guard.js');
