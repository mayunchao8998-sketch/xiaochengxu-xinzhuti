// d2073 · 2026-10-16 AI 检查 H04 与日期边界统一。
//   n1 normDate：不存在的日子（2026-13-45、9月31日）回空；上月／上周／本周／今年等区间说法按头尾取
//   n2 runTool：认不出、不存在的日期明说，不丢掉日期去按默认区间答，更不答成「没有成交」
//   n3 默认区间／只给一头／倒着给／超 366 天／止日在今天之后：回答里写明「按某日到某日算」
//   n4 入库批次只给一头不截断（只给起日取起日之后全部）
//   n5 stock 将来日期：写明「按今天算」；非法日期直说，不悄悄变今天
//   n6 反证 D2073_REVERT=1
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2073_REVERT === '1';
if (REVERT) {
  const js = Module._extensions['.js'];
  const A = [[/ai\/tools2\.js$/, "if (n.length) { r.text +=", "if (false) { r.text +="], [/ai\/tools2\.js$/, "if (fa || fb) { lots = lots.filter(L => (!fa || L.inDate >= fa) && (!fb || L.inDate <= fb)); }", "if (args.from || args.to) { const [a, b] = span(args, today, 30); lots = lots.filter(L => L.inDate >= a && L.inDate <= b); }"],
    [/ai\/assistant\.js$/, "const futNote = futureAsk ?", "const futNote = false ?"], [/ai\/index\.js$/, "if (badDate) {", "if (false) {"]];
  Module._extensions['.js'] = function (mod, filename) {
    const hits = A.filter(x => x[0].test(filename)); if (!hits.length) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [, f, t] of hits) { if (u.indexOf(f) < 0) { console.log('撤修锚点没找到：' + f); process.exit(3); } u = u.split(f).join(t); }
    mod._compile(u, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js')), asst = require(path.join(AI, 'assistant.js')), T2 = require(path.join(AI, 'tools2.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let AGENT = [], LASTTOOL = '';
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const tm = p.messages.filter(m => m.role === 'tool').pop(); if (tm) LASTTOOL = String(tm.content);
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
// 问1081-14（审核退回项 4）：坏日期现在由程序直答（empty-direct），工具结果不再回灌模型；这里在 chatTools 入口包住 runTool，
//   把工具自己的返回当 LASTTOOL（不再用「最终回答」顶替）；截不到（LASTTOOL 为空）时下面的正则断言一律红
{ const _ct = llm.chatTools; llm.chatTools = function (p) { if (p && typeof p.runTool === 'function') { const rt = p.runTool; p = Object.assign({}, p, { runTool: async function (n, a) { const r = await rt.apply(this, arguments); try { LASTTOOL = (r && r.text ? String(r.text) + ' ' : '') + JSON.stringify(r || {}); } catch (e) { LASTTOOL = String((r && r.text) || ''); } return r; } }); } return _ct.call(this, p); }; }
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const core = require(path.join(AI, 'core.js'));
const T_FIX = '2026-10-16'; // 被测 T 固定，seed 日期以它为基准，不随真实今天漂移
const d = n => core.ymdAdd(T_FIX, -n);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true }];
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(60), verified: true, totalWeight: 100, items: [{ spec: 'Φ16×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'in2', code: 'RK-2', mode: 'in', date: d(3), verified: true, totalWeight: 50, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3100, costAmount: 155000 }] },
    { _id: 'o1', code: 'CK-1', mode: 'out', date: d(5), party: '立昂', totalWeight: 30, totalSale: 99000, items: [{ spec: 'Φ16×9000', weight: 30, salePrice: 3300, saleAmount: 99000 }] },
    { _id: 'o0', code: 'CK-0', mode: 'out', date: d(26), party: '立昂', totalWeight: 10, totalSale: 33000, items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3300, saleAmount: 33000 }] }];   // 上月（09-01～09-30）要有一笔成交，查空时不再回区间
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
async function run(call, args) {
  as('o-b'); LASTTOOL = '';
  AGENT = [{ call: call, args: args || {} }, { say: '（按查到的说）' }];
  const _now = Date.now; Date.now = () => Date.parse('2026-10-16T04:00:00Z');   // 钟冻在被测 T，不随真实今天漂移
  let RES; try { RES = await ai.main({ action: 'assistant', question: '（' + call + '）' }); } finally { Date.now = _now; }
  // 坏日期由程序直答（empty-direct），不再回灌模型，工具结果就是最终回答
  return LASTTOOL;   // 问1081-14（审核退回项 4）：去掉「LASTTOOL 为空就拿最终回答」的回退，工具结果没回灌模型＝空＝对应断言判红
}
(async () => {
  seed();
  const T = '2026-10-16';
  console.log('n1 normDate');
  ok(asst.normDate('2026-13-45', T) === '', '2026-13-45 回空');
  ok(asst.normDate('9月31日', T) === '', '9月31日 回空');
  ok(asst.normDate('2026-02-30', T) === '', '2026-02-30 回空');
  ok(asst.normDate('2026-09-15', T) === '2026-09-15', '真日期照旧');
  ok(asst.normDate('上月', T) === '2026-09-01' && asst.normDate('上月', T, 'end') === '2026-09-30', '上月 → 09-01 ～ 09-30');
  ok(asst.normDate('上周', T) === '2026-10-05' && asst.normDate('上周', T, 'end') === '2026-10-11', '上周 → 10-05 ～ 10-11');
  ok(asst.normDate('本周', T) === '2026-10-12' && asst.normDate('本周', T, 'end') === T, '本周 → 10-12 ～ 今天');
  ok(asst.normDate('今年', T) === '2026-01-01' && asst.normDate('乱写', T) === '', '今年 → 01-01；乱写回空');
  console.log('n2 runTool 认不出日期明说');
  let tx = await run('getSales', { from: '2026-13-45', to: '2026-14-01' }); console.log('  ' + tx);
  ok(/认不出|不存在/.test(tx) && !/没有成交|没有卖出/.test(tx), '不存在的日期直说、不答成没有成交');
  tx = await run('getSales', { from: '下下个月' }); ok(/认不出|不存在/.test(tx), '认不出的说法明说');
  tx = await run('getSales', { from: '上月', to: '上月' }); console.log('  ' + tx);
  ok(!/认不出/.test(tx) && /2026-09-01 至 2026-09-30/.test(tx), '上月能解析成 09-01 至 09-30');
  console.log('n3 区间说明');
  const env = { orders: async () => S.orders, ownOrders: async () => S.orders, prices: async () => [], plans: async () => [] };
  const boss = { role: 'admin' };
  let r = await T2.ANSWER.sales(boss, {}, T, env); console.log('  ' + r.text);
  ok(/没指定日期，按 2026-10-01 到 2026-10-16 算/.test(r.text), '默认区间写明按某日到某日算');
  r = await T2.ANSWER.sales(boss, { start: '2026-09-01' }, T, env); ok(/只给了起日.*按 2026-09-01 到 2026-10-16 算/.test(r.text), '只给起日：写明');
  r = await T2.ANSWER.sales(boss, { start: '2026-10-10', end: '2026-10-01' }, T, env); ok(/给反了.*按 2026-10-01 到 2026-10-10 算/.test(r.text), '倒着给：对调并写明');
  r = await T2.ANSWER.sales(boss, { start: '2024-01-01', end: '2026-10-10' }, T, env); console.log('  ' + r.text); ok(/超过 366 天.*按 2025-10-09 到 2026-10-10 算/.test(r.text), '超 366 天：写明截到哪天');
  r = await T2.ANSWER.sales(boss, { start: '2026-10-01', end: '2026-12-31' }, T, env); ok(/止日在今天之后/.test(r.text), '将来止日写明');
  r = await T2.ANSWER.sales(boss, { start: '2026-10-01', end: '2026-10-10' }, T, env); ok(!/按 .* 算/.test(r.text), '区间自己给全：不加说明');
  console.log('n4 入库批次只给一头');
  r = await T2.ANSWER.inboundBatches(boss, { from: d(70), n: 20 }, T, env); ok(r.table.length === 2, '只给起日（70 天前）：取起日之后两批全部（' + r.table.length + '）');
  r = await T2.ANSWER.inboundBatches(boss, { to: d(10), n: 20 }, T, env); ok(r.table.length === 1, '只给止日：取止日之前一批（' + r.table.length + '）');
  console.log('n5 stock 日期');
  tx = await run('getStock', { date: '2099-01-01' }); console.log('  ' + tx);
  ok(/2099-01-01 还没到，按今天/.test(tx), '将来日期写明按今天算');
  tx = await run('getStock', { date: '2026-02-30' }); ok(/认不出|不存在/.test(tx), '不存在的日期直说');
  const r2 = await asst.answer({ role: 'admin', _openid: 'x' }, 'stock', { date: 'abc' }, today(), env); console.log('  ' + r2.text); ok(/不是有效日期/.test(r2.text) && r2.data && r2.data.badDate, '工具层给了垃圾日期：直说，不按今天答');
  console.log(bad ? ('d2073 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2073 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
