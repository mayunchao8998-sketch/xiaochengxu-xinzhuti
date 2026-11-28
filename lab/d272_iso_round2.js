// d272（设计草稿 d271，lab 里 d271 已被 pgmod 占用，改号 d272）· 隔离审查第二轮（审核 09-24 派；设计草稿，给代码抄进 lab/）。五条，每条带反证（该给的照样给，防「谁都不给」也算过）：
//   ① qPlanSuggest：分公司领导只拿本单位的客户全称和车辆司机
//   ② 客户计划认领池：业务经理只见「未指定业务经理」+「指定给我」；confirmPlan / rejectCustomerPlan 碰别人的回「无权限或不存在」、单子不动
//   ③ AI 显示用原文：「千万别忘了」「两三天」「一二三号仓」原样；核验仍拦全角、中文数字编的数
//   ④ 客户价格走势：「Φ25×9000 08-21 到 09-22」不粘成一个数被拦，「HRB400E」不改
//   ⑤ 客户：NFKC 归一后，带圈 / 上标数字写的价照拦
// 跑法同 d266 / d267：拷进临时 lab 目录（旁边有 load.js、../cloudfunctions）跑。先红后绿。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const d = n => new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const TODAY = d(0);
const E = '建投物贸用户', TJ = '物资贸易总部';

// ── 假模型（同 d266）──
let SCRIPT = [], SEEN = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
  p.messages.filter(m => m.role === 'tool').forEach(m => SEEN.push(String(m.content || '')));
  const step = SCRIPT.shift() || { say: '好的。' };
  const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
    : { role: 'assistant', content: step.say };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
async function ask(who, q, script) {
  SCRIPT = script.slice(); SEEN = [];
  as(who);
  const r = await ai.main({ action: 'assistant', question: q, history: [] });
  const data = (r && r.data) || {};
  return { text: String(data.text || (r && r.msg) || ''), verified: data.verified, seen: SEEN.join('\n') };
}

