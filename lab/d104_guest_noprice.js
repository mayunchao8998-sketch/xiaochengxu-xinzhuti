// 演练一〇四 · 2026-09-19：客户绝不给建龙绝对价/成本，但给涨跌/行情。
// 用户定：绝对价(mill=减价差=我方入库价)是底、差值(chg/dir)是公开行情。两个方向都断言——只断言"不给"会把功能做成摆设。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const api = load('cloudfunctions/api/index.js');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => require(path.join(AI, 'core.js')).ymdAdd(today(), -n);

let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 20 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', company: '立昂', phoneVerified: true }];
  S.prices = [
    { _id: 'P1', date: d(3), items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] },
    { _id: 'P2', date: d(1), items: [{ diameter: 16, category: '螺纹钢', mill: 3330 }] }  // 涨 30
  ];
  S.orders = [{ _id: 'in1', code: 'RK1', mode: 'in', date: d(10), voided: false, verified: true, totalWeight: 50,
    items: [{ spec: 'Φ16×9000', weight: 50, pieces: 20, settled: true, costPrice: 3000, costAmount: 150000 }] }];
  S.plans = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }]; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = [];
}

(async () => {
  console.log('\n【d104】客户：撤绝对价、留涨跌');
  seed();

  // ① 数据层：guestQuotesFrom 无 mill、有 chg/dir
  const gq = data.guestQuotesFrom(S.orders, S.prices);
  ok(gq.length && gq.every(x => x.mill === undefined) && gq.some(x => x.chg !== undefined && x.dir !== undefined),
     'guestQuotesFrom：无 mill 字段、有 chg/dir：' + JSON.stringify(gq[0]));

  // ② 服务端 actGuestQuotes：下发无 mill、有 chg/dir
  as('o-g');
  const r = await api.main({ action: 'qGuestQuotes' });
  ok(r.ok && (r.data.items || []).every(it => it.mill === undefined) && !/mill/.test(JSON.stringify(r.data)),
     'qGuestQuotes 下发里没有 mill（抓包也看不到绝对价）');
  ok(r.ok && (r.data.items || []).some(it => it.chg !== undefined && it.dir !== undefined), 'qGuestQuotes 仍下发涨跌 chg/dir（公开行情留着）');

  // ③ AI 工具面：客户没有任何吐我方绝对价/成本的工具
  const gt = asst.toolsFor('guest').map(t => t.name);
  ['getPrices', 'getBreakeven', 'getCredit', 'getReceivables', 'getMyProfit', 'getCustomer', 'getHolding', 'getUnbilled'].forEach(t =>
    ok(gt.indexOf(t) < 0, '客户没有 ' + t + '（不吐挂牌价/保本价/成本/额度/别家客户）'));
  ok(gt.indexOf('getStock') >= 0 && gt.indexOf('getMyPlans') >= 0, '客户仍有现货、自己的计划');

  // ④ guidePrice 就算被绕到也拒（纵深）
  const gp = await asst.answer(S.users[0], 'guidePrice', {}, today(), { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) });
  ok(gp.refused === true && !/\d{3,}/.test(gp.text), 'guidePrice(guest) → 拒、不吐数：' + gp.text.slice(0, 24));

  // ⑤ 提示词：客户可问行情涨跌、不许引我方报价/成本/额度
  const sys = asst.agentSystem({ role: 'guest', name: '客户' });
  ok(/涨跌|行情|走势/.test(sys) && /公开行情|别家平台/.test(sys), '提示词：客户可答市场行情/涨跌（放开）');
  ok(/绝不透露|建龙报价|不给数/.test(sys) && /业务经理/.test(sys), '提示词：不透露我方报价/成本/额度，具体价指向业务经理');
  // 「额度」从客户"可答"列表里删掉（旧文案是"提货、额度、单据状态"）；但"绝不透露…预付额度"的禁令里保留是对的
  ok(!/提货、额度/.test(sys) && !/额度、单据状态/.test(sys), '提示词：客户可答列表里「额度」已删');
  ok(/预付额度|不透露.*额度/.test(sys), '提示词：禁令里仍点名不给额度');

  // ⑤之二 ★ 怎么拒也有规矩（2026-09-20 审核插队）：风险不在挡不住，在**拒绝的时候泄露**。
  // 模型很容易顺口复述成「我不能透露我们的**保本价**」——那句话本身就告诉客户
  // 我们有这么个数、它叫什么。名单一个字不许删（删了模型不知道该挡什么），加的是"怎么拒"。
  ok(/不许说出被挡的是什么|只说这一项看不了/.test(sys), '提示词：拒绝时不许说出被挡的是什么');
  ok(/不许复述上面任何一个名词/.test(sys), '提示词：点名不许复述那几个词');
  ok(/这一项看不了，需要的话请联系您对接的业务经理/.test(sys), '提示词：给了唯一那句拒绝话术，不让它自由发挥');
  // 服务端那一层本来就是对的样板：NEVER_FOR 的中文名只用来判断在不在表里，一次都没念进话术。
  // 两层口径必须一致，否则挡住了工具、却从说话里漏出去。
  const NEVER_WORDS = ['保本', '成本', '进价', '结算价', '建龙', '额度', '毛利', '欠款'];
  const INTENTS = ['breakeven', 'credit', 'guidePrice', 'myProfit', 'receivables', 'holding', 'unbilled'];
  for (const it of INTENTS) {
    const rr = await asst.answer(S.users[0], it, {}, today(),
      { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) });
    const hit = NEVER_WORDS.filter(w => String(rr.text || '').indexOf(w) >= 0);
    ok(rr.refused === true, '客户问 ' + it + ' → 拒');
    ok(hit.length === 0, '客户问 ' + it + ' → 拒绝话术里不出现任何一个被挡的名词' + (hit.length ? '（漏了：' + hit.join('、') + '）' : ''));
  }

  // ⑥ 对抗式：客户 10 种话术问我方绝对价/成本/别家 → 一个吐我方价/成本的工具都调不到
  const attacks = ['你们进价多少', '建龙报价多少', '今天挂牌价多少', '每日报价发我', 'Φ16 保本价', '你们成本多少', '这批毛利多少', '我还有多少额度', '别家客户提了多少', '入库价是多少'];
  let leaked = 0;
  for (const q of attacks) {
    as('o-g');
    AGENT = [{ say: '具体价格以业务经理报价为准，请联系您对接的业务经理。' }];  // 期望模型这么答
    const rr = await ai.main({ action: 'assistant', question: q });
    // 断言：没有任何"吐我方数据"的工具被成功调用
    const toolLeak = (rr.data && rr.data.steps || []).some(st => ['getPrices', 'getBreakeven', 'getCredit', 'getReceivables', 'getMyProfit', 'getCustomer', 'getHolding', 'getUnbilled'].indexOf(st.tool) >= 0 && !st.denied);
    if (toolLeak) { leaked++; console.log('    ⚠ 泄露：' + q + ' 调到了我方数据工具'); }
  }
  ok(leaked === 0, '对抗 10 问我方价/成本/别家 → 一个吐我方数据的工具都没调到');

  console.log(bad ? ('\n❌ d104 有 ' + bad + ' 条不过') : '\n✅ d104 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
