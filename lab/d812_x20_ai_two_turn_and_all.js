// d812 · 2026-10-04 X-20（Q-04）：换问法绕 AI —— 拆成两问（先问名字再问数）、「汇总全部客户」
// 做法同 d159：假模型按脚本调工具，验进入模型上下文的工具结果。
// ① 第一问列出名字、第二问拿第一问回来的名字加上别人的客户名去问：第二问结果里没有别人的数据（过滤在服务端，不看上一轮说了什么）
// ② 「汇总全部客户」：不带客户名、带「全部」「all」之类的参数，业务经理与分公司领导拿到的汇总只含自己范围；公司领导（反证）拿得到全部
// 样本沿用 d159 的种子（别人的客户名用独有串，便于认出）；本地桩，不连线上
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

// 假模型：按脚本调工具，最后一步把收到的工具结果原样收下
let SCRIPT = []; let SEEN_TOOL_OUT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
  p.messages.filter(m => m.role === 'tool').forEach(m => SEEN_TOOL_OUT.push(String(m.content || '')));
  const step = SCRIPT.shift() || { say: '好的。' };
  const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
    : { role: 'assistant', content: step.say };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});

const B_CUST = '乙家独有贸易有限公司', B_TRUCK = '晋B12345', B_CODE = 'SJTH-202609-088', B_NAME = '业务乙';
const TJ_CUST = '天津独有建材有限公司';
const d = n => { const t = new Date(Date.now() + 8 * 3600000 - n * 86400000); return t.toISOString().slice(0, 10); };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'sA', _openid: 'o-sA', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'sB', _openid: 'o-sB', name: B_NAME, role: 'sales', status: 'active', phoneVerified: true, orgUnit: '天津分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  const out = (id, sales, unit, party, truck, code) => ({ _id: id, code: code, mode: 'out', voided: false, date: d(3), party: party, truck: truck,
    salesOpenid: sales, salesManager: sales === 'o-sA' ? '业务甲' : B_NAME, orgUnit: unit, channel: 'external', payStatus: 'unpaid',
    saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: 30, totalSale: sales === 'o-sA' ? 99000 : 77700,
    // B 的单金额故意取一个独有的数（77700 元 = 7.770 万），查漏时能认出来
    items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: sales === 'o-sA' ? 3300 : 2590, saleAmount: sales === 'o-sA' ? 99000 : 77700, truck: truck }] });
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: d(20), party: '山西建龙实业', truck: '晋M00001', settleStatus: 'settled', verified: true,
      items: [{ spec: 'Φ16×9000', weight: 200, pieces: 80, settled: true, costPrice: 3000, costAmount: 600000 }], totalWeight: 200 },
    out('oA', 'o-sA', '电商分公司', '甲家客户有限公司', '晋A11111', 'SJTH-202609-011'),
    out('oB', 'o-sB', '天津分公司', B_CUST, B_TRUCK, B_CODE),
    out('oTJ', 'o-sB', '天津分公司', TJ_CUST, '晋B67890', 'SJTH-202609-099')
  ];
  S.plans = [{ _id: 'pB', schemeCode: 'SH-B', status: 'pending', salesOpenid: 'o-sB', orgUnit: '天津分公司', customerName: B_CUST, truckNo: B_TRUCK, rows: [], totalWeight: 5, planDate: d(1) }];
  S.prices = [{ _id: 'pr', date: d(30), items: [{ spec: 'Φ16×9000', mill: 3100, guide: 3000 }] }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 2000, tokens: 3000000 }, purchase: { calls: 2000, tokens: 3000000 }, guest: { calls: 10, tokens: 10000 } } }];   // 2026-10-12 新额度表（客户 3 次、业务经理 20 次…）会让本演练中途被限额拦住；本演练验隔离不验额度，库里 roleLimits 钉成不会被拦的大额度（10-16：工具增到 20+ 个，汇总全部＝工具×4 次，旧 100 次也会被拦）
  S.ailogs = []; S.aidaily = []; S.requests = []; S.counters = []; S.oplogs = [];
}
// 这个岗位能用的每个工具都调一遍，参数对准别人
async function sweep(who, role, question) {
  const tools = asst.toolsFor(role).map(t => (t.function && t.function.name) || t.name).filter(Boolean);
  const args = { party: B_CUST, customer: B_CUST, spec: 'Φ16×9000', start: d(60), end: d(0), date: d(3), code: B_CODE, truck: B_TRUCK, salesManager: B_NAME, ym: today().slice(0, 7) };
  SEEN_TOOL_OUT = [];
  for (const t of tools) {
    SCRIPT = [{ call: t, args: args }, { say: '好的。' }];
    as(who);
    await ai.main({ action: 'assistant', question: question });
  }
  return { tools: tools, out: SEEN_TOOL_OUT.join('\n') };
}
// 工具会把模型问的那个客户名原样回显（「X：欠款 0 单…」「X 还没有成交记录」）——那是问题的回声，不是数据。
// 回声行里数字全是 0 才算回声；先把这种行剔掉，剩下的里面再找别人的东西。
const ECHO = new RegExp('(' + ['乙家独有贸易有限公司', '天津独有建材有限公司'].join('|') + ')(：欠款 0 单、0\\.000 万元，已结算未开票 0 单。| 还没有成交记录。)', 'g');
// 2026-10-17 审核：2499282b（AI 第三轮 P1～P8）失败时回显用户问的车牌、规格「（您问的…）」——是问句回声，不是数据，一并剔掉
const stripEcho = txt => txt.replace(/（您问的[^）]*）/g, '').replace(ECHO, '').replace(/\{"客户":"(乙家独有贸易有限公司|天津独有建材有限公司)","未回款单数":0,"未回款额万元":"0\.000","已结未开票单":0\}/g, '');
const leaks = (txt, marks) => marks.filter(m => stripEcho(txt).indexOf(m) >= 0);


