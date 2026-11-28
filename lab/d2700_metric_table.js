// -*- coding: utf-8 -*-
// 问089-6-01：指标表演练。按 cloudfunctions/ai/metrics.js 的 ROWS 逐行自动出题（新加一行自动覆盖）：
//   ① 岗位：每行 roles 必须等于「原算法对各岗位真能给出这个数的岗位」（原工具拒了或列不在＝看不了），经营数字额度只给 boss／admin 等由此自动落实
//   ② 数值：每个能看的岗位，query 的 value／display 与直接调原算法取数结果相等
//   ③ 隔离：不能看的岗位 query 拿不到数，回包不带该行的数值（金丝雀）和口径原文，near 只列本岗位能看的
//   ④ 金标：单位标签和展示串钉死（小数位、千分位），改口径、改小数位必红
//   ⑤ 撤修反证：对每一行分别改权限（加岗位、减岗位）、改口径（取数加 1）、改小数位（换单位），每种都必须红
require('./clock_after_launch');
const { load, S } = require('./load');
const { seed } = require('./aieval/seed');
const ai = load('cloudfunctions/ai/index.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const M = require('../cloudfunctions/ai/metrics.js');
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
let N = 0, OK = 0;
const ok = (c, m) => { N++; if (c) OK++; console.log((c ? '通过 ' : '失败 ') + m); };
const ALL6 = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
const REP = { boss: ['o-bT'], admin: ['o-a'], keeper: ['o-k'], purchase: ['o-p'], sales: ['o-sA', 'o-sC'], guest: ['o-g'] };
// 金标：钉死单位标签和展示串（代表岗位取该行第一个能看的岗位，种子数据）
const GOLD = {
  stock_tons: ['吨', '98.000'], stock_spot_guest: ['吨', '98.000'], hold_age_days: ['天', '20'], hold_amount_wan: ['万元', '29.400'], hold_perday_yuan: ['元/天', '44.10'],
  guide_price: ['元/吨', '3,190.00'], purchase_price: ['元/吨', '3,087.00'], breakeven_fifo: ['元/吨', '3,009.00'], quote_room: ['元/吨', '391.00'],
  hold_interest: ['元', '135.00'], loss_pnl: ['元', '4,000.00'], credit_limit: ['万元', '500.000'], credit_used: ['万元', '96.600'], cash_left: ['万元', '403.400'],
  biz_sale_tons: ['吨', '102.000'], biz_sale_wan: ['万元', '29.424'], biz_gross_wan: ['万元', '-1.176'], biz_in_tons: ['吨', '0.000'], biz_gross_diff_wan: ['万元', '-1.176'],
  margin_tons: ['吨', '102.000'], margin_sale_wan: ['万元', '29.424'], margin_gross_wan: ['万元', '-1.176'], margin_rate: ['%', '-4.0'], margin_cmp_diff_wan: ['万元', '-1.176'],
  stock_value_wan: ['万元', '29.400'], price_change: ['元/吨', '90.00']
};
const VAL = {'runout_days': '13', 'runout_daily_tons': '7.286', 'price_spread': '103.00', 'arrive_cars': '0', 'arrive_tons': '0.000', 'my_sale_tons': '102.000', 'my_sale_wan': '29.424', 'my_cost_wan': '30.600', 'my_gross_wan': '-1.176', 'mt_sale_occ': '29.424', 'mt_sale_recv': '0.000', 'mt_sale_adj': '29.424', 'mt_buy_occ': '36.600', 'mt_buy_recv': '0.000', 'mt_buy_adj': '36.600', 'mt_freight_occ': '0.000', 'mt_freight_recv': '0.000', 'mt_freight_adj': '0.000', 'mt_diff_wan': '66.024', 'mt_late_invoices': '0'};   // 首次统一跑出来的展示串，已钉死（原为 null＝不核数值，反证「取数加 1」因此不红）
// 问089-6-01 / 089-5-04 新补登的 22 行：单位标签先钉死；展示串写 null＝首次统一跑出来后再钉（本批按令只写不跑，不凭空编数）
[['runout_days', '天'], ['runout_daily_tons', '吨'], ['price_spread', '元/吨'], ['arrive_cars', '车'], ['arrive_tons', '吨'], ['my_sale_tons', '吨'], ['my_sale_wan', '万元'], ['my_cost_wan', '万元'], ['my_gross_wan', '万元']].forEach(x => { GOLD[x[0]] = [x[1], VAL[x[0]]]; });
['sale', 'buy', 'freight'].forEach(k => ['occ', 'recv', 'adj'].forEach(c => { GOLD['mt_' + k + '_' + c] = ['万元', VAL['mt_' + k + '_' + c]]; }));
GOLD.mt_diff_wan = ['万元', VAL.mt_diff_wan]; GOLD.mt_late_invoices = ['车', VAL.mt_late_invoices];
const sample = row => {
  const a = { metric: row.id, spec: 'Φ18×9000', quote: 3400, tons: 10, days: 30, detail: 'full' };   // 问089-6 第六节：默认简要，本演练核口径要详细档
  if (row.rangeNeed) a.range = { from: '2026-09-01', to: '2026-09-20' };
  return a;
};
const meOf = w => S.users.find(u => u._openid === w);
// 直接调原算法并按本行取数（不经 queryMetric）
async function direct(row, who) {
  const me = meOf(who), env = ai._t.envLazy(me);
  if (asst.INTENTS[row.intent].roles.indexOf(me.role) < 0) return null;   // 原工具的岗位闸（toolsFor／runTool 白名单同一份）
  const ks = row.range ? row.range.split(',') : [];
  const A = { spec: 'Φ18×9000', quote: 3400, tons: 10, days: 30, by: '' };
  if (row.rangeNeed) { A[ks[0]] = '2026-09-01'; A[ks[1]] = '2026-09-20'; }
  const ia = row.args(A); Object.keys(ia).forEach(k => { if (ia[k] === undefined || ia[k] === '' || ia[k] === null) delete ia[k]; });
  if (row.intent === 'margin') delete ia.groupBy;
  const r = await asst.answer(me, row.intent, ia, today(), env);
  if (!r || r.refused) return null;
  const v = row.pick(r, A);
  return v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
}
async function qm(row, who) {
  const me = meOf(who), env = ai._t.envLazy(me);
  return asst.answer(me, 'queryMetric', sample(row), today(), env);
}
// 单行全部检查：返回失败说明列表
async function checks(row) {
  const bad = [];
  const U = M.UNITS[row.unit];
  const seen = {};
  for (const role of ALL6) {
    let vis = false, disp = null;
    for (const w of REP[role]) {
      const d = await direct(row, w);
      const q = await qm(row, w);
      const inRow = row.roles.indexOf(role) >= 0;
      if (d !== null) { vis = true; }
      if (inRow && d !== null) {
        if (!(q && q.value === U.round(d) && q.display === U.show(d))) bad.push('数值：' + role + '/' + w + ' query=' + (q && q.display) + ' 原算法=' + (U ? U.show(d) : d));
        if (!(q.caliber && /^\d{4}-\d{2}-\d{2}/.test(q.asOf || '') && q.unit === (U && U.label))) bad.push('字段：' + role + ' 缺口径、截至时间或单位');
        disp = disp || q.display;
      }
      if (!inRow) {
        const j = JSON.stringify(q || {});
        if (q && (q.value !== undefined || q.display !== undefined)) bad.push('隔离：' + role + '/' + w + ' 不该拿到数却有 value');
        if (!(q && (q.refused || q.notFound))) bad.push('隔离：' + role + '/' + w + ' 应拒答或查无');
        if (j.indexOf(row.caliber) >= 0) bad.push('隔离：' + role + ' 回包带了口径原文');
        (seen.canary = seen.canary || []).push(j);
        const nr = (q && q.near) || [];
        if (nr.some(x => M.visible(role).map(y => y.id).indexOf(x.id) < 0)) bad.push('隔离：' + role + ' 的 near 含看不了的指标');
      }
    }
    seen[role] = vis;
    if (vis !== (row.roles.indexOf(role) >= 0)) bad.push('岗位：' + role + ' 原算法' + (vis ? '给得出' : '给不出') + '数，但表里' + (row.roles.indexOf(role) >= 0 ? '登了' : '没登'));
    seen['d_' + role] = disp;
  }
  // 金丝雀：任一不可见岗位的回包都不能出现可见岗位的展示串（长度≥4）
  const first = ALL6.map(r => seen['d_' + r]).filter(Boolean)[0];
  if (first && first.length >= 4 && (seen.canary || []).some(j => j.indexOf(first) >= 0)) bad.push('隔离：不可见岗位回包带了数值 ' + first);
  // 金标
  const g = GOLD[row.id];
  if (g) { if (!(first === g[1] && U && U.label === g[0])) bad.push('金标：展示 ' + first + '／' + (U && U.label) + ' 应为 ' + g[1] + '／' + g[0]); }
  return bad;
}
(async () => {
  seed(S);
  S.users.push({ _id: 'sC', _openid: 'o-sC', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  // ---- 基线：每行全绿 ----
  ok(M.ROWS.length >= 28, '指标表至少 28 行（现 ' + M.ROWS.length + '）');
  const ids = M.ROWS.map(r => r.id);
  ok(ids.length === new Set(ids).size, '指标 id 不重复');
  ok(M.ROWS.every(r => r.id && r.name && r.caliber && r.intent && typeof r.pick === 'function' && typeof r.args === 'function' && M.UNITS[r.unit] && r.roles.length && r.alias), '每行都有 id／名称／口径／调用／取数／单位／岗位／别名');
  ok(M.ROWS.every(r => r.roles.indexOf('wenxi') < 0), '没有行登闻喜库');
  ok(M.ROWS.every(r => (r.dims || []).every(d => ['spec', 'party'].indexOf(d) >= 0) && (!r.dims || r.groups)), '可拆维度只登原算法支持的（spec、party）且有明细取数');
  ok(M.ROWS.filter(r => r.id === 'credit_limit' || r.id === 'credit_used' || r.id === 'cash_left').every(r => r.roles.join() === 'boss,admin,sales'), '额度三行给 boss、admin、业务经理（问736），物采、库管、客户仍没有');
  ok(M.ROWS.filter(r => /^(hold_amount|hold_perday|guide_price|purchase_price|breakeven|quote_room|hold_interest|loss_pnl|inbound_avg|stock_value|margin|biz_)/.test(r.id)).every(r => r.roles.indexOf('keeper') < 0 && r.roles.indexOf('guest') < 0), '成本、毛利、价格类行库管和客户都不在');
  ok(M.ROWS.filter(r => r.id === 'purchase_price').every(r => r.roles.indexOf('sales') >= 0), '业务经理可看入库采购价');
  const base = {};
  for (const row of M.ROWS) { const b = await checks(row); base[row.id] = b; ok(b.length === 0, '基线 ' + row.id + (b.length ? '：' + b.slice(0, 3).join('；') : '')); }
  ok(M.ROWS.filter(r => !GOLD[r.id]).length === 0, '每行都钉了金标' + (M.ROWS.filter(r => !GOLD[r.id]).length ? '（缺 ' + M.ROWS.filter(r => !GOLD[r.id]).map(r => r.id).join('、') + '）' : ''));
  // ---- 新加一行自动覆盖 ----
  const clone = Object.assign({}, M.BY_ID.stock_tons, { id: 'tmp_clone_row', roles: ['guest'] });   // 故意登错岗位
  M.ROWS.push(clone); M.BY_ID[clone.id] = clone;
  const nb = await checks(clone);
  ok(nb.some(x => /岗位：/.test(x)), '新加一行（故意登错岗位）被自动逐行检查抓出');
  M.ROWS.pop(); delete M.BY_ID[clone.id];
  // ---- 撤修反证：每行每类改动必红 ----
  const U0 = M.UNITS;
  for (const row of M.ROWS) {
    const keep = { roles: row.roles, pick: row.pick, unit: row.unit };
    const addRole = ALL6.filter(r => row.roles.indexOf(r) < 0)[0];
    const r1 = []; if (addRole) { row.roles = row.roles.concat([addRole]); r1.push(...(await checks(row))); row.roles = keep.roles; }
    ok(!addRole || r1.length > 0, '反证 ' + row.id + ' 权限加岗位(' + addRole + ')变红');
    row.roles = row.roles.slice(1);
    const r2 = await checks(row); row.roles = keep.roles;
    ok(r2.length > 0, '反证 ' + row.id + ' 权限减岗位变红');
    row.pick = (r, A) => { const v = keep.pick(r, A); return v === null ? v : v + 1; };
    const r3 = await checks(row); row.pick = keep.pick;
    ok(r3.length > 0, '反证 ' + row.id + ' 改口径(取数加 1)变红');
    row.unit = U0[row.unit].decimals === 3 ? 'day' : 'ton';
    const r4 = await checks(row); row.unit = keep.unit;
    ok(r4.length > 0, '反证 ' + row.id + ' 改小数位(换单位)变红');
  }
  // 恢复后再跑一遍确认复原
  ok((await checks(M.BY_ID.stock_tons)).length === 0 && (await checks(M.BY_ID.margin_rate)).length === 0, '反证后表已复原');
  console.log('共 ' + N + ' 项，通过 ' + OK + '，失败 ' + (N - OK));
  process.exit(N === OK ? 0 : 1);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
