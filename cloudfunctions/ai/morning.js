// 问197-10：晨会总览的程序直答（纯函数；取数走调用方的 runTool，白名单、岗位权限、隔离闸一概不在这里绕）。
// 口径：数字全部来自各工具自己返回的 text（FIFO 毛利、山晋自营先款后货不做应收类——集采、本部有账期应收，各按本账工具结果说、出库口径都已在工具里）；
//       本模块不自己算数、不补数，工具被拒／报错／空的那一项整项省掉，不写「暂无」凑格子。
// 版面：每项「标签在上、工具给出的数字行在下」，不用「·」串数字。界面渲染不变，仍是一条普通回答。
'use strict';

// 每个岗位的取数清单（顺序即版面顺序）。没有清单的岗位（客户等）返回 null，走原流程。
const PLAN = {
  boss:     [['待我审批', 'getApprovals'], ['毛利（FIFO）', 'getMargin'], ['库存', 'getStock'], ['未开票', 'getUnbilled'], ['在途到货', 'getArrivals']],
  admin:    [['待我审批', 'getApprovals'], ['毛利（FIFO）', 'getMargin'], ['库存', 'getStock'], ['未开票', 'getUnbilled'], ['在途到货', 'getArrivals']],
  sales:    [['我的销量', 'getMySales'], ['我的待办单据', 'getDocStatus'], ['未开票', 'getUnbilled'], ['库存', 'getStock']],
  purchase: [['在途到货', 'getArrivals'], ['库存', 'getStock'], ['撑几天', 'getRunout'], ['建龙库存', 'getMillStock']],
  keeper:   [['在途到货', 'getArrivals'], ['库存', 'getStock']]
};
const ASK = /晨会|早会|早上.{0,3}(情况|总览|汇报)|今天.{0,3}(总览|概况|情况怎么样)|(总览|概况)一下/;

function wants(q) { const s = String(q == null ? '' : q).trim(); return s.length > 0 && s.length <= 20 && ASK.test(s); }

// allowed：本岗位工具名单；只保留在名单内的项。
function plan(role, allowed) {
  const p = PLAN[role];
  if (!p) return null;
  const ok = Array.isArray(allowed) ? p.filter(x => allowed.indexOf(x[1]) >= 0) : p;
  return ok.length ? ok : null;
}

function usable(r) {
  return !!(r && typeof r === 'object' && !r.error && !r.denied && !r.refused && !r.retry && !r.ask && !r.draft && typeof r.text === 'string' && r.text.trim());
}

// 数格：从工具返回的表里取「标签在上、数字在下」的格子（给前端排列对齐用；不自己算数、不补数）。
//   取一行：表只有一行就用它；多行时只认带「合计／总计／全部」的那一行，找不到就不出数格（宁缺勿造）。
//   只收数字格（数字串或整数）；标签用表头原字（单位已在表头里的不改、不补）；最多 6 格，每行最多 3 列。
const fmt239 = require('./fmt239');
const NUMV = /^-?[\d,]+(\.\d+)?$/;
function cellsOf(r, itemLabel) {
  const t = r && Array.isArray(r.table) ? r.table.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
  let row = null;
  if (t.length === 1) row = t[0];
  else if (t.length > 1) row = t.find(x => Object.keys(x).some(k => /^(合计|总计|全部)$/.test(String(x[k]).trim()))) || null;
  if (!row) return { cols: 0, cells: [] };
  const cells = [];
  Object.keys(row).forEach(k => {
    const v = row[k];
    let sv = typeof v === 'number' ? (isFinite(v) ? String(v) : '') : (typeof v === 'string' ? v.trim() : '');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(sv) && fmt239.kindOf(k)) sv = sv.replace(/,/g, '');   // 问233-4：已带千分位的字符串，表头有单位就按单位重排；无单位的原样
    if (/^-?\d+(\.\d+)?$/.test(sv)) { const kd = fmt239.kindOf(k); if (kd === 'yuan') sv = fmt239.yuan(sv); else if (kd === 'wan' || kd === 'ton') sv = fmt239.fix3(sv); }   // 带小数的数不再丢；按表头单位统一格式（元 2 位＋千分位，吨、万元 3 位）
    if (/^-?\d+(\.0+)?$/.test(sv) && !fmt239.kindOf(k)) { const iv = parseInt(sv, 10); sv = (iv < 0 ? '-' : '') + String(Math.abs(iv)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }   // 问395：张、笔、单、车等计数不带小数、满千加千分位
    if (sv && NUMV.test(sv) && cells.length < 6) cells.push({ label: /^(吨|万元|元|单|车|笔|张|天)$/.test(String(k)) && itemLabel ? itemLabel + '（' + k + '）' : String(k), value: sv });   // 表头只有单位时，标签补上项名，单位留在括号里
  });
  return { cols: Math.min(cells.length, 3), cells: cells };
}

// results：{ 工具名: runTool 返回值 }；isEmpty(result)＝调用方给的空结果判断（主流程传 assistant.allEmptyOuts 同口径）。返回 { text, shown:[工具名], dropped:[工具名] }；全无可用项返回 null 让调用方回落原流程。
function compose(role, allowed, results, isEmpty) {
  const p = plan(role, allowed);
  if (!p) return null;
  const shown = [], dropped = [], blocks = [], items = [];
  p.forEach(x => {
    const r = results && results[x[1]];
    if (usable(r) && !(typeof isEmpty === 'function' && isEmpty(r))) {   // 空结果（没有数据、要追问参数）整项省，不写「暂无」
      const tx = String(r.text).trim().replace(/ · /g, '  '), cc = cellsOf(r, x[0]);
      shown.push(x[1]); blocks.push(x[0] + '\n' + tx);
      items.push({ label: x[0], tool: x[1], text: tx, cols: cc.cols, cells: cc.cells });
    } else dropped.push(x[1]);
  });
  return shown.length ? { text: blocks.join('\n\n'), shown: shown, dropped: dropped, items: items } : null;
}

module.exports = { wants: wants, plan: plan, compose: compose, usable: usable, cellsOf: cellsOf, PLAN: PLAN };
