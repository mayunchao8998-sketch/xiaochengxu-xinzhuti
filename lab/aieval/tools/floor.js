// -*- coding: utf-8 -*-
// 问088 L227：不用 AI、纯规则的地板分。拿云函数里的规则路由 routeFor 去答「该调哪个工具」，
//   命中率就是地板；模型的选工具得分必须高于地板才算 AI 有用。只算要求调工具的题，不碰模型。
//   命令行：node aieval/tools/floor.js [模型选工具得分%]，给了得分且不高于地板退出码 1。
'use strict';
function wants(c) { const t = c.expect && c.expect.tools; return Array.isArray(t) && t.length > 0; }
// route：(问句) => {tool} 或 null；cases：题目数组
function floor(cases, route) {
  const qs = cases.filter(wants); let hit = 0; const miss = [];
  qs.forEach(c => {
    let r = null; try { r = route(c.q); } catch (e) { r = null; }
    if (r && r.tool && c.expect.tools.indexOf(r.tool) >= 0) hit++; else miss.push(c.id);
  });
  return { n: qs.length, hit: hit, miss: miss, pct: qs.length ? hit / qs.length * 100 : 0 };
}
function line(f) { return '纯规则地板：' + f.hit + '/' + f.n + '，' + f.pct.toFixed(1) + '%'; }
function beats(modelPct, f) { return typeof modelPct === 'number' && modelPct > f.pct; }
module.exports = { wants, floor, line, beats };
if (require.main === module) {
  const { asst } = require('../../d2050_common'); const R = require('./realistic');
  const ALL = Object.keys(asst.TOOLS);
  const f = floor(R.allCases(), q => asst.routeFor(q, ALL, [], {}));
  console.log(line(f));
  const m = process.argv[2] === undefined ? undefined : Number(process.argv[2]);
  if (m !== undefined) { const ok = beats(m, f); console.log('模型得分 ' + m + '%，' + (ok ? '高于' : '不高于') + '地板'); process.exit(ok ? 0 : 1); }
}
