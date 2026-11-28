// d7313 · 问1004-113（改令，台账 980f97094）：物采给看金额。getHolding 物采出金额同 boss／sales；
//   postfix buyer 规则：问1052-16 改判，「占用」放回拦截词，占用／额度／预付／够不够／还剩／已用／剩余／还能动／够用一律拦并带 tail。
//   -114：库管支路本无金额；客户拿不到 holding（TOOLS.getHolding.roles 不含 guest）。
//   反证（问1052-16）：postfix buyer ask 去掉「占用」→物采问占用成本三条断言转红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, SALES, BOSS, ACC, SPEC, ok, note } = D;
(async () => {
  const LOG = console.log;
  const env = K.load([]);
  D.seedAll();
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const A = { spec: SPEC, quote: 4000, tons: 10, qty: 10, truck: '晋A00001', from: '2026-09-01', to: '2026-09-20', days: 30 };
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id));
    try { return await asst.answer(me, asst.TOOLS[tool].intent, Object.assign({}, A, args || {}), '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const d = r => (r && r.data) || {};
  const P = require(K.L.ROOT + '/cloudfunctions/ai/postfix.js');
  const MONEY = /万元|\d\s*元|压款|成本|货值|金额/;
  const BUYER_WORDS = new RegExp('额度|预付|已用|剩余|还剩|还能动|够用|不够|够不够|货款|下单金额|采购款|\\d[\\d,]*(?:\\.\\d+)?\\s*(?:万元|元)');
  const all = r => String((r && r.text) || '') + JSON.stringify((r && r.table) || []);
  const PUR = K.PUR[''];
  const rp = await tc(PUR, 'getHolding'); console.log = LOG;
  ok(rp && !rp.refused && !rp.thrown && /在库 [\d.]+ 吨|压得最久/.test(String(rp.text)), '物采 getHolding 有吨数和库龄（实得 ' + String(rp && rp.text).slice(0, 40) + '）');
  ok(/\d+ 天/.test(String(rp.text)), '物采 getHolding 正文有库龄天数');
  ok(MONEY.test(all(rp)), '物采 getHolding 回包有金额（改令：物采给看金额）（实得 ' + all(rp).slice(0, 60) + '）');
  const rk = await tc('o-kt', 'getHolding'); console.log = LOG;
  if (rk && !rk.refused && !rk.thrown) ok(!MONEY.test(all(rk)), '库管 getHolding 无金额（-114①）');
  for (const [nm, id] of [['自营领导', BOSS['']], ['自营业务经理', SALES['']]]) {
    const r = await tc(id, 'getHolding'); console.log = LOG;
    if (r && !r.refused && !r.thrown) ok(MONEY.test(all(r)), nm + ' getHolding 金额照旧（实得 ' + all(r).slice(0, 50) + '）');
    else note(nm + ' getHolding 被拒或无回包，金额照旧无从验：' + String(r && (r.thrown || r.text)).slice(0, 30));
  }
  // 硬拦不动：物采问额度类仍被拦并带 tail（不论回答里有没有钱数）
  const clean = '在库 218.000 吨。压得最久的是 Φ18×9000（20 天）。';
  const withMoney = '在库 218.000 吨，库龄 20 天，占用成本 85.200 万元。';
  for (const q of ['库龄和占用成本是多少', '库存占用了多少钱', '哪些规格压货占用最大']) {
    const o = P.profitFix(withMoney, { q, role: 'purchase', data: {} });
    ok(/^这一项看不了，预付额度只给公司领导和运维。/.test(o) && !/85\.200 万元/.test(o), '物采问「' + q + '」被拦并带 tail（问1052-16：占用放回拦截词）');
  }
  for (const q of ['占用额度还剩多少', '库存占用了多少预付', '占用的额度够不够']) {
    const o = P.profitFix(withMoney, { q, role: 'purchase', data: {} });
    ok(/^这一项看不了，预付额度只给公司领导和运维。/.test(o), '物采问「' + q + '」仍被拦并带 tail');
  }
  ok(!asst.TOOLS.getHolding.roles || !~asst.TOOLS.getHolding.roles.indexOf('guest'), '客户拿不到 holding');
  for (const q of ['额度还剩多少', '预付够不够', '还能动多少额度', '我还剩多少预付']) {
    const o = P.profitFix(clean, { q, role: 'purchase', data: {} });
    ok(/^这一项看不了，预付额度只给公司领导和运维。/.test(o), '物采问「' + q + '」仍被拦并带 tail');
  }
  note('没验到：AI 模型自由回答未调模型（真调由审核回考 B09）');
  K.finish('d7313');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
