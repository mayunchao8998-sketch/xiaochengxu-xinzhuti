// 山晋智能体建议·执行结果（22 §8，预览 22-AI贸易执行结果；10-04 待办 T07）：把不传 caseId 的 tradeResults 整表回包变成页面要的一块。
// 纪律：读不到、暂不可用都不当 0；毛利缺金额写「—」；回款阶段本版一律「未知」；业务经理不出金额与成本。
const SHOW = { boss: 'boss', sales: 'mine', purchase: 'mine', keeper: 'mine' };   // 其余岗位（客户、运维、闻喜库）不出这一块

function showKind(role) { return SHOW[role] || ''; }

function cut(n) { const s = String(n); let o = ''; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) o += ','; o += s[i]; } return o; }
// 千分整数 → "186.400"（整数运算，不走浮点）
function milli(n) {
  if (!Number.isSafeInteger(n)) return '—';
  const neg = n < 0, a = Math.abs(n), f = a % 1000;
  return (neg ? '-' : '') + cut(Math.floor(a / 1000)) + '.' + (f < 10 ? '00' : f < 100 ? '0' : '') + f;
}
// 分 → 万元三位小数："+2.866"（1 万元＝1,000,000 分，取千分位四舍五入）
function wan(fen) {
  if (!Number.isSafeInteger(fen)) return '—';
  const t = Math.round(Math.abs(fen) / 1000), s = milli(t);
  return (fen > 0 ? '+' : fen < 0 ? '-' : '') + s;
}

// res：tradeResults 一份回包（{ok,data}／{ok:false}）。返回 { state:'ok'|'unavailable'|'empty', ... }
function boss(res) {
  let tasks = 0, qty = 0, pend = 0, gross = 0, grossNull = false;
  if (!res || !res.ok || !res.data) return { state: 'unavailable' };   // 读不到：不当 0
  if (!res.data.summary || typeof res.data.summary !== 'object') return { state: 'unavailable' };
  const sr = res.data.summary && res.data.summary.results;
  if (!sr) return { state: 'empty' };
  if (sr.unavailable) return { state: 'unavailable' };
  if (!Number.isSafeInteger(sr.tasks) || !Number.isSafeInteger(sr.quantityMilli) || !Number.isSafeInteger(sr.pendingMilli)) return { state: 'unavailable' };
  tasks = sr.tasks; qty = sr.quantityMilli; pend = sr.pendingMilli;
  if (Number.isSafeInteger(sr.grossFen)) gross = sr.grossFen; else grossNull = true;
  return { state: 'ok', rows: [
    [{ k: '任务数（个）', v: String(tasks) }, { k: '数量合计（吨）', v: milli(qty) }, { k: '未出库合计（吨）', v: milli(pend), warm: pend > 0 }],
    [{ k: '毛利合计（万元）', v: grossNull ? '—' : wan(gross) }, { k: '回款阶段', v: '未知', gray: true }] ] };
}

// 标题由回包自带（案例类型名），没有标题的整条不出，不写编号
function mine(res) {
  if (!res || !res.ok || !res.data) return { state: 'unavailable' };   // 读不到：不当「没有」
  if (!Array.isArray(res.data.myResults)) return { state: 'unavailable' };
  const items = [], seen = {};
  for (const x of res.data.myResults) {
    if (!x || typeof x.taskId !== 'string' || seen[x.taskId] || typeof x.title !== 'string' || !x.title) continue;
    seen[x.taskId] = 1;
    if (x.unavailable || !Number.isSafeInteger(x.quantityMilli) || !Number.isSafeInteger(x.pendingMilli)) { items.push({ taskId: x.taskId, title: x.title, unavailable: true }); continue; }
    items.push({ taskId: x.taskId, title: x.title, partial: x.pendingMilli !== 0, grid: [
      { k: '数量（吨）', v: milli(x.quantityMilli) }, { k: '未出库数量（吨）', v: milli(x.pendingMilli), warm: x.pendingMilli > 0 }, { k: '回款阶段', v: '未知', gray: true }] });
  }
  return items.length ? { state: 'ok', items: items } : { state: 'empty' };
}

module.exports = { showKind: showKind, boss: boss, mine: mine, milli: milli, wan: wan };
