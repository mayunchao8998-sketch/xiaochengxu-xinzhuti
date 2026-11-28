// 生成文件，禁止手改：正本 shared/wbmismatch.js，由 tools/gen_shared.py 生成。正本 sha256 b3e96bcb60a5cb86bf30c268b564f61741bdd346029f2785171bcac40a5f776e
// 「与计划不符」的读取侧判定（问140，2026-10-25）。用户 10-25 说库房填的数对、显示却报错，盘螺进出库允许有误差。
// 口径：盘螺按过磅吨数为准，只差吨数不算不符；螺纹等按件的规格，件数不一致照旧算不符。
// 库房上传那一段冻结不动，仍会把盘螺吨差记成 mismatch:true；所有读取方统一过本文件，不各自手写判定。
// 用法：
//   realDiffs(actualRows, planRows, wording) → [{ spec, plan, act, text }]，只含按件规格的件数差；盘螺行（cat 为盘螺或规格含「盘螺」）一概不比
//   orderBillMismatch(order, bill)   → 出库单某一车的库房凭证是否有真不符（bill.mismatch 不是 true 一律 false）
//   orderHasRealMismatch(order)      → 出库单当前有效的库房凭证里有没有真不符
//   jobRealMismatch(job)             → { mismatch, text } 客户存货单；读不出可比的两头（没有现场行或申请行）时沿用库里的 mismatch，不放宽
//   normJob(job)                     → 客户存货单：库里 mismatch 是真不符就原样返回，只差盘螺吨就返回 mismatch:false、mismatchText:'' 的浅拷贝
function isCoilRow(r) { return !!r && (r.cat ? String(r.cat) === '盘螺' : String(r.spec || '').indexOf('盘螺') >= 0); }
function pcs(n) { return Math.max(0, Math.round(Number(n) || 0)); }

function realDiffs(actualRows, planRows, wording) {
  const job = wording === 'job';
  const act = {}, has = {}, plan = {}, order = [];
  (Array.isArray(actualRows) ? actualRows : []).forEach(function (r) {
    if (!r || isCoilRow(r)) return;
    const sp = String(r.spec || '');
    act[sp] = (act[sp] || 0) + pcs(r.pieces); has[sp] = true;
  });
  (Array.isArray(planRows) ? planRows : []).forEach(function (r) {
    if (!r || isCoilRow(r)) return;
    const sp = String(r.spec || '');
    if (plan[sp] === undefined) { plan[sp] = 0; order.push(sp); }
    plan[sp] += pcs(r.pieces);
  });
  const out = [];
  order.forEach(function (sp) {
    const a = has[sp] ? act[sp] : 0, p = plan[sp];
    if (a === p) return;
    out.push({ spec: sp, plan: p, act: a, text: job ? sp + ' 申请 ' + p + ' 件 → 现场 ' + a + ' 件' : sp + ' 计划 ' + p + ' 件→实发 ' + a + ' 件' });
  });
  return out;
}

// 这一车的计划行：出库单 items 里车牌含这辆车的；一行都没匹配上就用全部行（同 api wxTruckRows）。件数取第一次折算前留下的 planPieces
function planRowsOf(order, truck) {
  const items = (order && Array.isArray(order.items)) ? order.items : [];
  const t = String(truck || '').toUpperCase().replace(/\s+/g, '');
  const mine = t ? items.filter(function (it) { return it && String(it.truck || '').toUpperCase().replace(/\s+/g, '').indexOf(t) >= 0; }) : [];
  return (mine.length ? mine : items).map(function (it) {
    return { spec: String(it.spec || ''), cat: it.cat, pieces: it.planPieces !== undefined ? it.planPieces : it.pieces };
  });
}

function orderBillMismatch(order, bill) {
  if (!bill || bill.mismatch !== true) return false;
  const plan = planRowsOf(order, bill.truck);
  if (!plan.length || !Array.isArray(bill.rows) || !bill.rows.length) return true;
  return realDiffs(bill.rows, plan, 'bill').length > 0;
}

function orderHasRealMismatch(order) {
  const bills = (order && Array.isArray(order.wenxiBills)) ? order.wenxiBills : [];
  return bills.some(function (b) { return b && !b.superseded && !b.voided && orderBillMismatch(order, b); });
}

function curBill(bills) { return (Array.isArray(bills) ? bills : []).filter(function (x) { return x && !x.superseded && !x.voided; }).pop() || null; }

function jobRealMismatch(job) {
  if (!job || job.mismatch !== true) return { mismatch: false, text: '' };
  const wb = curBill(job.wenxiBills);
  const actual = wb && Array.isArray(wb.rows) && wb.rows.length ? wb.rows : null;
  const plan = Array.isArray(job.rows) && job.rows.length ? job.rows : null;
  if (!actual || !plan) return { mismatch: true, text: String(job.mismatchText || '') };
  const d = realDiffs(actual, plan, 'job');
  return { mismatch: d.length > 0, text: d.map(function (x) { return x.text; }).join('；') };
}

function normJob(job) {
  if (!job || job.mismatch !== true) return job;
  const r = jobRealMismatch(job);
  if (r.mismatch && r.text === String(job.mismatchText || '')) return job;
  return Object.assign({}, job, { mismatch: r.mismatch, mismatchText: r.mismatch ? r.text : '' });
}

module.exports = { isCoilRow: isCoilRow, realDiffs: realDiffs, planRowsOf: planRowsOf, orderBillMismatch: orderBillMismatch, orderHasRealMismatch: orderHasRealMismatch, jobRealMismatch: jobRealMismatch, normJob: normJob };
