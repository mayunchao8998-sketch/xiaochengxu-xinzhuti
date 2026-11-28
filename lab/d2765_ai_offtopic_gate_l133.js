// d2765 问088 L133：首道意图分类拦偏题——闲聊（电影、笑话、天气…）且没有业务词，调模型之前一句话挡回
//  反证：D2765_MUT=no_gate 去掉 index.js 里的首道 → 模型被调用、断言变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2765_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ST = require(path.join(AI, 'style.js'));
ok(ST.offTopic('推荐个好看的电影') && ST.offTopic('讲个笑话') && ST.offTopic('今天天气怎么样'), '1 闲聊判中');
ok(!ST.offTopic('螺纹钢今天价格') && !ST.offTopic('明天下雨出库车能走吗') && !ST.offTopic('库存还有多少'), '1 带业务词的不判（出库、价、库存）');
ok(!ST.offTopic('') && !ST.offTopic(undefined), '1 空问题不判');
ok(ST.lexFix('电影推荐如下', { role: 'sales' }, '推荐个电影') === ST.OFFTOPIC_REFUSAL, '1 事后兜底与首道同一句话');
const ai = load('cloudfunctions/ai/index.js', { replace: MUT === 'no_gate' ? [{ from: 'if (STYLE.offTopic(q0))', to: 'if (false && STYLE.offTopic(q0))' }] : [] });
const llm = require(path.join(AI, 'llm.js'));
let calls = 0;
llm._setModel(async p => { calls++; return { text: '好的。', messages: (p.messages || []).concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 10 } }; });
const ask = async (who, q) => { as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  seed(S); S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  for (const [who, q] of [['o-sA', '推荐个好看的电影'], ['o-g', '讲个笑话'], ['o-bT', '今天天气怎么样']]) {
    calls = 0; const d = await ask(who, q);
    ok(d.refused === true && d.text === ST.OFFTOPIC_REFUSAL && calls === 0, '2 ' + who + '「' + q + '」首道挡回，模型调用 ' + calls + ' 次');
  }
  calls = 0; const d = await ask('o-sA', '螺纹钢今天价格');
  ok(d.refused !== true && calls >= 1, '2 对照：业务问题照常进模型');
  const used = (S.ailogs || []).filter(l => l.openid === 'o-sA' && l.pending !== true && l.refunded !== true && l.ok !== false).length;
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
