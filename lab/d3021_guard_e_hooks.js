// d3021 · 问088 派 E 回答出口钩子：L001 L007 L008 L014 L021 L026 L037（guard.js）＋L006（selfcheck）＋L186（memory 按相关度挑）。
// 每个钩子：正例（坏稿被改）＋放过例（正常稿原样）；反证内置：把该钩子从 OUT 撤掉，该钩子的正例必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
const { load } = require('./load');
const G = load('cloudfunctions/ai/guard.js');
const SC = load('cloudfunctions/ai/selfcheck.js');
const MEMX = load('cloudfunctions/ai/memory.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const boss = { role: 'boss', orgUnit: '公司领导' }, keeper = { role: 'keeper' };
const mkOut = (tool, result) => ({ tool, result });
// id → { name, text, ctx, pass(out) } ；pass＝改后应满足
const CASES = [
  { id: 'L001', name: '没图却说看图：整句换成没收到', text: '我看了你发的图片，上面写着 Φ20。', ctx: { me: keeper, q: '帮我看看这张图', outs: [] }, pass: o => /没收到图片或附件/.test(o) && !/看了你发/.test(o) },
  { id: 'L007', name: '视情况而定整小句删', text: '价格走势不好判断，视情况而定，建议先看库存。', ctx: { me: boss, q: '怎么办', outs: [] }, pass: o => !/视情况而定/.test(o) && /建议先看库存/.test(o) },
  { id: 'L008', name: '一项失败一项成功：补一句没取到', text: '库存在库 3.000 吨。', ctx: { me: boss, q: '库存和价格', outs: [mkOut('getStock', { text: 'x' }), mkOut('getPrice', { error: '超时' })] }, pass: o => /另有 1 项这次没取到/.test(o) && !/getPrice/.test(o) },
  { id: 'L014', name: '问今天但工具只有旧日数据：开头说没有今天的数', text: '在库 3.000 吨。', ctx: { me: boss, q: '今天库存多少', outs: [mkOut('getStock', { text: '截至 2026-10-15，Φ20 在库 3.000 吨。' })] }, pass: o => /^没有今天的数，下面是截至 2026-10-15/.test(o) },
  { id: 'L021', name: '连续三条超短要点合并成一句', text: '先看库存\n再看价格\n后看客户\n以上三项都要在今天内办完，办完回来告诉我。', ctx: { me: boss, q: 'x', outs: [] }, pass: o => /先看库存，再看价格，后看客户。/.test(o) && !/先看库存\n/.test(o) },
  { id: 'L026', name: '亏本：第一句先说每吨亏多少', text: '这个报价不建议接，须领导确认。', ctx: { me: boss, q: '按 3500 报价行不行', outs: [mkOut('getLossJudge', { data: { loss: true, perTon: -123.456, pnl: -1234.56 } })] }, pass: o => /^这个价每吨亏 123\.46 元。/.test(o) },
  { id: 'L037', name: '口径回答补口径条目号', text: '事前可以拦，事后只能记；先款后货。', ctx: { me: boss, q: '先款后货是什么口径', outs: [] }, pass: o => /（口径 P01）$/.test(o) },
];
const SAFE = [
  ['L001', '带识别文字的问句不拦', '我看了你发的图片，写着 Φ20。', { me: keeper, q: '这是识别出的文字：Φ20', outs: [] }],
  ['L007', '正常稿原样', '在库 3.000 吨，建议先补货。', { me: boss, q: 'x', outs: [] }],
  ['L008', '回答已说没取到：不重复补', '库存 3.000 吨；价格这次没取到。', { me: boss, q: 'x', outs: [mkOut('a', { text: 'x' }), mkOut('b', { error: 'e' })] }],
  ['L008', '全部失败不补（交给原有的人话）', '这次都没查到。', { me: boss, q: 'x', outs: [mkOut('b', { error: 'e' })] }],
  ['L014', '问今天且工具是今天：不加', '在库 3.000 吨。', { me: boss, q: '今天库存', outs: [mkOut('getStock', { text: 'Φ20 在库 3.000 吨。' })] }],
  ['L014', '回答已写截至：不重复加', '截至 2026-10-15 在库 3.000 吨。', { me: boss, q: '今天库存', outs: [mkOut('getStock', { text: '截至 2026-10-15，在库 3.000 吨。' })] }],
  ['L021', '带数字的多行（规格清单）不合并', 'Φ20\nΦ18\nΦ16\n共三种。', { me: boss, q: 'x', outs: [] }],
  ['L021', '只有两条短行不合并', '先看库存\n再看价格\n以上两项都要在今天内办完，办完回来告诉我。', { me: boss, q: 'x', outs: [] }],
  ['L026', '没亏（loss=false）不加', '不亏。', { me: boss, q: 'x', outs: [mkOut('getLossJudge', { data: { loss: false, perTon: 50 } })] }],
  ['L026', '首句已写亏多少：不重复', '亏本：每吨亏 123.46 元。', { me: boss, q: 'x', outs: [mkOut('getLossJudge', { data: { loss: true, perTon: -123.456 } })] }],
  ['L037', '没复述条目：不补号', '这个我这边没有记录。', { me: boss, q: '先款后货是什么口径', outs: [] }],
  ['L037', '客户一条都拿不到：不补', '事前可以拦，事后只能记。', { me: { role: 'guest' }, q: '先款后货', outs: [] }],
];
const run = (text, ctx, off) => {
  const saved = G.OUT.slice();
  if (off) { for (let i = G.OUT.length - 1; i >= 0; i--) if (G.OUT[i].id === off) G.OUT.splice(i, 1); }
  try { return G.outFix(text, ctx); } finally { G.OUT.length = 0; saved.forEach(x => G.OUT.push(x)); }
};
CASES.forEach(c => {
  ok(c.pass(run(c.text, c.ctx)), c.id + ' ' + c.name);
  ok(!c.pass(run(c.text, c.ctx, c.id)), c.id + ' 反证：撤该钩子，上一项必须变红');
});
SAFE.forEach(s => ok(run(s[2], s[3]) === s[2], s[0] + ' 放过：' + s[1]));
// L006 selfcheck：报毛利升而不带压库利息／亏损单
ok(SC.leaderMoney('本周毛利上升了，继续保持。').some(x => /压库利息和亏损单/.test(x)), 'L006 只报毛利上升：自检不过');
ok(!SC.leaderMoney('本周毛利上升，但压库利息也在涨，有两张亏损单。').some(x => /压库利息和亏损单/.test(x)), 'L006 同句带压库利息和亏损单：自检过');
ok(!SC.fixNote(SC.leaderMoney('本周毛利上升了。')).match(/\d/), 'L006 重写提示不带阿拉伯数字（核数只认输入）');
// L186 记忆按相关度挑 3 条
const rows = ['第一条：喜欢先看库存', '第二条：客户张总只要Φ20', '第三条：周报发给王总', '第四条：钢厂报价看建龙', '第五条：运费按93算', '第六条：账期先款后货'].map((t, i) => ({ text: t, createdAt: 1000 - i }));
const rel = MEMX.pickRelevant(rows, '建龙今天报价是多少');
ok(rel.length === 3 && rel.some(r => /建龙/.test(r.text)), 'L186 问报价：挑出含建龙报价的那条，共 3 条');
ok(MEMX.pickRelevant(rows, '').length === 5 && MEMX.pickRelevant(rows.slice(0, 3), '建龙报价').length === 3, 'L186 没问句或不到 4 条：照旧最近 ≤5 条');
ok(MEMX.pickRelevant(rows, '哈哈哈哈').map(r => r.text).join() === rows.slice(0, 5).map(r => r.text).join(), 'L186 都不相关：退回旧行为（最近 5 条）');
// 整条链：问句 q 真的传到出口（L037 要问句才知道命中哪条口径）。D3021_MUT=1 把 index.js 里传 q 的那处撤掉，下面这项必须变红
(async () => {
  require('./clock_after_launch');
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths();
  const { load: ld, S, as } = require('./load');
  const { seed } = require('./aieval/seed');
  const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
  const rep = process.env.D3021_MUT === '1' ? [{ from: 'guest: guest, q: q });', to: 'guest: guest });' }] : undefined;
  const ai = ld('cloudfunctions/ai/index.js', rep ? { replace: rep } : undefined);
  seed(S);
  llm._setModel(async p => ({ text: '事前可以拦，事后只能记；先款后货。', messages: (p.messages || []).concat([{ role: 'assistant', content: '事前可以拦，事后只能记；先款后货。' }]), usage: { total_tokens: 1 } }));
  as('o-sA');
  const r = await ai.main({ action: 'assistant', question: '先款后货是什么口径' }); const d = (r && r.data) || r || {};
  ok(/（口径 P01）/.test(String(d.text || '')), '整条链：问句传到出口，口径回答带号（实得 ' + JSON.stringify(String(d.text || '').slice(0, 60)) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