const U = (id, role, x) => Object.assign({ _id: 'u' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const PL = (id, x) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', createTime: new Date(), rows: [{ spec: 'Φ25×9000', weight: 10, pieces: 5 }], totalWeight: 10, logs: [] }, x || {});
const P = (date, items) => ({ _id: 'p' + date, date, spread: 103, items: items.map(([dia, g]) => ({ diameter: dia, category: '螺纹钢', mill: g + 103 })) });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sA', 'sales', { orgUnit: E }), U('sB', 'sales', { orgUnit: E }), U('sJ', 'sales', { orgUnit: TJ }), U('bE', 'boss', { orgUnit: E }), U('bT', 'boss', { orgUnit: '公司领导' }),
    U('k', 'keeper'), U('g', 'guest', { company: '甲家客户有限公司', companyKey: '甲家客户有限公司', companyRole: 'owner' })];
  S.plans = [
    PL('pE', { orgUnit: E, salesOpenid: 'o-sA', customerName: '物贸用户甲客户', truckNo: '晋A11111', driver: '张三', driverPhone: '13800001111', driverIdNo: '140101199001011111' }),
    PL('pJ', { orgUnit: TJ, salesOpenid: 'o-sJ', customerName: '本部丙客户', truckNo: '晋J22222', driver: '李四', driverPhone: '13900002222', driverIdNo: '140101199002022222' }),
    PL('pU', { status: 'customer_submitted', orgUnit: E, customerName: '池子未指定', _openid: 'o-g', companyKey: '甲家客户有限公司' }),
    PL('pMine', { status: 'customer_submitted', orgUnit: E, salesOpenid: 'o-sA', customerName: '池子指定A', _openid: 'o-g', companyKey: '甲家客户有限公司' }),
    PL('pOther', { status: 'customer_submitted', orgUnit: E, salesOpenid: 'o-sB', customerName: '池子指定B', _openid: 'o-g', companyKey: '甲家客户有限公司' })];
  S.orders = [
    { _id: 'i4', code: 'RK-0905-02', mode: 'in', voided: false, date: '2026-09-05', party: '山西建龙实业', truck: '晋Mi4', verified: true,
      items: [{ spec: 'Φ25×9000', weight: 60, pieces: 10, settled: true, costPrice: 3390, costAmount: 203400 }], totalWeight: 60 },
    { _id: 'o2', code: 'SJTH-J-01', mode: 'out', wxStatus: 'done', voided: false, date: TODAY, party: '本部丙客户', truck: '晋J22222', driver: '李四', salesOpenid: 'o-sJ', orgUnit: TJ, createTime: new Date(),
      items: [{ spec: 'Φ25×9000', weight: 8.765, pieces: 5, salePrice: 3571, saleAmount: 31299.82 }], totalWeight: 8.765, totalSale: 31299.82, saleSettleStatus: 'none' }];
  S.prices = [P('2026-08-21', [[25, 3300]]), P('2026-09-01', [[25, 3350]]), P('2026-09-15', [[25, 3420]]), P('2026-09-22', [[25, 3450]])];
  ['requests', 'counters', 'oplogs', 'reqResults', 'ailogs', 'customer_stock_jobs'].forEach(c => { S[c] = []; });
  S.aidaily = [{ _id: TODAY, day: TODAY, aiOk: true, market: '（行情）', bands: [{ spec: 'Φ25×9000', last: 3553, chg5: 30, trend: 'up' }] }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}

(async () => {
  console.log('\n【d272】隔离审查第二轮');

  console.log('\n① 提计划备选（qPlanSuggest）：分公司领导只本单位');
  seed();
  as('o-bE'); let r = await api.main({ action: 'qPlanSuggest' }); const e1 = JSON.stringify(r.data || r);
  as('o-bT'); r = await api.main({ action: 'qPlanSuggest' }); const t1 = JSON.stringify(r.data || r);
  ok(/物贸用户甲客户/.test(e1) && /晋A11111/.test(e1) && !/本部丙客户|晋J22222|李四/.test(e1),
    '① 建投物贸用户单位领导：只有本单位的客户全称和车辆司机，看不到本部的「本部丙客户 / 晋J22222 / 李四」（现在：' + e1.slice(0, 90) + '）');
  ok(/本部丙客户/.test(t1) && /晋J22222/.test(t1), '① 反证：公司领导两个单位的都有');

  console.log('\n② 客户计划认领池：只见「未指定」+「指定给我」');
  seed();
  as('o-sA'); r = await api.main({ action: 'qPlans', status: 'customer_submitted' }); const pa = JSON.stringify(r.data || r);
  ok(/池子未指定/.test(pa) && /池子指定A/.test(pa) && !/池子指定B/.test(pa), '② 业务经理 A 的认领池：有「未指定」「指定给 A」，没有「指定给 B」（现在：' + (pa.match(/池子[^"]*/g) || []).join('、') + '）');
  as('o-sB'); r = await api.main({ action: 'qPlans', status: 'customer_submitted' }); const pb = JSON.stringify(r.data || r);
  ok(/池子指定B/.test(pb) && /池子未指定/.test(pb), '② 反证：业务经理 B 看得到指定给自己的和未指定的');
  as('o-sA'); const rc = await api.main({ action: 'confirmPlan', planId: 'pOther', rows: [{ spec: 'Φ25×9000', weight: 10, pieces: 5, salePrice: 3500 }] });
  as('o-sA'); const rr = await api.main({ action: 'rejectCustomerPlan', planId: 'pOther', note: '试一下' });
  as('o-sA'); const rn = await api.main({ action: 'rejectCustomerPlan', planId: 'NOPE', note: '试一下' });
  const po = S.plans.find(p => p._id === 'pOther');
  ok(!rc.ok && rc.msg === '无权限或不存在' && !rr.ok && rr.msg === '无权限或不存在' && rn.msg === rr.msg && po.status === 'customer_submitted' && po.salesOpenid === 'o-sB',
    '② 业务经理 A 确认 / 退回指定给 B 的：都回「无权限或不存在」，和不存在的单同一句，单子状态、归属一个没动（现在：确认「' + (rc.msg || 'ok') + '」、退回「' + (rr.msg || 'ok') + '」）');
  as('o-sA'); const ru = await api.main({ action: 'rejectCustomerPlan', planId: 'pU', note: '规格写错了' });
  ok(ru.ok && S.plans.find(p => p._id === 'pU').status === 'rejected', '② 反证：未指定业务经理的，A 照样能退回（认领池照常用）');

  console.log('\n③ AI 显示原文，核验仍拦全角 / 中文数字');
  seed();
  let x = await ask('o-bT', '提醒一下', [{ say: '千万别忘了，两三天后到一二三号仓看看。' }]);
  ok(x.text === '千万别忘了，两三天后到一二三号仓看看。', '③ 显示原样：「千万别忘了」「两三天」「一二三号仓」不被改写成数字（现在：' + x.text + '）');
  x = await ask('o-bT', '25×9 还有多少', [{ call: 'getStock', args: { spec: '25×9' } }, { say: 'Φ25×9000 在库 ９９９９ 吨。' }]);
  ok(x.verified === false && !/９９９９|9999/.test(x.text), '③ 全角数字编的「９９９９ 吨」：照拦（现在：' + x.text.slice(-30) + '）');
  x = await ask('o-bT', '25×9 还有多少', [{ call: 'getStock', args: { spec: '25×9' } }, { say: 'Φ25×9000 在库三千五百吨。' }]);
  ok(x.verified === false && !/三千五百|3500/.test(x.text), '③ 中文数字编的「三千五百吨」：照拦（现在：' + x.text.slice(-30) + '）');
  x = await ask('o-bT', '25×9 还有多少', [{ call: 'getStock', args: { spec: '25×9' } }, { say: 'Φ25×9000 在库 51.235 吨。' }]);
  ok(x.verified !== false && /51\.235/.test(x.text), '③ 反证：工具里真有的 51.235 吨照常核准');

  console.log('\n④ 客户价格走势：规格、日期、牌号不粘连');
  seed();
  const res = [{ text: 'Φ25×9000 08-21 到 09-22 涨 150 元/吨，期间变价 3 次。', data: { chg: 150 } }];
  const s4 = 'Φ25×9000 08-21 到 09-22 涨了 150 元/吨，HRB400E 螺纹。';
  const o4 = asst.guestScrub(s4, res);
  ok(o4 === s4, '④ guestScrub：「Φ25×9000 08-21 到 09-22」不粘成一个数被改「—」，「HRB400E」不改（现在：' + o4 + '）');
  x = await ask('o-g', '25×9 最近涨了多少', [{ call: 'getPriceHistory', args: { spec: '25×9', from: '8.21', to: '9.22' } }, { say: 'Φ25×9000 08-21 到 09-22 涨了 150 元/吨，HRB400E 螺纹。' }]);
  // 10-18 审核裁：跟随第 41/42 轮 dashDateCN 规整口径——答后处理把工具结果里能对上完整日期的横线月日改写成「M月D日」；
  // 10-19 修红：7373455f（第 60 轮）起，工具自己的话里就是这样写的月日（客户版区间「08-21 到 09-22」）原样照抄不改写，故起止日期须与工具原文一致；规格、牌号、数仍须原样
  const chk4 = t => /Φ25×9000 08-21 到 09-22/.test(t) && /HRB400E/.test(t) && /150/.test(t);
  ok(chk4(x.text), '④ 整轮走客户问答：规格原样、起止日期与工具原文一致「08-21 到 09-22」、牌号和数原样出（现在：' + x.text.slice(0, 50) + '）');
  ok(!chk4(x.text.replace('08-21', '08-22')), '④ 反证：日期错一天（8月22日）判红');
  ok(!chk4(x.text.replace('Φ25×9000', 'Φ25×9米')), '④ 反证：规格被改写成「Φ25×9米」判红');
  ok(!chk4(x.text.replace('Φ25×9000', 'Φ25')), '④ 反证：规格丢掉 ×9000 判红');
  const o4b = asst.guestScrub('Φ25×9000 现在 3553 元/吨。', res);
  ok(!/3553/.test(o4b), '④ 反证：同一句式里编的绝对价 3553 照拦（现在：' + o4b + '）');

  console.log('\n⑤ 客户：带圈、上标数字归一后照拦');
  for (const s of ['现在 ③⑤⑤③ 元/吨。', '现在 ³⁵⁵³ 元/吨。', '现在 ３５５３ 元/吨。']) {
    const o = asst.guestScrub(s, res);
    ok(!/3553|③⑤⑤③|³⁵⁵³|３５５３/.test(o), '⑤ 「' + s + '」：归一后是 3553、不在工具结果里 → 拦（现在：' + o + '）');
  }
  const o5 = asst.guestScrub('涨了 ①⑤⓪ 元/吨。', res);
  ok(!/—/.test(o5) && /①⑤⓪|150/.test(o5), '⑤ 反证：带圈写的 150 是工具里真有的涨跌额，照留（现在：' + o5 + '）');

  console.log(bad ? '\n❌ d272 有 ' + bad + ' 处不对' : '\n✅ d272 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
