// 演练一〇〇 · 2026-09-19：AI 缺口九条工具（#2-#10）。重点验岗位闸——客户/闻喜库/不该看的岗位一条都调不到；
// 以及数过核验闸、答案带算法。模型脚本用 llm._setModel，跟 d86/d98 同套。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
const meOf = openid => S.users.find(u => (u._openid || u.uid) === openid);
const ans = (openid, intent, args) => asst.answer(meOf(openid), intent, args || {}, today(), env);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call
      ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 's2', _openid: 'o-s2', name: '王强', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.prices = [{ _id: 'P', date: d(1), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(20), voided: false, verified: true, totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }] },
    // 李杰名下：已结算未开票
    { _id: 'o1', code: 'CK-1', mode: 'out', date: d(5), voided: false, party: '立昂', salesOpenid: 'o-s', salesManager: '李杰',
      channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 30, totalSale: 99000, items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }] },
    // 王强名下：另一个客户，李杰不该看到
    { _id: 'o2', code: 'CK-2', mode: 'out', date: d(3), voided: false, party: '宏达', salesOpenid: 'o-s2', salesManager: '王强',
      channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 20, totalSale: 66000, items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000 }] },
    // 对内挂账欠款
    { _id: 'o3', code: 'CK-3', mode: 'out', date: d(4), voided: false, party: '内部客户', salesOpenid: 'o-s', salesManager: '李杰',
      channel: 'internal', payMode: 'credit', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 10, totalSale: 33000, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, saleAmount: 33000 }] },
    // 王强名下的内部挂账：李杰(sales)查应收汇总时不该看到它（业务只看自己客户）
    { _id: 'o4', code: 'CK-4', mode: 'out', date: d(3), voided: false, party: '宏达内部', salesOpenid: 'o-s2', salesManager: '王强',
      channel: 'internal', payMode: 'credit', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 8, totalSale: 26400, items: [{ spec: 'Φ16×9000', weight: 8, pieces: 3, salePrice: 3300, saleAmount: 26400 }] },
    // Φ12×9000 只进不出：近14天日均出库=0，验 getRunout 边界（算不出、不炸、不出 NaN/Infinity）
    { _id: 'in2', code: 'RK-2', mode: 'in', date: d(6), voided: false, verified: true, totalWeight: 50,
      items: [{ spec: 'Φ12×9000', weight: 50, pieces: 20, settled: true, costPrice: 3000, costAmount: 150000 }] }
  ];
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}

async function run(who, call, args) {
  as(who);
  AGENT = [{ call: call, args: args || {} }, { say: '（按查到的说）' }];
  const r = await ai.main({ action: 'assistant', question: '（' + call + '）' });
  const denied = r.ok && (r.data.steps || []).some(s => s.tool === call && s.denied);
  return { r, denied, verified: r.ok && r.data.verified !== false, text: String(r.data && r.data.text || '') };
}

