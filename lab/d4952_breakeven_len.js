// d266 · AI 开放（规格-AI开放-价格成本批次-20260924 §一～§九；用户直接下令「AI 限制都要开放」，审核定稿）
// 桩掉模型，只测：工具结果（算好的数）、岗位矩阵、客户版、核验认 / 拦、规格和日期归一、话术不指页、三处登记。
// 反证（规格 §八-14）：客户拿到绝对价、库管拿到成本列、分公司领导拿到批次毛利、领导拿到客户存货趟次、核验放过两步凑数 —— 各自要红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');   // 2026-10-03：固定月中，不随真实日期漂（月初另见 d505）
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const SPX = require(path.join(AI, 'specs.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 2026-09-24 云会话代码：样本价按「今天往前 N 天」造、周末的被过滤——真实日期一漂，往前 20 / 41 天落到周末那条价就没了（09-25 起 d266b 10 红）。钉在写演练那天（周四）
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);   // 2026-09-25 审核 5c：不再钉日期——价格日期改成「往前数第 N 个工作日」，漂到哪天都成立
const d = n => core.ymdAdd(today(), -n);
// 往前数第 n 个工作日（按工作日历，含法定节假日、补班日；n=0 且今天不是工作日时取前一个工作日）——价格只在工作日挂牌，先算日子再滤掉周末会把样本滤没
const HOL = require('../miniprogram/utils/holiday.js');
const wd = n => { let x = today(), k = 0; while (HOL.isWorkday(x) === false) x = core.ymdAdd(x, -1); while (k < n) { x = core.ymdAdd(x, -1); if (HOL.isWorkday(x) !== false) k++; } return x; };
const meOf = id => S.users.find(u => u._openid === id);
const envOf = me => ({ orders: data.orders, ownOrders: () => data.scopedOrders(me), prices: data.prices, plans: () => data.scopedPlans(me), priceDocs: () => data.all('prices', {}) });
const ans = (id, intent, args) => { const me = meOf(id); return asst.answer(me, intent, args || {}, today(), envOf(me)); };
const J = x => JSON.stringify(x || {});

let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});

const E = '电商分公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: 'u' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('top', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: E }), U('sA', 'sales', { orgUnit: E }), U('sB', 'sales', { orgUnit: '天津分公司' }),
    U('k', 'keeper'), U('p', 'purchase'), U('ad', 'admin'), U('g', 'guest', { company: '山西测试甲', companyKey: '山西测试甲' }), U('w', 'wenxi')];
  // Φ25：挂牌 3500 → 3550 → 3580 → 3560（价差 100）；Φ12：3400 → 3450
  // 2026-09-25 审核 5c：价格日期 = 往前数第 N 个工作日（29 / 14 / 7 / 2 个工作日 ≈ 原来的 41 / 20 / 10 / 3 天），不再先算日子再滤周末
  const P = (n, dia, mill) => ({ _id: 'p' + n + '_' + dia, date: wd(n), spread: 100, items: [{ diameter: dia, category: '螺纹钢', mill: mill }] });
  S.prices = [P(29, 25, 3500), P(14, 25, 3550), P(7, 25, 3580), P(2, 25, 3560), P(29, 12, 3400), P(4, 12, 3450)];
  const O = (id, x) => Object.assign({ _id: id, voided: false, createTime: new Date(), logs: [] }, x);
  S.orders = [
    O('i1', { code: 'RK-1', mode: 'in', date: d(30), truck: '晋A11111', items: [{ spec: 'Φ12×9000', weight: 20, settled: true, costPrice: 3350 }] }),
    O('i2', { code: 'RK-2', mode: 'in', date: d(8), truck: '晋A22222', items: [{ spec: 'Φ12×9000', weight: 10 }] }),
    O('o1', { code: 'CK-1', ticketNo: 'SJTH-202609-001', mode: 'out', date: today(), truck: '晋A11111', party: '甲客户', orgUnit: E, salesOpenid: 'o-sA', salesManager: '人sA', items: [{ spec: 'Φ12×9000', weight: 5, salePrice: 3500, saleAmount: 17500 }], payStatus: 'unpaid', totalSale: 17500 }),
    O('o2', { code: 'CK-2', mode: 'out', date: today(), truck: '晋B33333', party: '乙客户', orgUnit: '天津分公司', salesOpenid: 'o-sB', salesManager: '人sB', items: [{ spec: 'Φ12×9000', weight: 3, salePrice: 3600, saleAmount: 10800 }] }),
    O('o3', { code: 'CK-3', mode: 'out', date: d(2), truck: '晋A11111', party: '甲客户', orgUnit: E, salesOpenid: 'o-sA', salesManager: '人sA', items: [{ spec: 'Φ12×9000', weight: 4, salePrice: 3480, saleAmount: 13920 }] })
  ];
  S.plans = [{ _id: 'pl1', schemeCode: 'JH-1', status: 'pending', orgUnit: E, salesOpenid: 'o-sA', _openid: 'o-sA', rows: [], createTime: new Date() },
    { _id: 'pl2', schemeCode: 'JH-2', status: 'pending', orgUnit: '天津分公司', salesOpenid: 'o-sB', _openid: 'o-sB', rows: [], createTime: new Date() },
    { _id: 'pl3', schemeCode: 'JH-3', status: 'approved', exported: false, orgUnit: E, salesOpenid: 'o-sA', _openid: 'o-sA', rows: [], createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KC-1', direction: 'in', status: 'completed', truck: '晋A11111', date: d(1), companyKey: '山西测试甲', company: '山西测试甲', customerOpenid: 'o-g', rows: [{ spec: 'Φ12×9000', weight: 7 }] }];
  S.millstock = [{ _id: 'LATEST', asOf: d(1), rows: [{ cat: '螺纹钢', name: 'Φ25×9米', e4: 100, e5: 20, ty: 5, multi: true }, { cat: '盘螺', name: 'Φ8', stock: 30, multi: false }] }];
  ['requests', 'counters', 'oplogs', 'binder_marks', 'aidaily', 'ailogs', 'aichecks', 'aipredicts', 'aidocs'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 100, tokens: 300000 }, purchase: { calls: 100, tokens: 300000 }, guest: { calls: 10, tokens: 10000 } } }];   // 2026-10-12 新额度表（客户 3 次、业务经理 20 次…）会让本演练中途被限额拦住；本演练验隔离不验额度，库里 roleLimits 钉回旧额度
}


(async () => {
  console.log('\n【d4952】问197 真调后修：保本价工具输出只给模型用得上的字段（老板上限 260 字）');
  seed();
  let r = await ans('o-sA', 'breakeven', { spec: 'Φ12×9000', quote: 3400 });
  const t = r.text || '';
  const len = t.replace(/\s/g, '').length;
  console.log('  保本价工具文字长度 ' + len);
  ok(r.breakeven && r.breakeven.fifo && len <= 205, '保本价工具输出 ≤ 205 字（改前同夹具 217，老板上限 260 不提）');
  ok(/最老那批（/.test(t) && /按审批页规则价/.test(t) && !/均价/.test(t) && /最老那批（[^）]+，[^）]+ 入库）成本/.test(t), '口径关键句仍在，且不再出现均价（问770）');
  ok(/库龄成本/.test(t) && /元\/吨\/天/.test(t), '库龄成本句仍在（d2221 口径）');
  const m = (t.match(/\d+(?:\.\d+)?/g) || []).length;
  ok(m >= 6, '数字没被删光（' + m + ' 个）');
  console.log('\n共 ' + (bad === 0 ? '4 项，通过 4，失败 0' : '4 项，有失败 ' + bad));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
