// 问906：进项发票核销页的状态只认后端的 state，文案和按钮都从这里出（两页一份，不各算各的）。
// 对账态（invoiceParse 的 result.state）：balanced 全对上／partial 部分对上／unbalanced 对不平／unobtainable 有数取不到
// 核销态（invoiceApply 的 state）：applied 已核销／partial 只核了对上的／already 早已核销过／nothing 没匹配到／failed 有写失败
const { money } = require('./fmt.js');
function stateOf(rec, noSettle) {
  if (noSettle) return 'nosettle';
  if (rec && rec.state) return rec.state;
  const c = (rec && rec.checks) || {}, t = (rec && rec.totals) || {};   // 旧后端没有 state：照老规则只认全对上
  const ok = c.invoiceNoMatch !== false && Math.abs(c.lineVsMeta || 0) < 0.02 && Math.abs(c.lineTaxVsMeta || 0) < 0.02 && Math.abs(c.metaVsHandover || 0) < 0.02 && Math.abs(t.dInc || 0) < 0.02 && !(rec && rec.diffCount);
  return ok ? 'balanced' : 'unbalanced';
}
function headline(state, rec) {
  const n = (rec && rec.diffCount) || 0, k = (rec && rec.okCount) || 0;
  if (state === 'balanced') return '发票与结算一致';
  if (state === 'nosettle') return '该区间还没有结算记录，暂不能对账';
  if (state === 'partial') return k + ' 个规格对上，' + n + ' 个规格对不上';
  if (state === 'unobtainable') return '有数取不到，不能核销';
  if (rec && rec.checks && rec.checks.invoiceNoMatch === false) return '两张表不是同一批发票';
  return '存在差异，请核对';
}
function missingList(rec) {   // 取不到的数：点名发票号和缺的列
  return ((rec && rec.missing) || []).slice(0, 6).map(m => ({ no: m.invoiceNo, col: m.column }));
}
function appliedView(res) {   // 核销结果卡：标题、红绿、数格都由 state 定
  const a = Object.assign({ cars: 0, items: 0, amount: 0 }, res.applied || {});
  const st = res.state || a.state || (a.cars > 0 ? 'applied' : 'nothing');
  const fc = Number(a.failedCars || (a.failed && a.failed.cars) || 0), hs = Number(a.heldSpecs || 0), al = Number(a.alreadyCars || 0);
  const cells = [];
  if (st === 'already') cells.push({ k: '早已核销（张）', v: String(al) }, { k: '含税（元）', v: money(Math.abs(Number(a.alreadyAmount) || 0)) });
  else if (st !== 'nothing') cells.push({ k: '本次核销（张）', v: String(a.cars) }, { k: '含税（元）', v: money(Math.abs(Number(a.amount) || 0)) });
  if (fc) cells.push({ k: '写失败（张）', v: String(fc) });
  if (hs) cells.push({ k: '未核销规格（项）', v: String(hs) });
  if (a.ambiguous > 0) cells.push({ k: '跨多张票待认领（项）', v: String(a.ambiguous) });
  if (al && st !== 'already') cells.push({ k: '之前已核销（张）', v: String(al) });
  const title = { applied: '已对账并核销', partial: '已核销对上的部分', already: '这批已核销过', nothing: '未匹配到任何采购单', failed: '有单没写进去' }[st] || '已对账并核销';
  const fails = ((a.failed && a.failed.list) || []).slice(0, 5).map(x => x.no + '（' + x.reason + '）');
  return { state: st, title: title, bad: st === 'nothing' || st === 'failed', cells: cells, fails: fails, cars: a.cars, canUndo: a.cars > 0 || al > 0, nothing: st === 'nothing' };
}
module.exports = { stateOf, headline, missingList, appliedView };
