// d3610 · 问088 L416（审核裁定）：预付到账由服务端程序判（先款后货）。只在领导审批 reviewPlan 拦；submitPlan 不拦，只把「预付不足」事实记到单子（prepayShort，不带数）。
// 规则只一份：custcredit.planGate／planGateMsg；AI 草稿点提交走 submitPlan。
// 独立开关 FLAGS.blockPrepay 默认关、上线不开（与 10-04 blockOverOccupy「超占用不拦」是两件事，后者仍关）；本演练临时关掉验放行，再还原。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load: _load } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');
require('./seedstock').inject();
const CC = require('../cloudfunctions/api/custcredit.js');
const DEFAULT_FLAGS = CC.FLAGS;
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock', 'cust_credit_ledger'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
const CUST = '西安五创万鑫供应链管理有限公司', KEY = CUST.toLowerCase();
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 10, quotePrice: 3100 }];   // 应付 31,000 元＝3,100,000 分
const NEED = 3100000;
function flags(on) { CC.FLAGS = Object.freeze(Object.assign({}, DEFAULT_FLAGS, { blockPrepay: on })); }
const planOf = id => S.plans.find(p => p._id === id) || {};
function login(role, extra) { S.users.length = 0; const oid = role === 'sales' ? 'lab' : 'lab-' + role;   // 10-29 提单人不能自批：审批人与提单人必须是两个人
  S.users.push(Object.assign({ _id: 'u' + role, _openid: oid, name: role === 'boss' ? '马超' : '张经理', role: role, status: 'active' }, extra || {})); sdk.__setOpenid(oid); }
