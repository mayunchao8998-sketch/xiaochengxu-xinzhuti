// 问088 L421 对账差异成对引原文：同一规格有差异时，把发票行和发货表行一对一摆出来（大的对大的），带原表行号和原文。
// 程序侧拼好，不经 AI，不新增 AI 工具。发货表行号只有新导入的单才有；老单没有行号写 null，页面只写单号。
const MAX = 3;
const t3 = n => Number(n || 0).toFixed(3);
const y2 = n => Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function make(invRefs, shipRefs) {
  const a = (invRefs || []).slice().sort((x, y) => y.qty - x.qty), b = (shipRefs || []).slice().sort((x, y) => y.qty - x.qty);
  const out = [], n = Math.min(MAX, Math.max(a.length, b.length));
  for (let i = 0; i < n; i++) {
    const l = a[i] || null, r = b[i] || null;
    out.push({
      inv: l && { no: l.no, row: l.srcRow, qty: t3(l.qty), inc: y2(l.inc), text: '发票 ' + l.no + (l.srcRow ? ' 第 ' + l.srcRow + ' 行' : '') + '：' + t3(l.qty) + ' 吨 含税 ' + y2(l.inc) + ' 元' },
      ship: r && { no: r.ticketNo, code: r.code, row: r.srcRow, qty: t3(r.qty), inc: y2(r.inc), text: '发货表 ' + (r.ticketNo || r.code) + (r.srcRow ? ' 第 ' + r.srcRow + ' 行' : '') + '：' + t3(r.qty) + ' 吨 含税 ' + y2(r.inc) + ' 元' },
      dQty: t3((l ? l.qty : 0) - (r ? r.qty : 0)), dInc: y2((l ? l.inc : 0) - (r ? r.inc : 0))
    });
  }
  return out;
}
module.exports = { make, MAX };
