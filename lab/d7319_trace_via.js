// -*- coding: utf-8 -*-
// d7319 · 问1053-03 后半：TRACE 每个工具带 via（model 模型自己调／prefetch 程序预取／program 程序兜底补调），程序取的数出处不断链
// 反证：撤掉 trace.js 的 via → 红
const H = require('./_q650');
(async () => {
  H.reset({ traceOn: true });
  await H.ask('最近出了多少货');
  const t = H.traces()[0];
  H.ok(t && t.tools.length >= 1 && t.tools.every(x => ['model', 'prefetch', 'program'].indexOf(x.via) >= 0), '1 每个工具都带 via（' + JSON.stringify(t && t.tools.map(x => x.name + ':' + x.via)) + '）');
  H.ok(t && t.tools.some(x => x.via === 'model' || x.via === 'prefetch'), '2 本问的取数来源可分辨（桩模型自己调 getOutbound 或程序预取）');
  if (!H.isRevert) H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: ", via: o.pre ? 'prefetch' : o.prog ? 'program' : 'model' }", to: ' }' }], '①撤 via');
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