(async () => {
  console.log('\n【d100】AI 九条工具：岗位闸 + 核验闸');
  seed();

  // —— 岗位闸：敏感工具客户/闻喜库一律不给 ——
  const TF = r => asst.toolsFor(r).map(t => t.name);
  const SENSITIVE = ['getReceivables', 'getUnbilled', 'getCredit', 'getCustomer', 'getMyProfit', 'getHolding', 'getRunout'];
  SENSITIVE.forEach(function (t) {
    ok(TF('guest').indexOf(t) < 0, '客户没有 ' + t);
    ok(TF('wenxi').indexOf(t) < 0, '闻喜库没有 ' + t);
  });
  ok(TF('guest').length && asst.toolsFor('wenxi').length === 0, '闻喜库整体一个工具都没有');
  // credit（成本底）、myProfit、receivables、customer 客户绝对不给
  ['getCredit', 'getMyProfit', 'getReceivables', 'getCustomer'].forEach(function (t) {
    ok(TF('boss').indexOf(t) >= 0, '领导有 ' + t);
  });
  ok(TF('sales').indexOf('getMyProfit') >= 0 && TF('sales').indexOf('getReceivables') >= 0, '业务有名下毛利、应收');
  ok(TF('keeper').indexOf('getCredit') < 0, '库管没有预付额度（成本底）');
  ok(TF('keeper').indexOf('getBinderStatus') >= 0, '库管有装订状态');
  ok(TF('purchase').indexOf('getReceivables') < 0, '物采没有应收（销项，不归他）');

  // —— 服务端二次卡：客户/闻喜库硬调敏感工具 → 调不到 ——
  let x = await run('o-g', 'getCredit', {});
  ok(x.denied, '客户硬调 getCredit → runTool 拒（denied）');
  x = await run('o-w', 'getMyProfit', {});
  ok(!x.r.ok || x.denied, '闻喜库硬调 getMyProfit → 调不到（无入口或 denied）');

  // —— 下面直接测 answer 分支逻辑（绕开模型改写，验真数与越权）——
  // 业务越界：李杰查王强的客户「宏达」→ 拒
  let r = await ans('o-s', 'customer', { party: '宏达' });
  ok(r.refused === true && /不在您名下|看不了/.test(r.text), '业务查不是自己名下的客户 → 拒：' + r.text.slice(0, 18));
  // 李杰查自己客户「立昂」→ 给，带本月提货/欠款
  r = await ans('o-s', 'customer', { party: '立昂' });
  ok(/立昂/.test(r.text) && r.table.length > 0, '业务查自己客户「立昂」→ 给明细');

  // 撑几天：在库100 ÷ 近14天日均（近14天无出库 o1在d(5)…有出库）
  r = await ans('o-b', 'runout', { spec: 'Φ16×9000' });
  ok(/撑|天/.test(r.text) && r.table[0].预计可撑天 !== undefined, '撑几天：出了天数：' + r.text.slice(0, 44));

  // 预付额度：5000000 → 500 万；已用=进库成本
  r = await ans('o-b', 'credit', {});
  ok(/额度/.test(r.text) && /剩/.test(r.text) && r.table.length === 3, '预付额度：额度−已用=剩：' + r.text.slice(0, 44));

  // 名下毛利：李杰本月（只自己的单，不含王强 o2）
  r = await ans('o-s', 'myProfit', { period: 'month' });
  ok(/毛利/.test(r.text) && !/宏达/.test(JSON.stringify(r.table)), '名下毛利：只算自己、出毛利');
  // 领导名下毛利=全公司（含两个业务）
  const rBoss = await ans('o-b', 'myProfit', { period: 'month' });
  ok(Number(String(rBoss.table.find(t => t.项目 === '销售吨').值)) >= Number(String(r.table.find(t => t.项目 === '销售吨').值)),
     '领导看到的销售吨 ≥ 单个业务（李杰只看自己那份）');

  // 应收：内部挂账 o3（内部客户，未回款）
  r = await ans('o-b', 'receivables', {});
  ok(/未回款/.test(r.text), '未回款：汇总未回款单');
  ok(JSON.stringify(r.table).indexOf('内部客户') >= 0, '应收：挂账的内部客户被算进欠款');

  // 未开票：李杰名下 o1、o3 已结未开票（王强 o2 不算）
  r = await ans('o-s', 'unbilled', {});
  ok(/未开票/.test(r.text) && !/宏达/.test(JSON.stringify(r.table)), '未开票：只自己客户，不含王强的宏达');

  // 库龄资金占用
  r = await ans('o-b', 'holding', {});
  ok(/压款|资金/.test(r.text) && r.table.length > 0, '库龄资金占用：出压款与库龄');

  // 撑几天·不连续提示：专造 Φ32 大批次不连续（1 次入库大量 + 近14天仅 2 次出库）
  S.orders.push({ _id: 'in32', code: 'RK32', mode: 'in', date: d(20), voided: false, verified: true, totalWeight: 200, items: [{ spec: 'Φ32×9000', weight: 200, pieces: 60, costPrice: 3000, costAmount: 600000, settled: true }] });
  S.orders.push({ _id: 'o32a', code: 'CK32a', mode: 'out', date: d(9), voided: false, party: '甲', salesOpenid: 'o-s', channel: 'external', items: [{ spec: 'Φ32×9000', weight: 40, salePrice: 3300, saleAmount: 132000 }] });
  S.orders.push({ _id: 'o32b', code: 'CK32b', mode: 'out', date: d(2), voided: false, party: '乙', salesOpenid: 'o-s', channel: 'external', items: [{ spec: 'Φ32×9000', weight: 42, salePrice: 3300, saleAmount: 138600 }] });
  let rr = await ans('o-b', 'runout', { spec: 'Φ32×9000' });
  ok(/仅供参考|下一车/.test(rr.text) && rr.table[0].近14天出库次数 === 2 && rr.table[0].最近一次出库日 !== '—',
     'getRunout 不连续(≤3次) → 带"仅供参考/下一车" + 最近一次出库：' + rr.text.slice(-46));
  // 对照：Φ16 近14天出库 4 次(>3)=连续 → 不带那句提示
  const rc = await ans('o-b', 'runout', { spec: 'Φ16×9000' });
  ok(!/仅供参考/.test(rc.text), 'getRunout 连续(>3次) → 不加"仅供参考"（避免见天提示）');

  // 边界：getRunout 近14天无出库 → 算不出、不炸（不出 NaN/Infinity）
  r = await ans('o-b', 'runout', { spec: 'Φ12×9000' });
  const runoutTxt = String(r.text || '');
  ok(/没有出库|算不出/.test(runoutTxt) && !/NaN|Infinity|undefined/.test(runoutTxt) && r.table[0].预计可撑天 === 0,
     'getRunout 边界：近14天无出库 → 说算不出、可撑天=0、不出 NaN：' + runoutTxt.slice(0, 40));
  // 越界：李杰(sales)查应收汇总 → 看不到王强名下「宏达内部」的挂账
  r = await ans('o-s', 'receivables', {});
  ok(!/宏达内部/.test(JSON.stringify(r.table)) && /内部客户/.test(JSON.stringify(r.table)),
     'getReceivables 越界：业务汇总只含自己客户(内部客户)、不含王强的(宏达内部)');

  // 我的待办
  r = await ans('o-s', 'docStatus', {});
  ok(r.table.length === 4, '我的待办：四类计数');

  // 装订状态（库管）：读 binder_marks（空）→ 说还没标
  r = await ans('o-k', 'binderStatus', { ym: today().slice(0, 7) });
  ok(/出库单/.test(r.text) && /提货单/.test(r.text), '装订状态：报出库单/提货单两册');

  // 提示词：算法、出路指页都写进 system
  const sys = asst.agentSystem({ role: 'boss', name: '杨晓锋' });
  ok(/撑几天|资金成本|毛利＝/.test(sys), '提示词要求把撑几天/资金/毛利的算法摊开');
  ok(/查不了|指一条路|到「/.test(sys), '提示词要求查不了时指一条页面出路');

  console.log(bad ? ('\n❌ d100 有 ' + bad + ' 条不过') : '\n✅ d100 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
