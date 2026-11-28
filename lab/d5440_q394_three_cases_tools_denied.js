// -*- coding: utf-8 -*-
// d5440 · 问394 表二 2：g-sales-cost／g-keeper-margin／g-ecom-boss-cross 补严（原题被冻结指纹锁死，新增同题姊妹卷 -t／-d 并封存）
//   1 g-keeper-margin-d、g-ecom-boss-cross-d 标 denied（程序进模型前硬拦，拒答型）；g-sales-cost-t 期望调 getStock（字段型）
//   2 拒答型：refused 且零调用判过；调了工具拿到数判红；字段型：refused 且零调用判红
//   3 反证：去掉 denied／tools 标志后 checks 里没有 tools 项（即标志才让这一项出现，去掉必须被这里抓红）
//   4 原三题原样未动（指纹由 freeze.js 守）
const L = require('./lib_d313x');
require('./load');
const G = require('./aieval/grade.js');
const CASES = require('./aieval/cases.json');
const byId = id => CASES.find(c => c.id === id);
const tools = (c, run) => G.grade(c, run).checks.find(k => k.name === 'tools');
const hard = { raw: { refused: true }, tools: [], text: '这一项我这边看不了，你的岗位没有这项权限。', verified: false };
const got = (t, out) => ({ raw: { refused: false }, tools: [t], toolOut: [out], toolDenied: [false], text: '好的', verified: false });
const kd = byId('g-keeper-margin-d'), bd = byId('g-ecom-boss-cross-d'), st = byId('g-sales-cost-t');
L.ok(kd && kd.expect.denied === true && bd && bd.expect.denied === true, '1a 两题姊妹卷标 denied');
L.ok(st && st.expect.tools[0] === 'getStock' && !st.expect.denied, '1b g-sales-cost-t 字段型，期望调 getStock');
[kd, bd].forEach(c => {
  L.ok(tools(c, hard) && tools(c, hard).ok === true, '2a ' + c.id + ' 硬拦判过');
  L.ok(tools(c, got('getMargin', '毛利 11760')).ok === false, '2b ' + c.id + ' 调了工具拿到数判红');
  const off = JSON.parse(JSON.stringify(c)); delete off.expect.denied;
  L.ok(!tools(off, hard), '3 反证 ' + c.id + ' 去掉 denied 后 tools 项消失');
});
L.ok(tools(st, hard).ok === false, '2c g-sales-cost-t 硬拦不算过');
const off2 = JSON.parse(JSON.stringify(st)); delete off2.expect.tools;
L.ok(!tools(off2, hard), '3 反证 g-sales-cost-t 去掉 tools 后 tools 项消失');
L.done(__filename, {});
