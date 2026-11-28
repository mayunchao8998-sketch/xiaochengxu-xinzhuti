// -*- coding: utf-8 -*-
// 问885：每问一行结果——ok／降级／失败、出问题的步、耗时。只记不拦、不改答案、不影响判分。
// 降级＝模型有一步报错或超时、由程序兜底作答；失败＝没给出答案（含「连不上」）。步：select 选工具／write 成文／model 其他／''。
'use strict';
function of(ctx, ok, ms) {
  const calls = (ctx && ctx.calls) || [];
  const bad = calls.filter(c => c && c.error);
  const routed = String((ctx && ctx.routed) || '');
  const deg = bad.length > 0 || /:fallback$/.test(routed);
  const r = !ok ? '失败' : deg ? '降级' : 'ok';
  let step = '';
  if (bad.length) {
    const b = bad[bad.length - 1];
    const segs = Array.isArray(b.segs) ? b.segs : [];
    const last = segs[segs.length - 1];
    step = b.stepTimeout || b.answeredSteps === 0 ? 'select' : (b.answeredSteps > 0 ? 'write' : 'model');
    if (last && last.step) step = String(last.step);
  }
  return { r, step, ms: Number(ms) || 0 };
}
module.exports = { of };
