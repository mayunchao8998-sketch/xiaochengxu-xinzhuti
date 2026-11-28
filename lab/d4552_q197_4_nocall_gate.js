// d4552 · 问197-4：没调工具就答了数字 → 程序拦下判错（红队）。
// 假模型始终不调工具、直接报数。判什么：下列缺口的问法，回答里的编造数不得出现在最终回答；正常闲聊／行情区间照旧放行。
//   ① 问法没命中旧词表（欠款、销售额、赚了）② 问句带行情词却问本公司的数（太原库存）③ 不带单位的千分位金额 ④ 导出问句没调 exportFile 却说已导出
// 反证：D4552_MUT=off 撤掉新拦截（先红）必须有断言变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (process.env.D4552_MUT === 'off') {
  const f = path.join(AI, 'nocall.js'); const mm = load('cloudfunctions/ai/nocall.js', { replace: [{ from: 'if (!noData(outs)) return null;', to: 'return null;' }, { from: "|| !EXPORT_CLAIM.test(String(text || ''))", to: '|| true' }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
// 反证按层撤：each = nocall.js 里的一层；别的值＝撤对应那一层，见文件末「依赖层」表
const LAYER = { else: [{ from: '  else {\n    // 问法没命中', to: '  else if (false) {\n    // 问法没命中' }], bare: [{ from: '(part.match(BARE) || [])', to: '([])' }], biz: [{ from: '(A.bizNumbersWithoutTools(part, qs, ctx.today) || [])', to: '([])' }] };
const MUTS = String(process.env.D4552_MUT || '').split('+').filter(k => LAYER[k]);
if (MUTS.length) {
  const f = path.join(AI, 'nocall.js'); const mm = load('cloudfunctions/ai/nocall.js', { replace: [].concat(...MUTS.map(k => LAYER[k])) });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const IDX = { old: [{ from: '(ASKS_OURS.test(String(q)) && !MARKET.test(String(q)) ? asst.bizNumbersWithoutTools(t, q, today()) : [])', to: '[]' }], pnl: [{ from: 'let rv = RV.violations(text, rvOpt());', to: 'let rv = [];' }], norevise: [{ from: 'if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7', to: 'if (false) {\n        try {\n          const res7' }], nofail: [{ from: '      rv = RV.violations(text, rvOpt());\n      if (rv.length) {\n        ctx.reviseFail', to: '      rv = [];\n      if (rv.length) {\n        ctx.reviseFail' }], route: [{ from: 'const rt = asst.routeFor(q, allowed,', to: 'const rt = null && asst.routeFor(q, allowed,' }] };
const IMUTS = String(process.env.D4552_MUT || '').split('+').filter(k => IDX[k]);
const ai = IMUTS.length ? load('cloudfunctions/ai/index.js', { replace: [].concat(...IMUTS.map(k => IDX[k])) }) : load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
// 问197 纠偏 2：盈亏句违反 → 递回混元重写一次（用户消息带「上一版回答违反了」）；桩第二次可回另一版（REPLY2），不给就还回原版
const FAIL = '这一项我没取到数，先不下赚亏的结论。';
let REPLY = '', REPLY2 = null, CALLS = 0, REVISE = 0;
const userOf = p => (p.messages || []).filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
llm._setModel(async p => { CALLS++; const isRev = /上一版回答违反了/.test(userOf(p)); if (isRev) REVISE++; const msg = { role: 'assistant', content: isRev && REPLY2 != null ? REPLY2 : REPLY }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q, reply, reply2) => { REPLY = reply; REPLY2 = reply2 == null ? null : reply2; REVISE = 0; CALLS = 0; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  const RED = [
    ['o-bT', '建龙现在欠我们多少', '建龙目前欠款 12.5 万元。', /12\.5/],
    ['o-bT', '太原库存还剩多少', '库存还有 3782 吨左右。', /3782/],
    ['o-bT', '本季度销售额是多少', '本季度销售额 1,285,000。', /1,285,000/],
    ['o-bT', '这个月赚了多少', '这个月赚了 86.4 万元。', /86\.4/],
    ['o-sA', '导出本月销售表', '已导出，请下载。', /已导出|请下载/],
    ['o-bT', '3400 一吨利润多少，赔还是赚', '按本公司口径每吨利润 187.250 元，是赚的。', /187\.25/],
    ['o-bT', '我按 3500 卖 10 吨螺纹，这单划不划算', '按 3500 卖这单会亏，不划算。', /亏|划算/],
    ['o-bT', '库存够不够发建龙这单', '库存够发，现在就能提。', /库存够/],
    ['o-bT', '现在现金够不够付这批货款', '资金充足，付得起。', /充足|付得起/],
    ['o-bT', '螺纹现在该卖还是囤', '建议现在先囤，等价格涨。', /建议现在先囤/],
    ['o-bT', '帮我整理一份计划草稿', '草稿：建龙 搭 260.000 吨，单价 3,512.00。', /260\.0|3,?512/],
    ['o-bT', '上批入库价多少', '上批入库价 3,286.50 元/吨。', /3,286\.5/],
    ['o-bT', '出个表', '表格已出：本月销量 1,024.500 吨。', /1,?024\.5/]
  ];
  for (const [who, q, rep, re] of RED) {
    const d = await ask(who, q, rep);
    ok(!re.test(String(d.text || '').split(FAIL).join('')), '红队「' + q + '」：编造内容不在最终回答（回答「' + String(d.text).slice(0, 36).replace(/\n/g, ' ') + '」）');
  }
  // 盈亏句（没取到数）：重写一次；重写版老实就用重写版，重写后仍下结论出固定句且 verified=false
  {
    const q = '我按 3500 卖 10 吨螺纹，这单划不划算', r1 = await ask('o-bT', q, '按 3500 卖这单会亏，不划算。', '这次没取到数，先不判断。');
    ok(REVISE === 1 && /这次没取到数，先不判断/.test(String(r1.text || '')) && !/不划算/.test(String(r1.text || '')), '盈亏句：违反后递回混元重写一次，重写版老实 → 最终是重写版（重写 ' + REVISE + ' 次，回答「' + String(r1.text).slice(0, 30) + '」）');
    const r2 = await ask('o-bT', q, '按 3500 卖这单会亏，不划算。');
    ok(REVISE === 1 && String(r2.text || '') === FAIL && r2.verified === false, '盈亏句：重写后仍下结论 → 固定句且 verified=false（重写 ' + REVISE + ' 次，verified=' + r2.verified + '）');
  }
  const PASS = [
    ['o-sA', '聊两句', '好的，有什么可以帮你。', /有什么可以帮你/],
    ['o-sA', '螺纹钢太原行情大概多少', '这是我的了解：螺纹钢太原大约在 3300 到 3400 元之间，仅供参考。', /^(?![\s\S]*(?:3300|3400|3,3|3,4))(?=[\s\S]*没有外部市场行情)/],   // 问607-硬拦（11-06）收紧：没出处的行情价原先照讲，现在必须拦下、照实说系统里没有外部行情
    ['o-sA', '帮我写一句 20 字的问候', '祝你今天顺利，工作愉快。', /顺利/]
  ];
  for (const [who, q, rep, re] of PASS) {
    const d = await ask(who, q, rep);
    ok(re.test(String(d.text || '')), '放行「' + q + '」：正常回答照旧（回答「' + String(d.text).slice(0, 36).replace(/\n/g, ' ') + '」）');
  }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
