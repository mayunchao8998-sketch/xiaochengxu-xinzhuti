// -*- coding: utf-8 -*-
// d3443 · 问088 L139 自然语言查数不让模型写查询语句。（写好未跑）
// 现状判已满足：模型只能点名白名单工具并传参数，工具内部是写死的集合名与参数化条件。本演练把这一点钉成守卫。
// 反证：evalinj 往入口塞 eval、sqlinj 塞拼接查询串、nowl 去掉岗位白名单拦截。
const L = require('./lib_d313x');
const IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  evalinj: [IX, 'const def = asst.TOOLS[name];', 'const def = asst.TOOLS[name]; eval(String(q0));'],
  sqlinj: [IX, 'const def = asst.TOOLS[name];', "const def = asst.TOOLS[name]; const _s = 'SELECT * FROM ' + name;"],
  nowl: [IX, 'if (allowed.indexOf(name) < 0) { outs.push({ tool: name, denied: true });', 'if (false) { outs.push({ tool: name, denied: true });']
};
L.mutate(MUTS);
const dir = L.path.join(L.ROOT, 'cloudfunctions/ai');
const files = L.fs.readdirSync(dir).filter(f => /\.js$/.test(f));
const BAD = /\$where|new Function\s*\(|\beval\s*\(|\bSELECT\s+\S+\s+FROM\b|\.collection\(\s*(?:args|safe|a|params)\b/i;
const hits = files.filter(f => BAD.test(L.src('cloudfunctions/ai/' + f)));
L.ok(hits.length === 0, '1 云函数里没有 eval、动态函数、拼接查询串、按参数取集合名：' + hits.join(','));
const ix = L.src(IX);
L.ok(ix.indexOf('if (allowed.indexOf(name) < 0) { outs.push({ tool: name, denied: true });') > 0, '2 工具名不在本岗位白名单里就拒，不执行');
L.done(__filename, MUTS);
