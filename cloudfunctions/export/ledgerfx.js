// -*- coding: utf-8 -*-
// 问088 L420：库存台账导出的「在库均价」写成公式，不写死值，财务打开能点格子复核。
// 均价 = ROUND(在库成本 ÷ 有价在库吨, 2)：成本、有价吨是同一行的两格（台账尾部新增「有价在库吨」「在库成本(元)」），公式引用它们；
// 合计行的均价同理引用合计行的两格（两格各自是 SUM）。缓存值照旧写进去（微信内置预览只渲染缓存值）。
// export 与 dailyExportMail 各放一份，两份逐字相同。只加法：库管 noMoney、没有可算均价的行（「待核」「空」）一律不动。
'use strict';
const MIN_W = 0.0005;   // 与台账里「结存 > 0」同一个门槛

function r2(x) { return Math.round((Number(x) + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }   // 两位小数舍入（不用 toFixed）
// ws：已 build 的表；XLSX：调用方的 xlsx 模块（用它的列名换算）
// o：{ avgCol, wCol, costCol }（0 起的列号）；first／last：数据行（1 起的 Excel 行号）；rows：[{ idx, avg, w, cost }]，idx 是 0 起的数据行序号；total：{ row, avg, w, cost } 或 null
function patch(XLSX, ws, o, first, rows, total) {
  const col = c => XLSX.utils.encode_col(c);
  const A = col(o.avgCol), W = col(o.wCol), C = col(o.costCol);
  let n = 0;
  (rows || []).forEach(r => {
    if (!(r.w > MIN_W) || !(r.avg > 0)) return;
    const er = first + r.idx, a = A + er, old = ws[a];
    if (!old || old.t !== 'n') return;   // 不是数字格（待核等）不动
    ws[a] = Object.assign({}, old, { t: 'n', v: old.v, f: 'ROUND(' + C + er + '/' + W + er + ',2)' });
    n++;
  });
  if (total && total.row > 0 && total.w > MIN_W) {
    const tr = total.row, a = A + tr;
    const cell = ws[a] || {};
    const v = r2(total.cost / total.w);
    ws[a] = Object.assign({}, cell, { t: 'n', v: v, f: 'IF(' + W + tr + '>0,ROUND(' + C + tr + '/' + W + tr + ',2),"")' });
    n++;
  }
  return n;
}
module.exports = { patch, MIN_W };
