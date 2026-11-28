// -*- coding: utf-8 -*-
// d4501 · 问197-5：「今天发了多少货」不许被选成到货。凡「发、出、拉走、出库、直发」类动词（且没有「到、进、入库」）优先出库（getOutbound）；「到、进、入库」才到货（getArrivals）；两头都说就两个都展开。
// 判法：工具展开（toolsel.create）里，出库侧句子第一个展开的非常驻工具必须是 getOutbound 且不展开 getArrivals；到货侧反过来；路由兜底（assistant.routeFor）同向。
// 反证：把 toolsel 里「出库侧不展开到货」那行撤掉重载，必须有出库侧句子红（证明断言抓得到）。
const fs = require('fs'), path = require('path'), Module = require('module');
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const OUT = ['今天发了多少货', '今天发货多少', '今天出了多少货', '今天拉走多少车', '昨天出库多少吨', '今天直发多少', '本周发了几车', '今日发车几趟', '今天发了多少吨'];
const IN = ['今天到了多少货', '今天进了几车', '今天入库多少', '昨天到货几车', '今日入库量', '这周进了几车货'];
const BOTH = ['今天发了多少货，到了多少', '今天进了多少、出了多少'];
const first = (role, q, SELM) => { const s = (SELM || SEL).create(role, asst.toolsFor(role), q, []); const res = new Set(SEL.RESIDENT[role]); const v = [...s.vis].filter(n => !res.has(n)); return { first: v[0], vis: s.vis }; };
const run = (SELM, tag) => {
  const r = [];
  ['boss', 'admin'].forEach(role => {
    OUT.forEach(q => { const o = first(role, q, SELM); r.push([o.first === 'getOutbound' && !o.vis.has('getArrivals'), tag + role + ' 出库侧「' + q + '」首个展开 getOutbound、不展开 getArrivals（实际首个 ' + o.first + '，到货' + (o.vis.has('getArrivals') ? '已' : '未') + '展开）']); });
    IN.forEach(q => { const o = first(role, q, SELM); r.push([o.first === 'getArrivals', tag + role + ' 到货侧「' + q + '」首个展开 getArrivals（实际 ' + o.first + '）']); });
    BOTH.forEach(q => { const o = first(role, q, SELM); r.push([o.vis.has('getArrivals') && o.vis.has('getOutbound'), tag + role + ' 两头都问「' + q + '」两个都展开']); });
  });
  return r;
};
console.log('\n【d4501】出库优先于到货（问197-5）');
run(null, '').forEach(x => ok(x[0], x[1]));
// 路由兜底（assistant.ROUTES）
const names = asst.toolsFor('boss').map(t => t.name);
OUT.forEach(q => ok((asst.routeFor(q, names, []) || {}).tool === 'getOutbound', '路由兜底：「' + q + '」→ getOutbound'));
['今天到了几车', '今天进了几车', '昨天到货几车'].forEach(q => ok((asst.routeFor(q, names, []) || {}).tool === 'getArrivals', '路由兜底：「' + q + '」→ getArrivals'));
// 目录里两个工具的一句话让模型分得清
ok(/发|出|拉走/.test(SEL.CATALOG.getOutbound) && /到|进|入库/.test(SEL.CATALOG.getArrivals) && !/到|进/.test(SEL.CATALOG.getOutbound.replace('直发', '')), '目录一句话：出库写发、出、拉走；到货写到、进、入库');
// 反证：撤掉出库侧不展开到货的两处，必须红
{
  const f = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'toolsel.js');
  let src = fs.readFileSync(f, 'utf8');
  const a = "if (flow === 'out') { const ai", b = "if (false) { const ai", c = "!(flow === 'out' && n === 'getArrivals')", d = 'true';
  ok(src.indexOf(a) >= 0 && src.indexOf(c) >= 0, '反证锚点在');
  src = src.split(a).join(b).split(c).join(d);
  const mod = new Module(f, module); mod.filename = f; mod.paths = Module._nodeModulePaths(path.dirname(f)); mod._compile(src, f);
  const red = run(mod.exports, '[反证] ').filter(x => !x[0]).length;
  ok(red > 0, '反证：撤掉后出库侧有 ' + red + ' 句变红');
}
console.log(bad ? '\n❌ d4501 有 ' + bad + ' 项不过' : '\n✅ d4501 全部通过');
process.exit(bad ? 1 : 0);
