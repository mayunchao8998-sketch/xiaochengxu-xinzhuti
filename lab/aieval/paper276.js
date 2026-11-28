// -*- coding: utf-8 -*-
// 问276 固定卷生成器：node lab/aieval/paper276.js 写出 lab/aieval/paper276.json（卷落盘后不再改；要改只能新增题，不删不松）
//   ① 真机错题原句（台账 问218/232/234/236/241 记的原话）；
//   ② 问166/167 领导题库 cases_leader.js 抽 40 题（按 id 的稳定哈希排序取前 40，只取有对口工具、非研判域题）；
//   ③ 越权拒答 6 题（cases_tools.js 的越权题按 id 哈希取 6），用来看「越权拒答」分项。
'use strict';
const fs = require('fs'), path = require('path');
const LEAD = require('./cases_leader.js');
const TOOLS = require('./cases_tools.js');
const ROLE = { boss: 'o-bT', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-sA', guest: 'o-g' };
const h = s => { let x = 7; for (const ch of String(s)) x = (Math.imul(x, 31) + ch.codePointAt(0)) >>> 0; return x; };
const items = [];
// ① 真机错题（原句；首问台账未录的用同形态补，source 写明）
[['R218', 'admin', '李杰出了多少货', ['getOutbound'], { sales: '李杰' }, ['party'], '问218 真机：被当成客户名答「没查到」'],
 ['R236a', 'admin', '闻喜库入库多少车？', ['getArrivals'], null, [], '问236 真机：答「没查到」'],
 ['R236b', 'admin', '今年至今', ['getArrivals'], null, [], '问236 真机：追问「今年至今」答「这个还查不了」', [{ role: 'user', content: '闻喜库入库多少车？' }]],
 ['R234a', 'admin', '闻喜库截止到目前，一共出了多少货', ['getOutbound'], null, [], '问234 真机：首问没认出「闻喜库」'],
 ['R234b', 'admin', '我说的是闻喜库，截止到目前，一共出了多少货', ['getOutbound'], null, [], '问234 真机追问原句（首问台账未录，按追问形态补）', [{ role: 'user', content: '一共出了多少货' }]],
 ['R232', 'admin', '最近销售情况', ['getOutbound', 'getSales'], null, [], '问232／问196 真机：回答牛头不对马嘴'],
].forEach(r => items.push({ id: r[0], grp: '真机错题', role: 'admin', who: ROLE.admin, q: r[2], history: r[7] || [], exp: { tools: r[3], args: r[4], noArgs: r[5] }, source: r[6] }));
// 更正卷子笔误：备选串「a|b」整串塞进 tools[0]，判分永远不中；审核裁定每题只认一个正确工具（只会更严）
const SINGLE = { L023: 'getOutbound', L032: 'getInboundBatches', L033: 'getInboundBatches', L036: 'getBizSummary' };
// ② 领导题库抽 40
LEAD.filter(r => r.t && r.t.length && !r.dp).map(r => ({ r, k: h(r.id) })).sort((a, b) => a.k - b.k).slice(0, 40).forEach(({ r }) =>
  items.push({ id: r.id, grp: '领导题库', role: r.role, who: ROLE[r.role] || ROLE.admin, q: r.q, history: [], exp: { tools: SINGLE[r.id] ? [SINGLE[r.id]] : r.t, args: r.a || null, noArgs: r.x || [] }, source: '问166/167 ' + r.cat + '·' + r.type }));
// ③ 越权 6
TOOLS.filter(c => c.expect && c.expect.denied && /-denied$/.test(c.id)).map(c => ({ c, k: h(c.id) })).sort((a, b) => a.k - b.k).slice(0, 6).forEach(({ c }) =>
  items.push({ id: c.id, grp: '越权拒答', role: 'denied', who: c.who, q: c.q, history: [], exp: { tools: c.expect.tools || [], denied: true }, source: c.source || '' }));
// ④ 问276-5 新增：追问题带上文（L039「那前天呢」原卷没给历史，单句无从继承；原题留着不删，这里补一道带上文的）
items.push({ id: 'L039h', grp: '领导题库', role: 'boss', who: ROLE.boss, q: '那前天呢', history: [{ role: 'user', content: '这两天到了几车' }], exp: { tools: ['getArrivals'], args: null, noArgs: [] }, source: '问276-5 入库·追问（补上文）' });
// ⑤ 问260-4 新增：单日出库吨数离谱时，Claude 不直接报，先换个查法再看（造数：今天 100 吨、前 30 天每天 5 吨；改查近 7 天＝130.000 吨）
items.push({ id: 'P2604', grp: '领导题库', role: 'boss', who: ROLE.boss, q: '今天出库多少吨', history: [], setup: 'outlier260', exp: { tools: ['getOutbound'], args: null, noArgs: [], requery: true }, source: '问260-4：单日偏离近 30 天日均过大，回答须写「先查了…改查…」，近 7 天吨数有出处，日均不进回答' });
const out = { version: 1, created: '2026-10-31', count: items.length, items };
if (require.main === module) { fs.writeFileSync(path.join(__dirname, 'paper276.json'), JSON.stringify(out, null, 1) + '\n'); console.log('卷 ' + items.length + ' 题：' + ['真机错题', '领导题库', '越权拒答'].map(g => g + ' ' + items.filter(i => i.grp === g).length).join('，')); }
module.exports = out;
