// d4940 · 问197 纠偏 · 选工具层：问句里带单号（任何岗位、任何前缀、有无上文）就展开 getDocStatus，且排在 getPlanProgress／getMyPlans 之前可见。
// 真模型基线（审核 11-01）：「查一下 SJTH-202609-9xx 这张单」M4x 严口径 0/8，模型有的一个工具没调、有的调了 getPlanProgress／getMyPlans。
// 末行「共 N 项，通过 M，失败 K」。MUT=1 撤掉词表里的单号规则，应变红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load } = require('./load');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const root = path.join(__dirname, '..');
const asst = require(path.join(root, 'cloudfunctions/ai/assistant.js'));
let TSL = require(path.join(root, 'cloudfunctions/ai/toolsel.js'));
if (process.env.MUT === '1') {
  const src = fs.readFileSync(path.join(root, 'cloudfunctions/ai/toolsel.js'), 'utf8').replace('|[A-Za-z]{2,}-\\d{3,}/', '/');
  if (!/getDocStatus: X\(\/待办\|单号\|到哪一步\|单据状态\//.test(src)) throw new Error('变异没生效');
  const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, p => require(p.startsWith('.') ? path.join(root, 'cloudfunctions/ai', p) : p), path.join(root, 'cloudfunctions/ai'));
  TSL = m.exports;
}
const me = r => ({ role: r, _openid: 'o-x', name: 'x' });
const QS = ['查一下 SJTH-202609-900 这张单', '查一下 SJTH-202609-904 这张单', 'TH-20260930-12 到哪一步了', '帮我看看 PLAN-202610-088 的进度'];
const HIST = [[], [{ role: 'user', content: '我的计划有几张' }, { role: 'assistant', content: '见上。' }]];
['boss', 'admin', 'sales', 'purchase', 'keeper'].forEach(r => {
  const all = asst.toolsFor(r, me(r));
  if (!all.find(t => t.name === 'getDocStatus')) { console.log('跳过 ' + r + ' 无 getDocStatus'); return; }
  const bad = [];
  QS.forEach(q => HIST.forEach((h, i) => {
    const v = TSL.create(r, all, q, h, {}).view();
    if (!v.find(x => x.name === 'getDocStatus')) bad.push(q + '|上文' + i);
  }));
  ok(bad.length === 0, r + '：带单号的问句都展开 getDocStatus' + (bad.length ? '：' + bad.join('；') : ''));
});
const d = asst.toolsFor('boss', me('boss'));
const ds = d.find(t => t.name === 'getDocStatus'), pp = d.find(t => t.name === 'getPlanProgress'), mp = asst.toolsFor('sales', me('sales')).find(t => t.name === 'getMyPlans');
// 问1276 重钉：说明被问953-t7 瘦身成「问句带单号就用本工具」（少一个「里」，意思不变）；改成钉在开头（比原来的「出现即可」严），反证两条：改写开头必红
const HEAD = /^问句里?带单号就用本工具/;
ok(HEAD.test(ds.description), '工具说明开头写明「问句带单号就用本工具」');
ok(!HEAD.test('不带单号就用本工具，' + ds.description) && !HEAD.test(ds.description.replace('问句带单号就用本工具', '')), '反证：开头被改写或撤掉，这条会红');
ok(/getDocStatus/.test(pp.description) && /getDocStatus/.test(mp.description), '相邻的 getPlanProgress／getMyPlans 说明里指回 getDocStatus');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
