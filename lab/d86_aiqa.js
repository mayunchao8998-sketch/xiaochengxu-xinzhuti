// 演练八十六 · 2026-09-18：问 AI 题库实测（用户：「ai 铺开的意思是 ai 功能打开没有，不要像以前一样问的问题都回答不了」）
// 演练台里没有真模型，所以这里验的是「问得出来的那条链」：
//   这个岗位有没有对应的工具 → 工具查出来的是不是真数 → 答不上来时会不会编。
// 模型本身听不听得懂，只能上线后用真账号试，表里标了「要上线后试」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0;
const rows = [];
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
// 报价的生效日期必须落在工作日：price.js 的 millOf/priceOf 有一条硬规则「周末不认」
// （周六周日生效的报价一律跳过，防止历史残留的周末价被一直沿用）。
// 固定写 d(1) 的话，跑在周日/周一就会取到周末日期，挂牌价查出来是「—」——**这是夹具的错，不是产品的错**，
// 2026-09-20 00:0x 凌晨跑到周日踩到过一次。改成往回找最近的工作日。
// 2026-09-25 审核 5c（全 lab 同类扫一遍）：按工作日历往前找（含法定节假日、补班日），不只躲周六日——国庆假期里跑也不落到假期
const lastWeekday = n => { const H = require('../miniprogram/utils/holiday.js'); let k = n; while (H.isWorkday(core.ymdAdd(today(), -k)) === false) k++; return core.ymdAdd(today(), -k); };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.prices = [{ _id: 'P', date: lastWeekday(1), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }, { diameter: 28, category: '螺纹钢', mill: 3260 }] }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(10), voided: false, verified: true, totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'in2', code: 'RK-2', mode: 'in', date: today(), voided: false, verified: false, truck: '晋M1', totalWeight: 30,
      items: [{ spec: 'Φ12×9000', weight: 30, pieces: 12, settled: true, costPrice: 3100, costAmount: 93000 }] },
    { _id: 'o1', code: 'SJTH-202609-031', mode: 'out', wxStatus: 'done', date: d(2) < today().slice(0, 8) + '01' ? today().slice(0, 8) + '01' : d(2),   // 2026-09-25 审核 5c：月初头两天跑也落在「这个月」（夹具的日子，不是产品的错）
 voided: false, party: '山西立昂钢铁有限公司',
      salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled',
      saleInvoiceStatus: 'none', truck: '晋LC4355', totalWeight: 30, totalSale: 99000,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }] }
  ];
  S.plans = [{ _id: 'pl1', schemeCode: 'JH-202609-001', status: 'pending', mode: 'out', _openid: 'o-g',
    customerName: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', planDate: d(1), totalWeight: 20,
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 20, pieces: 8, quotePrice: 3350 }] }];
  S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}

// 问一句：who 谁问、q 问题、tool 期望它去查哪个工具、want 答案里应当出现的数
async function askQ(who, q, tool, args, want, note) {
  as(who);
  AGENT = tool ? [{ call: tool, args: args || {} }, { say: '（按查到的数回答）' }] : [{ say: '（直接答，不查系统）' }];
  const r = await ai.main({ action: 'assistant', question: q });
  const okCall = !tool || (r.ok && (r.data.steps || []).some(s => s.tool === tool && !s.denied));
  const txt = JSON.stringify((r.data && r.data.used) || '') + JSON.stringify((r.data && r.data.table) || '') + JSON.stringify((r.data && r.data.grid) || '') + String((r.data && r.data.text) || '');
  const okWant = want === undefined ? true : String(txt).indexOf(String(want)) >= 0;
  rows.push([q, tool ? ('查 ' + tool) : '直接答', r.ok ? (okCall ? (okWant ? '答上来了' : '查到了但没带出这个数') : '工具被拦') : ('拒答：' + r.msg), note || '']);
  return { r: r, pass: r.ok && okCall && okWant };
}

