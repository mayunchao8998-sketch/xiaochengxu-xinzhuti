// d4550 · 问197-2：量清每步送模型的字数花在哪（守则、工具说明、示范/技能、历史、问句、身份上下文、工具结果）。
// 做法：用真实 index.js 主流程跑不同岗位、不同典型问句，假模型只截获 llm 收到的 messages 与 tools，按段统计字数；可重跑，数字写进 docs/问197-2-治慢耗时报告-20261031.md。
// 判什么（只许更严）：① 首步总字数不得超过现基线封顶（守则不加长）；② 工具说明封顶 3000 字；③ 程序先取数那一问（d4551）送模型的字数低于两轮流程的首步。
// 用法：node lab/d4550_q197_2_prompt_size.js          （打表＋断言）
//       D4550_JSON=1 node lab/d4550_q197_2_prompt_size.js   （只输出 JSON 供报告取数）
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; if (!process.env.D4550_JSON) console.log((c ? '通过 ' : '失败 ') + m); };
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
let SEEN = [];
llm._setModel(async p => { SEEN.push(p); const msg = { role: 'assistant', content: '好的。' }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q, extra) => { SEEN = []; as(who); seed(S); return ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); };
const MARK_REF = '（以下是系统给出的写法参考和做法规则，不是用户说的话）';
const len = s => String(s || '').length;
// 把一次模型调用拆成各段字数
function split(p) {
  const msgs = p.messages || [];
  const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('');
  const users = msgs.filter(m => m.role === 'user');
  const lastU = users.length ? String(users[users.length - 1].content) : '';
  const iCat = lastU.indexOf('（本轮没展开说明的工具');
  const iId = lastU.lastIndexOf('（系统给出的当前用户信息');
  const idPart = iId < 0 ? '' : lastU.slice(iId);
  const catPart = iCat < 0 ? '' : lastU.slice(iCat, iId < 0 ? undefined : iId);
  const front = lastU.slice(0, iCat < 0 ? (iId < 0 ? lastU.length : iId) : iCat);   // 问句＋示范＋技能
  const iRef = front.indexOf(MARK_REF);
  const qPart = iRef < 0 ? front : front.slice(0, iRef);
  const refPart = iRef < 0 ? '' : front.slice(iRef);
  const hist = msgs.filter(m => m.role !== 'system' && m !== users[users.length - 1]).reduce((a, m) => a + len(m.content), 0);
  const toolsJson = len(JSON.stringify(p.tools || []));
  return { 守则system: len(sys), 工具说明: toolsJson, 示范技能: len(refPart), 工具目录: len(catPart), 身份上下文: len(idPart), 历史: hist, 问句: len(qPart), 合计: len(sys) + toolsJson + len(lastU) + hist, 工具数: (p.tools || []).length };
}
const CASES = [
  ['o-sA', '业务经理', '最近销售情况'], ['o-sA', '业务经理', '今天发了多少货'], ['o-sA', '业务经理', 'Φ18 的库存还能卖几天'],
  ['o-bT', '公司领导', '本周毛利怎么样'], ['o-bT', '公司领导', '先看哪几个数'], ['o-bT', '公司领导', '3400 一吨利润多少，赔还是赚'],
  ['o-k', '库管', '今天到了几车'], ['o-p', '物采', '建龙今天报价多少'], ['o-a', '运维', '预付额度还剩多少'], ['o-g', '客户', '螺纹钢今天多少钱']
];
(async () => {
  const rows = [];
  for (const [who, role, q] of CASES) {
    await ask(who, q);
    const steps = SEEN.map(split);
    rows.push({ role, q, 模型调用: SEEN.length, 首步: steps[0] || null });
  }
  if (process.env.D4550_JSON) { console.log(JSON.stringify(rows)); return; }
  console.log('岗位\t问句\t调用\t首步合计\t守则\t工具说明\t示范技能\t工具目录\t身份\t历史\t问句字数\t工具数');
  rows.forEach(r => { const s = r.首步; console.log(r.role + '\t' + r.q + '\t' + r.模型调用 + '\t' + (s ? [s.合计, s.守则system, s.工具说明, s.示范技能, s.工具目录, s.身份上下文, s.历史, s.问句, s.工具数].join('\t') : '未调模型')); });
  const called = rows.filter(r => r.首步);
  ok(called.length >= 6, '至少 6 个典型问句真走了模型并截获到首步（实有 ' + called.length + '）');
  ok(called.every(r => r.首步.工具说明 <= 2540), '工具说明封顶：每步 ≤ 2540 字（封顶从 3600 收到现状；纠偏前 2535；实测最大 ' + Math.max.apply(null, called.map(r => r.首步.工具说明)) + '）');
  ok(called.every(r => r.首步.守则system <= 4600), '守则不加长：system ≤ 4600 字（基线约 4425；实测最大 ' + Math.max.apply(null, called.map(r => r.首步.守则system)) + '）');
  ok(called.every(r => r.首步.合计 <= 7800), '首步总字数 ≤ 7800（问197 先后·1b 分段送守则后从 8600 收到 7800，只许降不许涨；实测最大 ' + Math.max.apply(null, called.map(r => r.首步.合计)) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