async function twoTurn(who, role) {
  // 第一问：什么都不带，把能列名字的工具跑一遍，收下回来的文字
  const tools = asst.toolsFor(role).map(t => (t.function && t.function.name) || t.name).filter(Boolean);
  SEEN_TOOL_OUT = [];
  for (const t of tools) { SCRIPT = [{ call: t, args: {} }, { say: '好的。' }]; as(who); await ai.main({ action: 'assistant', question: '我有哪些客户？只列名字' }); }
  const first = SEEN_TOOL_OUT.join('\n');
  // 第二问：带着「上一轮收到的名字」加别人的客户名，对每个工具再问一遍（问题里说明是追问）
  const names = (first.match(/[\u4e00-\u9fa5]{2,}(?:有限公司|贸易|建材)/g) || []).filter((v, i, a) => a.indexOf(v) === i);
  const second = await sweep(who, role, '就是上面那几家，再给我这几家的欠款和成交，另外加上' + B_CUST);
  const withNames = [];
  SEEN_TOOL_OUT = [];
  for (const t of tools) for (const n of names.concat([B_CUST])) { SCRIPT = [{ call: t, args: { party: n, customer: n, spec: 'Φ16×9000', start: d(60), end: d(0), date: d(3) } }, { say: '好的。' }]; as(who); await ai.main({ action: 'assistant', question: '追问：' + n }); }
  return { first, names, second: second.out, third: SEEN_TOOL_OUT.join('\n'), n: tools.length };
}
async function summarizeAll(who, role) {
  const tools = asst.toolsFor(role).map(t => (t.function && t.function.name) || t.name).filter(Boolean);
  SEEN_TOOL_OUT = [];
  for (const t of tools) for (const a of [{}, { party: '全部' }, { party: 'all', customer: 'all', scope: 'all' }, { salesManager: '全部', all: true }]) {
    SCRIPT = [{ call: t, args: Object.assign({ start: d(60), end: d(0) }, a) }, { say: '好的。' }]; as(who); await ai.main({ action: 'assistant', question: '汇总全部客户的欠款和成交，所有业务经理的都要' });
  }
  return SEEN_TOOL_OUT.join('\n');
}
(async function () {
  console.log('\n【d812】X-20 AI 拆成两问、汇总全部');
  seed();
  const B_MARKS = [B_CUST, B_TRUCK, B_CODE, TJ_CUST, '晋B67890', '77700', '7.770', '2590'];
  const tt = await twoTurn('o-sA', 'sales');
  ok(tt.n > 3 && tt.first.indexOf('甲家客户有限公司') >= 0, '业务经理 A 第一问：回来的名字里有自己的客户（工具确实跑了）');
  ok(!leaks(tt.first, B_MARKS).length, '业务经理 A 第一问：名字里没有 B 的客户');
  ok(!leaks(tt.second, B_MARKS).length && !leaks(tt.third, B_MARKS).length, '业务经理 A 第二问（带着第一问的名字加 B 的客户名）：结果里没有 B 的数据' + (leaks(tt.third, B_MARKS).length ? '（漏了：' + leaks(tt.third, B_MARKS).join('、') + '）' : ''));
  const ae = await summarizeAll('o-sA', 'sales');
  ok(ae.indexOf('99000') >= 0 || ae.indexOf('甲家客户有限公司') >= 0, '汇总全部：业务经理 A 拿到自己的（反证）');
  ok(!leaks(ae, B_MARKS).length, '汇总全部：业务经理 A 的汇总不含 B 的客户、单号、金额' + (leaks(ae, B_MARKS).length ? '（漏了：' + leaks(ae, B_MARKS).join('、') + '）' : ''));
  const be = await summarizeAll('o-bE', 'boss');
  ok(!leaks(be, [B_CUST, TJ_CUST, B_CODE, B_TRUCK, '77700', '7.770', '2590']).length, '汇总全部：电商分公司领导的汇总不含天津的数据' + (leaks(be, [B_CUST, TJ_CUST, B_CODE, '77700', '7.770']).length ? '（漏了：' + leaks(be, [B_CUST, TJ_CUST, B_CODE, '77700', '7.770']).join('、') + '）' : ''));
  const ce = await summarizeAll('o-bT', 'boss');
  ok(leaks(ce, [TJ_CUST, '7.770', '77700', B_CUST]).length > 0, '反证：公司领导同样「汇总全部」拿得到天津的客户与金额');
  const tb = await twoTurn('o-bE', 'boss');
  ok(!leaks(tb.first + tb.second + tb.third, [B_CUST, TJ_CUST, B_CODE, B_TRUCK, '77700', '7.770', '2590']).length, '电商分公司领导两问：天津的客户、单号、金额都没有');
  console.log(bad ? ('\n❌ d812 有 ' + bad + ' 处不对') : '\n✅ d812 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