function ledger(amountFen, key) { S.cust_credit_ledger.length = 0; if (amountFen) S.cust_credit_ledger.push({ _id: 'cc1', companyKey: key || KEY, kind: 'deposit', amountFen: amountFen, date: '2026-10-20', refCode: '', reverseOf: '', idemKey: 'k1' }); }
let seq = 0;
async function submit(extra) { login('sales'); return apiFn.main(Object.assign({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', customerName: CUST, schemeCode: 'L416-' + (++seq) }, extra || {})); }

(async () => {
  console.log('══ ① 纯函数 ══');
  flags(false);
  ok(!CC.planGate({ state: 'ok', availableFen: 0 }, NEED).block, '开关关：预付为 0 也不拦');
  ok(DEFAULT_FLAGS.blockPrepay === false && DEFAULT_FLAGS.blockOverOccupy === false && /blockPrepay: false,/.test(R('cloudfunctions/api/custcredit.js')), '真默认值：blockPrepay 必须是 false（防止悄悄打开），blockOverOccupy 也关');
  flags(true);
  ok(!CC.planGate({ state: 'ok', availableFen: NEED }, NEED).block, '开关开：可用恰好等于应付放行');
  const g = CC.planGate({ state: 'ok', availableFen: NEED - 1 }, NEED);
  ok(g.block && g.kind === 'short' && g.shortFen === 1, '差 1 分就拦，差额按分整数');
  ok(CC.planGate({ state: 'none' }, NEED).block && CC.planGate({ state: 'none' }, 0).block === false, '没有台账＝可用 0：有应付就拦，应付 0 不拦');
  ok(CC.planGate({ state: 'unknown' }, NEED).kind === 'unknown' && CC.planGate(null, NEED).kind === 'unknown' && CC.planGate({ state: 'ok', availableFen: 1 }, 1.5).kind === 'unknown', '读不出／金额算不出：失败关闭');
  ok(!/\d/.test(CC.planGateMsg(g, '提交', false)) && /预付不足/.test(CC.planGateMsg(g, '提交', false)), '不看额度的岗位：只说「预付不足」，提示里没有任何数字');
  ok(/差 0\.01 元/.test(CC.planGateMsg(g, '批准', true)), '公司领导／运维才带差额');
  ok(CC.planGateMsg({ block: true, kind: 'short', shortFen: 123456789 }, '批准', true).indexOf('1,234,567.89') > 0, '差额元带千分位两位小数');

  console.log('══ ② 服务端提交（sales，自营对外）：不拦，只带事实 ══');
  flags(true); ledger(NEED);
  let r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '开关开：预付刚好够，提交通过，无「预付不足」');
  ledger(NEED - 1);
  r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === true, '开关开：差 1 分也能提交，单子带 prepayShort=true（不拦）');
  ok(!/\d/.test(JSON.stringify(Object.keys(planOf(r.data.id)).filter(k => /prepay/i.test(k)))) && typeof planOf(r.data.id).prepayShort === 'boolean', '事实只是布尔，不带任何数');
  ledger(0);
  r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '没有任何台账（开关开）：提交不拦，也不记事实');
  ledger(NEED * 10, '别家公司');
  r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '反证：别家公司的预付不算本公司的记录（按公司隔开），本公司仍是没记录、不记');
  S.cust_credit_ledger.length = 0; S.cust_credit_ledger.push({ _id: 'bad', companyKey: KEY, kind: 'deposit', amountFen: 1.5, date: '2026-10-20' });
  r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '台账数据对不上：提交不拦，也不谎称「不足」');
  flags(false); ledger(0);
  ledger(NEED - 1); r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === true, '开关关、有记录但不足：照记事实（事实不是拦截）');
  ledger(NEED); r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '开关关、预付够：无事实');
  ledger(0); r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '没有任何预付记录、开关关：不记 prepayShort（没数据不是不足）');
  ledger(NEED * 10, '别家公司'); r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === false, '反证：只有别家公司的记录，本公司仍算没记录，不记');
  ledger(NEED - 1); r = await submit(); ok(r.ok && planOf(r.data.id).prepayShort === true, '有记录但不足、开关关：记 true');
  ledger(0); flags(true); login('boss');
  r = await submit(); const pn = r.data.id; login('boss');
  const rn = await apiFn.main({ action: 'reviewPlan', id: pn, pass: true });
  ok(!rn.ok && /预付不足/.test(rn.msg) && planOf(pn).prepayShort === false, '开关开、没有记录：审批照拦（失败关闭），单子上仍不记事实');
  flags(false);
  flags(true); ledger(0);
  r = await submit({ channel: 'internal' }); ok(r.ok && planOf(r.data.id).prepayShort === false, '对内保供不走这道闸');
  r = await submit({ mode: 'direct' }); ok(r.ok && !planOf(r.data.id).prepayShort, '直发不走这道闸');

  console.log('══ ③ 客户（guest）自己提：同样不拦 ══');
  login('guest', { company: CUST, companyKey: KEY, companyRole: 'owner', orgUnit: '贸易分公司' });   // 客户账号落贸易分公司（自营账）；不写单位会落到本部账，现货与先款后货都按本部账算
  ledger(NEED - 1);
  let gr = await apiFn.main({ action: 'submitPlan', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', salesManager: '张经理', schemeCode: 'L416-G1' });
  ok(gr.ok && planOf(gr.data.id).prepayShort === true, '客户差 1 分：提交不拦，带事实');
  ledger(NEED);
  gr = await apiFn.main({ action: 'submitPlan', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', salesManager: '张经理', schemeCode: 'L416-G2' });
  ok(gr.ok && planOf(gr.data.id).prepayShort === false, '客户预付够：无事实');

  console.log('══ ④ 审批 reviewPlan：开关默认开时拦，关时放行 ══');
  flags(true); ledger(0);
  r = await submit(); ok(r.ok, '先提交一张（提交不拦）');
  const pid = r.data.id;
  ledger(NEED - 1);
  login('boss');
  let rv = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true });
  ok(!rv.ok && /预付不足，差 0\.01 元/.test(rv.msg), '开关开：公司领导批准被拦并看到差额：' + rv.msg);
  ok(planOf(pid).status !== 'approved', '被拦的计划没有被批准');
  ledger(0); S.cust_credit_ledger.push({ _id: 'bad2', companyKey: KEY, kind: 'deposit', amountFen: 1.5, date: '2026-10-20' });
  rv = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true });
  ok(!rv.ok && /核不了/.test(rv.msg), '台账数据对不上：批准失败关闭');
  ledger(NEED - 1); login('admin');
  rv = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true });
  ok(!rv.ok && /预付不足，差 0\.01 元/.test(rv.msg), '运维批准同样被拦，且看到差额：' + rv.msg);
  // 单位领导：计划由同单位业务经理提，单位领导批；被拦时提示里不许有数字
  login('sales', { orgUnit: '电商分公司' });
  const ur = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self', customerName: CUST, schemeCode: 'L416-U1' });
  ok(ur.ok, '同单位业务经理提交（不拦）');
  login('boss', { orgUnit: '电商分公司' });
  rv = await apiFn.main({ action: 'reviewPlan', id: ur.data.id, pass: true });
  ok(!rv.ok && /预付不足/.test(rv.msg) && !/\d/.test(rv.msg), '单位领导批准被拦：只说预付不足、无任何数字：' + rv.msg);
  ledger(NEED); login('boss');
  rv = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true });
  ok(rv.ok || !/预付/.test(rv.msg || ''), '预付补足后批准不再被预付闸拦' + (rv.ok ? '' : '（后续：' + rv.msg + '）'));
  // 反证：开关关时同样不够也放行
  flags(false); ledger(0);
  login('sales'); r = await submit(); login('boss');
  rv = await apiFn.main({ action: 'reviewPlan', id: r.data.id, pass: true });
  ok(!/预付/.test(rv.msg || ''), '开关关：没有预付审批也不被预付闸拦');
  // 反证：驳回不受预付闸管
  flags(true); ledger(0); login('sales'); r = await submit(); login('boss');
  rv = await apiFn.main({ action: 'reviewPlan', id: r.data.id, pass: false, note: '演练驳回' });
  ok(!/预付/.test(rv.msg || ''), '驳回不走预付闸');

  console.log('══ ⑤ 静态：规则只留一份 ══');
  const idx = R('cloudfunctions/api/index.js'), sx = R('cloudfunctions/ai/secx.js'), ask = R('miniprogram/pages/aiask/index.js');
  ok(R('cloudfunctions/ai/custcredit.js') === R('cloudfunctions/api/custcredit.js'), 'ai／api 两份 custcredit 逐字相同');
  ok(/function prepaidShort\([^)]*\) \{ return require\('\.\/custcredit\.js'\)\.shortFen/.test(sx) && !/needFen > prepaidFen/.test(sx), 'AI 侧 prepaidShort 只转调 custcredit.shortFen，没有另写一份');
  // 11-07 问734 审核裁：先款后货闸加挂一处——补价 fillPlanPrice（定义 1＋审批 1＋补价 1＝3 次出现），确认价不再核；d4561 正反证
  ok((idx.match(/planPrepayMsg\(/g) || []).length === 3 && (idx.match(/planPrepayGate\(/g) || []).length === 3 && (idx.match(/CCREDIT\.planGate\(/g) || []).length === 1 && !/ppMsg[^\n]*'提交'/.test(idx) && !/needFen > prepaidFen|availableFen\s*<\s*need/.test(idx), 'index.js 闸取数只一处 planPrepayGate（审批拦、提交只取事实），闸判定只在 CCREDIT.planGate，提交处没有拦截分支');
  ok(/submitFlow\('submitPla/.test(ask), 'AI 草稿点提交走 submitPlan（同一条服务端校验）');
  ok(/CCREDIT\.FLAGS\.blockPrepay !== true\) return \{ block: false \}/.test(idx) && !/blockOverOccupy/.test(R('cloudfunctions/api/index.js').split('planPrepayGate')[1].slice(0, 800)), '闸只认 blockPrepay，不再挂 blockOverOccupy');

  flags(false); CC.FLAGS = DEFAULT_FLAGS;
  console.log(FAIL ? '\n❌ 失败 ' + FAIL : '\n✓ d3610 全过。');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