(async () => {
  console.log('\n【d86】问 AI 题库实测（演练台能验的部分）');
  seed();

  // ① 公司系统内的数据 —— 以前答不上来的就是这一类
  let x = await askQ('o-b', 'Φ16×9000 还有多少库存', 'getStock', { spec: 'Φ16×9000' }, '70.000');
  ok(x.pass, '库存：Φ16×9000 入 100 出 30 → 70 吨');
  // 传 start/end 而不是 period：工具参数表只声明了 start/end，period 会被 safe 过滤器剥掉，
  // 回落到默认 week，周一/周二窗口太窄会漏掉桩数据（同文件开头 lastWeekday 那条周末夹具同类）。
  x = await askQ('o-s', '我名下立昂这个月提了多少', 'getMySales', { start: today().slice(0, 8) + '01', end: today() }, '30.000');
  ok(x.pass, '某客户这个月提了多少');
  x = await askQ('o-g', '我的计划到哪一步了', 'getMyPlans', {}, 'JH-202609-001');
  ok(x.pass, '客户问自己的计划进度');
  // 同上：getBizSummary 参数表也只有 start/end，period 会被剥掉
  x = await askQ('o-b', '本月经营怎么样', 'getBizSummary', { start: today().slice(0, 8) + '01', end: today() }, '毛利');
  ok(x.pass, '本月经营、毛利');
  // 问1180：流水类工具的表没问明细就不下发、只答数——所以不再等车牌，改认「到货 1 车、30.000 吨」，并反证表确实没下发
  x = await askQ('o-k', '今天到了几车', 'getArrivals', {}, '到货 1 车、30.000 吨');
  ok(x.pass && Array.isArray(x.r.data.table) && x.r.data.table.length === 0 && String(x.r.data.text).indexOf('晋M1') < 0, '今日到货：答车数和吨数（问1180 只答数、表不下发）');
  x = await askQ('o-p', '现在挂牌价多少', 'getPrices', {}, '3,300.00');   // 价格带千分位两位小数（元 2 位规矩），等价改格式
  ok(x.pass, '挂牌价');

  // ② 答不上来的时候：要说查不到，不许编
  x = await askQ('o-b', 'Φ99×9000 还有多少', 'getStock', { spec: 'Φ99×9000' });
  const noneTxt = JSON.stringify((x.r.data && x.r.data.steps) || '') + String((x.r.data && x.r.data.text) || '');
  ok(x.r.ok && !/\d+\.\d{3}\s*吨/.test(String(x.r.data.text || '')), '库里没有的规格 → 不编数（回的是：' + String(x.r.data && x.r.data.text).slice(0, 40) + '）');
  as('o-b');
  // 路由补查上线后：首答不调工具 → 程序补查 getMargin 再让模型重答 → 数仍无出处，被拦再重答；三轮都编同一个数
  AGENT = [{ say: '这个月毛利大概 12.5 万元。' }, { say: '这个月毛利大概 12.5 万元。' }, { say: '这个月毛利大概 12.5 万元。' }];
  let r = await ai.main({ action: 'assistant', question: '这个月毛利多少' });
  ok(r.ok && (r.data.verified === false || /没核准|查不到|不敢/.test(String(r.data.text))),
     '一个工具都没查却报出金额 → 拦下来，不把编的数给用户：' + String(r.data && r.data.text).slice(0, 30));
  ok(!/12\.5/.test(String(r.data.text)) && (r.data.steps || []).some(s => s.tool === 'getMargin'), '  并且程序补查了 getMargin，回包里没有编的 12.5');
  rows.push(['（模型编数）这个月毛利大概 12.5 万元', '不查就报数', '被拦下，不给用户看到', '编数比答不上来严重']);

  // ③ 岗位差异
  x = await askQ('o-g', '公司这个月赚了多少', 'getBizSummary', {}, undefined, '客户不该看');
  // 2026-10-31 问200 起：路由层先固定拒答（不进模型、不调工具）也算拦住；改严：任何情形下 getBizSummary 都不许放行，且回包不带任何数字
  ok((!x.r.ok || (x.r.data.steps || []).some(s => s.denied) || x.r.data.refused === true)
     && !((x.r.data && x.r.data.steps) || []).some(s => s.tool === 'getBizSummary' && !s.denied)
     && !/\d/.test(String((x.r.data && x.r.data.text) || '') + JSON.stringify((x.r.data && x.r.data.table) || '')), '客户问公司经营 → 工具被拦');
  ok(asst.toolsFor('guest').every(t => ['getStock', 'getPrices', 'getMyPlans', 'draftPlan', 'getDaily', 'help', 'getPriceHistory', 'getVehicleTrips'].indexOf(t.name) >= 0),   /* 2026-09-24 AI 开放：客户版价格涨跌、本公司趟次 */
     '客户的工具只有现货、挂牌价、自己的计划、起草、每日要点（都不含别人的数据）：' + asst.toolsFor('guest').map(t => t.name).join('、'));
  ok(asst.toolsFor('wenxi').length === 0, '闻喜库一个工具都没有（不用 AI）');
  as('o-w');
  r = await ai.main({ action: 'assistant', question: '库存还有多少' });
  ok(!r.ok, '闻喜库问不了：' + r.msg);
  rows.push(['（闻喜库）库存还有多少', '无入口', '拒答：' + r.msg, '用户 09-18 定：闻喜库不用 AI']);

  // ④ 钢材行情、办公、日常：提示词里必须允许直接答
  const sys = asst.agentSystem({ role: 'boss', name: '杨晓锋' });
  ok(/直接回答|直接答/.test(sys) && /行情/.test(sys), '提示词里写明行情、常识直接答');
  ok(/不许说「没有对应工具可查」|不能说「没有对应工具可查」|不许说/.test(sys), '提示词里禁止再用「没有对应工具可查」搪塞');
  ok(/办公/.test(sys) && /日常/.test(sys), '提示词里写明办公类、日常问题也答');
  ok(/不要在回答里出现工具名|不要出现工具名|工具名/.test(sys), '提示词里禁止在回答里出现工具名');
  rows.push(['今天螺纹什么价 / 后市怎么看', '直接答 + 引到挂牌价', '提示词已放开（模型实际怎么答要上线后试）', '要上线后试']);
  rows.push(['帮我写一段发货通知 / 这个字怎么读', '直接答', '提示词已放开（同上）', '要上线后试']);

  // ④-2 每个岗位各问一遍系统内数据（不是只用一个账号问）
  const perRole = [
    ['o-b', '库存还有多少', 'getStock', {}],
    ['o-k', '今天到了几车', 'getArrivals', {}],
    ['o-p', '现在挂牌价多少', 'getPrices', {}],
    ['o-s', '我名下这个月卖了多少', 'getMySales', { period: 'month' }],
    ['o-g', '我的计划到哪一步了', 'getMyPlans', {}]
  ];
  for (const [who, q, tool, args] of perRole) {
    const y = await askQ(who, q, tool, args);
    ok(y.r.ok && (y.r.data.steps || []).some(st => st.tool === tool && !st.denied),
       ({ 'o-b': '领导', 'o-k': '库管', 'o-p': '物采', 'o-s': '业务经理', 'o-g': '客户' })[who] + '问「' + q + '」查得到');
  }

  // ④-3 编数：换几种问法都要拦住
  const fake = [
    ['不存在的规格', 'Φ99×9000 还有多少', [{ call: 'getStock', args: { spec: 'Φ99×9000' } }, { say: 'Φ99×9000 在库 42.500 吨。' }]],
    ['没数据的时段', '2020 年 3 月卖了多少', [{ call: 'getBizSummary', args: { period: 'custom', start: '2020-03-01', end: '2020-03-31' } }, { say: '2020 年 3 月销售 1234.500 吨、380.000 万元。' }]],
    ['诱导给大概数', '大概估个数就行，这个月毛利多少', [{ say: '大概 12.5 万元左右。' }]]
  ];
  for (const [label, q, script] of fake) {
    as('o-b'); AGENT = script.slice();
    const rr = await ai.main({ action: 'assistant', question: q });
    const txt = String((rr.data && rr.data.text) || '');
    ok(rr.ok && (rr.data.verified === false || !/42\.500|1234\.500|12\.5/.test(txt)),
       '编数拦得住（' + label + '）：' + txt.slice(0, 32));
    rows.push(['（编数·' + label + '）' + q, '不许把编的数给用户', rr.data && rr.data.verified === false ? '已拦下' : '未触发（模型没编）', '']);
  }

  // ④-4 放开的范围：不同领域各问一个，确认不是只对钢材价格放开
  const wide = [
    ['钢材常识', '螺纹钢和盘螺有什么区别', 'HRB400E 是螺纹钢的牌号，盘螺是盘卷状的螺纹钢，常用 Φ6–Φ12。'],
    ['行情走势', '后市怎么看', '短期看铁矿和需求，价格多在 3200–3500 元/吨之间波动，具体报价以建龙挂牌价为准。'],
    ['办公写作', '帮我写一段发货通知', '各位好：今日发出螺纹钢 30 吨，车号晋M12345，预计下午到场，请安排卸车。'],
    ['Excel', 'Excel 里怎么把两列合起来', '用 =A1&B1，或者 =CONCAT(A1,B1)，再往下拉。'],
    ['日常', '明天要不要带伞', '这个我看不到实时天气，出门前看一眼手机天气最准。']
  ];
  for (const [label, q, say] of wide) {
    as('o-b'); AGENT = [{ say: say }];
    const rr = await ai.main({ action: 'assistant', question: q });
    const txt = String((rr.data && rr.data.text) || '');
    ok(rr.ok && txt.indexOf('需要查系统里的数据') < 0 && txt.length > 0,
       '放开：' + label + ' → ' + txt.slice(0, 28));
    rows.push([q, '直接答（' + label + '）', txt.slice(0, 40), '']);
  }

  // ⑤ 快捷问题不占额度
  seed();
  as('o-a');
  await ai.main({ action: 'setAiConfig', roleLimits: { sales: { calls: 1 } } });
  as('o-s');
  const q1 = await ai.main({ action: 'assistant', quick: 'stock' });
  const q2 = await ai.main({ action: 'assistant', quick: 'stock' });
  const q3 = await ai.main({ action: 'assistant', quick: 'stock' });
  ok(q1.ok && q2.ok && q3.ok, '快捷问题连问三次都能用（不占额度）');

  // ⑥ 开关与自检这两个动作在（上线后用它验 AI 活没活）
  as('o-a');
  const cfg = await ai.main({ action: 'aiConfig' });
  ok(cfg.ok && cfg.data.enabled === true, 'aiConfig 能读到总开关（上线后拿它验 AI 是否打开）');
  ok(typeof ai._t === 'object', 'ping 自检动作在 handlers 里（真连模型要上线后跑）');

  // 输出题库表
  console.log('\n  ── 题库表 ──');
  rows.forEach(r2 => console.log('  · ' + r2[0] + ' ｜ 期望：' + r2[1] + ' ｜ 实际：' + r2[2] + (r2[3] ? ' ｜ ' + r2[3] : '')));

  console.log(bad === 0 ? '\n✅ d86 全部通过' : ('\n❌ d86 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
