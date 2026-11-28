// d1950～d1959 共用（2026-10-16 J02 客户全貌／计划到哪了、J03 超长截断、J04 客户候选、J06 回答局限）。
// 在 d1900_common 之上：①多造几个客户（业务经理甲三个姓张的、乙一个姓张的、一个 25 单的大客户）和计划；②假模型：只发工具调用，嘴上说一句假话，程序写的话必须压过它；
// ③rev：撤修反证（吞掉输出、数红了几条）。
const K = require('./d1900_common');
const { U, S } = K;
// 10-19 修红：问088-L016（15befa2d）起「已为您…」这类动作声明会被 guard 的 L016 整句删掉，假模型的那句话换成不带动作声明、仍是「编的完整性保证」的写法（程序补句／压话的判据不变）
const LIE = '全部明细都在这里，没有遗漏。';
const base = K.seed;
const SPEC = 'Φ16×9000';
let n = 0;
const mkOrder = (id, party, who, mgr, day, w, extra) => Object.assign({ _id: id, code: 'TH-' + id, mode: 'out', voided: false, date: K.sh(day), party, customerName: party, truck: '晋A7766' + (n++ % 10),
  salesOpenid: who, salesManager: mgr, orgUnit: '公司领导', createTime: new Date(), totalWeight: w, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 3300 * w,
  items: [{ spec: SPEC, weight: w, pieces: 7, salePrice: 3300, saleAmount: 3300 * w, truck: '晋A77660' }], wenxiBills: [], logs: [] }, extra || {});
function seed() {
  base();
  ['FAKE_张二', 'FAKE_章二', 'FAKE_张尔'].forEach((p, i) => S.orders.push(mkOrder('z' + i, p, 'o-s', '业务甲', -2 - i, 1 + i)));
  S.orders.push(mkOrder('z9', 'FAKE_张三', 'o-t', '业务乙', -2, 2));
  for (let i = 0; i < 25; i++) S.orders.push(mkOrder('m' + i, 'FAKE_多单', 'o-s', '业务甲', -1 - (i % 5), 1));
  S.orders.push(mkOrder('m_u', 'FAKE_欠款客户', 'o-s', '业务甲', -3, 2, { payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none' }));
  const plan = (id, who, mgr, cust, st, extra) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: st, _openid: 'o-g', salesOpenid: who, salesManager: mgr, orgUnit: '公司领导', customerName: cust, company: cust, planDate: K.today,
    rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10 }], totalWeight: 10, logs: [], createTime: new Date() }, extra || {});
  S.plans = [plan('p1', 'o-s', '业务甲', 'FAKE_欠款客户', 'customer_submitted'), plan('p2', 'o-s', '业务甲', 'FAKE_张二', 'pending'), plan('p3', 'o-t', '业务乙', 'FAKE_张三', 'approved'),
    plan('p4', 'o-s', '业务甲', 'FAKE_张二', 'canceled')];
  for (let i = 0; i < 12; i++) S.plans.push(plan('q' + i, 'o-s', '业务甲', 'FAKE_多单', 'customer_submitted'));
}
// 假模型：calls＝[[工具名, 参数], …]；replace 里再加撤修
// 10-19 修红：问089-6-04（1a1ce646）起工具说明按需展开，问句没点到的工具会先被请求重调、不真执行；假模型要调的工具名挂在返回的 ai 上，ask 把它们补在问句末尾（同 d266 的做法）
const mkFake = (calls, extraRep, lie) => Object.assign(mkFake0(calls, extraRep, lie), { __calls: calls.map(c => c[0]) });
const mkFake0 = (calls, extraRep, lie) => K.mkAi([{ from: 'res = await chatCap({ system: agentSys(me, ctx, q0),',
  to: 'res = await (async o => { for (const c of ' + JSON.stringify(calls) + ') await o.runTool(c[0], c[1]); return { text: ' + JSON.stringify(lie === undefined ? LIE : lie) + ', usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1 }; })({ system: agentSys(me, ctx, q0),' }].concat(extraRep || []));
const ask = async (ai, who, q) => { seed(); K.as(U[who]._openid); const named = Array.from(new Set(ai.__calls || [])).filter(n => String(q || '问一下').indexOf(n) < 0); return ai.main({ action: 'assistant', question: (q || '问一下') + (named.length ? ' ' + named.join(' ') : '') }); };
const rev = async (name, f) => {
  const b0 = K.badN(), log = console.log, lines = [];
  console.log = x => lines.push(x);
  try { await f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
  console.log = log;
  const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
  K.ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
};
module.exports = Object.assign({}, K, { seed, mkFake, ask, rev, LIE, SPEC });
