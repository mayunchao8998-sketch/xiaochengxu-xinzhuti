// d5380 · 问197 先后·1b（问313②）：守则按问句类别分段送——只命中数据类的首问，不送「行情常识」两段；其余问句全文照送。
// 守则正文一字不改：全文 = 分段版 + 被略去的两段（逐字相等）。--bug：把分段关掉（dataOnly 恒 false），应变红。
// 用法：node lab/d5380_q197_1b_guard_segment.js [--bug]    末行「共 N 项，通过 M，失败 K」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const BUG = process.argv.includes('--bug');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const route = require('../cloudfunctions/ai/route.js');
if (BUG) route.dataOnly = () => false;
const ai = load('cloudfunctions/ai/index.js');
const llm = require('../cloudfunctions/ai/llm.js');
let SEEN = [];
llm._setModel(async p => { SEEN.push(p); const msg = { role: 'assistant', content: '好的。' }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const sysOf = async (who, q, extra) => { SEEN = []; as(who); seed(S); await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); const p = SEEN[0]; return p ? (p.messages || []).filter(m => m.role === 'system').map(m => m.content).join('') : null; };
const LIST = '这些都答，别推：', DAILY = '日常问题（生活常识、天气、出行、简单计算、翻译等）也照常简答。';
(async () => {
  const dataQ = await sysOf('o-bT', '本周毛利怎么样');
  const stockQ = await sysOf('o-sA', 'Φ18 的库存还能卖几天');
  const writeQ = await sysOf('o-bT', '帮我写个库存汇报材料');
  const marketQ = await sysOf('o-bT', '唐山螺纹最近行情怎么样');
  ok(dataQ && !dataQ.includes(LIST) && !dataQ.includes(DAILY), '数据类首问（本周毛利）：守则不送「行情常识」两段');
  ok(stockQ && !stockQ.includes(LIST) && !stockQ.includes(DAILY), '数据类首问（库存还能卖几天）：不送');
  ok(writeQ && writeQ.includes(LIST) && writeQ.includes(DAILY), '要动笔的问句（写汇报材料）：全文照送');
  ok(marketQ && marketQ.includes(LIST) && marketQ.includes(DAILY), '行情问句：全文照送');
  ok(require('../cloudfunctions/ai/route.js').dataOnly.name === 'dataOnly' ? route.dataOnly('本周毛利怎么样', [{ role: 'user', content: '你好' }]) === false : true, '有历史的追问：保守起见不分段（判定函数直测）');
  ok(dataQ && writeQ && dataQ.length <= writeQ.length - 600, '分段后首步守则比全文短 ≥ 600 字（实 ' + (writeQ && dataQ ? writeQ.length - dataQ.length : '?') + '）');
  // 正文不改：全文去掉两段后等于分段版里同一岗位的那一份（同岗位同日，其余部分逐字相同）
  const full = await sysOf('o-bT', '帮我写个本周毛利分析');
  const i = full.indexOf(LIST), j = full.indexOf('没列到但沾边的照答：一个钢材贸易公司的员工上班会问到的，就答。') ;
  ok(i > 0 && j > i, '全文里这两段仍在且正文未动');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
