// -*- coding: utf-8 -*-
// d7327 · 问1004-135（Ze02426「提了的计划卡在哪个环节」选工具那步慢）：离线分诊——首答只一轮写作、预取 getFunnel 85ms 已覆盖、没带工具；
//   进模型共约 4.4k 字：守则 3613（其中「小程序说明」343 字白带，因 HOWTO 把「在哪个环节」的「在哪」当成问操作入口）＋数据约 790（表去重复列名省约 110 字）。
//   治：①HOWTO 的「在哪」不再吃「在哪个环节／在哪一步」（操作入口问法照旧）；②getFunnel 的表送模型前同其余三大工具去重复列名。数一字不改。
//   反证 D7327_MUT=1：撤掉这两处 → 必红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const MUT = process.env.D7327_MUT === '1';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const restore = [];
if (MUT) {
  const rf = path.join(AI, 'route.js'), ff = path.join(AI, 'fetchcap.js');
  const r0 = fs.readFileSync(rf, 'utf8'), f0 = fs.readFileSync(ff, 'utf8');
  restore.push([rf, r0], [ff, f0]);
  if (r0.indexOf('在哪(?!个?(?:环节|一?步|阶段|节点))') < 0 || f0.indexOf(", 'getFunnel']") < 0) throw new Error('找不到改动点');
  fs.writeFileSync(rf, r0.replace('在哪(?!个?(?:环节|一?步|阶段|节点))', '在哪'));
  fs.writeFileSync(ff, f0.replace(", 'getFunnel']", ']'));
  const back = () => restore.forEach(([f, t]) => fs.writeFileSync(f, t));
  process.on('exit', back); process.on('SIGINT', () => { back(); process.exit(1); });
}
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const route = require(path.join(AI, 'route.js'));
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const Q = '提了的计划卡在哪个环节';
ok(route.helpFree(Q, []) === true, '「' + Q + '」首问不送小程序说明');
ok(route.helpFree('计划卡在哪一步', []) === true && route.helpFree('提了的计划在哪个阶段', []) === true, '「卡在哪一步／在哪个阶段」同样不送');
ok(route.helpFree('提计划在哪里点', []) === false && route.helpFree('提计划在哪个页', []) === false && route.helpFree('在哪看周报', []) === false, '真问操作入口（在哪里点／在哪个页／在哪看）照旧送说明');
ok(route.helpFree('怎么提计划', []) === false, '「怎么」类照旧送说明');
(async () => {
  const seen = [];
  llm._setModel(async p => { seen.push((p.messages || []).map(m => ({ role: m.role, c: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }))); throw new Error('取消'); });
  as('o-bT'); seed(S);
  await ai.main({ action: 'assistant', question: Q });
  const m = seen[0] || [], sys = (m.filter(x => x.role === 'system')[0] || {}).c || '', usr = (m.filter(x => x.role === 'user').pop() || {}).c || '';
  ok(sys.length > 0 && sys.indexOf('小程序说明') < 0, '首轮守则不含「小程序说明」（守则 ' + sys.length + ' 字）');
  ok(/"表":|"table":\{"列":/.test(usr) && usr.indexOf('"环节":"提计划"') < 0 && usr.indexOf('"提计划"') >= 0, '首轮数据里的表去了每行重复列名，数仍在（数据段 ' + usr.length + ' 字）');
  ok(usr.indexOf('1') >= 0 && usr.indexOf('5.000') >= 0 && usr.indexOf('SH-B') >= 0, '数与线索单号一字未丢');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K + (MUT ? '（反证）' : ''));
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
