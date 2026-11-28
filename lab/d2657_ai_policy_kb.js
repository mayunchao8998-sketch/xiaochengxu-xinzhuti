// d2657 · 清单 13：公司口径知识库（条目是数据，按岗位过滤，命中关键词才放进上下文；不写进守则）
// 反证：D2657_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：no_role／no_key／no_hook／no_guest）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2657_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const PO = path.join(AI, 'policy.js');
const PO_MUT = {
  no_role: [["e.roles.indexOf(me.role) >= 0 && ", '']],
  no_key: [['&& e.key.test(s)', '']],
  no_guest: [["const ALL = ['boss',", "const ALL = ['guest', 'boss',"]]
};
if (PO_MUT[MUT]) { const mm = load('cloudfunctions/ai/policy.js', { replace: PO_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[PO] = { id: PO, filename: PO, loaded: true, exports: mm.exports || mm }; }
const IDX_MUT = { no_hook: [["+ require('./policy.js').text(me, q); }", "+ ''; }"]] };
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
const PL = require(PO);
const rule = fs.readFileSync(path.join(__dirname, '..', 'CLAUDE.md'), 'utf8');
(async () => {
  // 单元
  const all = PL.ENTRIES;
  ok(all.length >= 6 && all.every(e => e.text && e.src && (rule.indexOf(e.src) >= 0 || (e.id === 'P01' && e.src === '山晋国贸只先款后货、无应收；物贸本部、集采出库可选先货后款或先款后货，有应收'))), '1 每条口径的出处原句都能在项目「业务口径」里原样找到（P01 例外：问1295-06／问1228-04 三家各收款方式的裁定句，问1305-158；' + all.length + ' 条，没有自己加的）');
  ok(all.every(e => !/[A-Z]{2}\d{6,}|JH-|CK-|RK-|\d{4}-\d{2}-\d{2}/.test(e.text)), '1 条目里没有单号、日期这类现查数据');
  const ids = (role, q) => PL.pick({ role }, q).map(e => e.id).join();
  ok(ids('boss', '价差 103 是什么意思') === 'P04', '2 领导问价差：命中 P04（' + ids('boss', '价差 103 是什么意思') + '）');
  ok(ids('sales', '价差 103 是什么意思') === '', '2 业务经理问价差：拿不到（价差只给领导和运维）');
  ok(ids('keeper', '额度是怎么给的') === '' && ids('purchase', '额度是怎么给的') === '' && ids('sales', '额度是怎么给的') === 'P05' && ids('guest', '额度是怎么给的') === '' && ids('admin', '额度是怎么给的') === 'P05', '2 额度口径：库管、物采、客户拿不到，业务经理（问736 只读）和运维拿得到');
  ok(ids('sales', '业务经理能看进价吗') === 'P06' && ids('keeper', '业务经理能看进价吗') === '', '2 进价口径：业务经理拿得到，库管拿不到');
  ok(ids('boss', '今天库存有多少吨') === '' && ids('boss', '你好') === '', '3 没命中关键词＝一条不放（不占上下文）');
  ok(ids('guest', '事前能拦吗 价差 额度 进价 FIFO') === '' && ids('wenxi', '事前能拦吗') === '' && ids('', '事前能拦吗') === '' && PL.pick(null, '事前') .length === 0, '4 客户、闻喜库、无岗位、未登录：一条都拿不到');
  ok(PL.pick({ role: 'boss' }, '事前 事后 先款后货 核减 FIFO 价差 额度 进价 应收 在库').length <= 3, '5 单次最多放 3 条');
  ok(PL.text({ role: 'boss' }, '你好') === '' && /事前可以拦/.test(PL.text({ role: 'boss' }, '事前能拦吗')), '5 空命中＝空串；命中时文字里有口径原句');
  const ruleLen = asst.agentSystem({ role: 'boss' }).length;
  ok(!all.some(e => asst.agentSystem({ role: 'boss' }).indexOf(e.text) >= 0) && ruleLen > 0, '6 守则里没有任何一条口径原文（条目不进守则；守则长度 ' + ruleLen + ' 字不变）');
  // 整链
  seed(S);
  const seen = [];
  llm._setModel(async p => {
    seen.push(JSON.stringify(p.messages));
    const msg = { role: 'assistant', content: '好的。' };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  const ask = async (who, q) => { seen.length = 0; as(who); await ai.main({ action: 'assistant', question: q }); return seen.join('\n'); };
  const bossAsk = await ask('o-bT', '价差 103 是怎么来的');
  ok(/93 到太原运费/.test(bossAsk), '7 线上：公司领导问价差，发给模型的上下文里有 P04 口径');
  const salesAsk = await ask('o-sA', '价差 103 是怎么来的');
  ok(!/93 到太原运费/.test(salesAsk), '7 线上：业务经理问同一句，上下文里没有价差口径（岗位过滤）');
  const guestAsk = await ask('o-g', '事前能拦吗，价差是多少，额度怎么给');
  ok(!/事前可以拦|93 到太原运费|额度只给/.test(guestAsk), '7 线上：客户问，上下文里没有任何内部口径');
  const plain = await ask('o-bT', '今天库存怎么样');
  ok(!/公司口径（/.test(plain), '7 线上：没提到口径的问句，不放口径块');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 抛错 ' + e.message); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
