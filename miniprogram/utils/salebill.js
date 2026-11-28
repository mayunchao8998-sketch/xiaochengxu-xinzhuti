// 开销售结算单：提货页（planexport）和详情页（detail）共用的那几段（2026-09-23 待办 3.3，规格-统一详情页模板 §四-5「做完留在本页」）。
// 原来只在提货页：详情页主按钮「开销售结算单」要跳过去开，开完人不在这单上了。现在详情页就地开，
// 两处的确认文案、开单后提醒、导出分派只许这一份——两边各写一份早晚分叉（salebillpdf.js 同一条理由）。
// ★ 只搬不改：文案、顺序（先定账再出纸）与提货页 2026-09-09 以来的逐字相同。
const { exportXls } = require('./xls.js');
const { makeSaleBillPdf } = require('./salebillpdf.js');

function money(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// 'fin' 以前被折成 'xlsx'，「出库单·给财务」那个按钮导出的其实是给客户的销售结算单（2026-09-02 通篇查抓到）
function normFmt(f0) {
  const f = String(f0 || '');
  return f === 'pdf' ? 'pdf' : (f === 'jt' ? 'jt' : (f === 'fin' ? 'fin' : 'xlsx'));
}

// 合计与「改过没有」：rows 每行 { wText, pText, wChg, pChg }，就地写 amtText
// 2026-09-24 定价技术修正 3（Y04 / Y03）：合计「每行先到分（正本 r2）、再相加」——和服务端落库 totalsOf 同一算法（原来先加后舍，差 1 分）
// 2026-10-03 清单 206（审核 205 核后必改②）：合并行带 srcW（合并前各原行吨数），先按服务端 spreadBySpec 同一算法把本行吨数摊回各原行，
//   各原行 r2(吨×单价) 到分、再整数分相加——和服务端开单落库（每原行 saleAmount＝r2(w×p)、totalSale 逐行相加）同一个数；没有 srcW 按一行算
function spreadW(total, ws) {
  const base = ws.reduce(function (a, x) { return a + Number(x || 0); }, 0), out = [];
  let acc = 0;
  ws.forEach(function (x, i) {
    let v;
    if (i === ws.length - 1) v = Number((total - acc).toFixed(3));
    else { v = Number((total * (base > 0 ? Number(x || 0) / base : 1 / ws.length)).toFixed(3)); acc = Number((acc + v).toFixed(3)); }
    out.push(v);
  });
  return out;
}
function calc(rows) {
  const r2 = require('./price.js').r2, CENTS = require('./cents.js');
  let w = 0;
  const all = [];
  rows.forEach(function (r) {
    const rw = Number((Number(r.wText) || 0).toFixed(3)), rp = r2(Number(r.pText) || 0);
    const parts = Array.isArray(r.srcW) && r.srcW.length > 1 ? spreadW(rw, r.srcW) : [rw];
    const cs = parts.map(function (x) { return CENTS.toCents(r2(x * rp)); });
    const c = CENTS.sumCents(cs);
    r.amtText = Number.isSafeInteger(c) ? money((c / 100).toFixed(2)) : '';
    w += Number(r.wText) || 0; all.push(c);
  });
  const t = CENTS.sumCents(all);
  return { rows: rows, saleW: w.toFixed(3), saleAmt: Number.isSafeInteger(t) ? money((t / 100).toFixed(2)) : '',
           saleChg: rows.some(function (r) { return r.wChg || r.pChg; }) };
}

// 空行检查：返回还没填的行数
function badCount(rows) {
  return rows.filter(function (r) { return !(Number(r.wText) > 0) || !(Number(r.pText) > 0); }).length;
}

// 确认弹窗正文
function confirmText(rows, saleW, saleAmt) {
  const wFix = rows.filter(function (r) { return r.wChg; })
    .map(function (r) { return r.disp + ' ' + r.planW.toFixed(3) + ' → ' + Number(r.wText).toFixed(3); });
  const pFix = rows.filter(function (r) { return r.pChg; })
    .map(function (r) { return r.disp + ' ' + r.planP + ' → ' + Number(r.pText); });
  return '合计 ' + saleW + ' 吨\n' + saleAmt + ' 元\n'
    + (wFix.length ? '吨数按实发订正：' + wFix.join('、') + '\n' : '')
    + (pFix.length ? '单价调整：' + pFix.join('、') + '\n' : '')
    + '开出即正式结算：销售额定案、不再是暂估'
    + (wFix.length ? '，库房出库单吨数和库存结存一并订正' : '') + '。开出即闭环，不能撤销、不能再改。';
}

function payload(orderId, rows) {
  return { id: orderId, rows: rows.map(function (r) { return { spec: r.spec, weight: Number(r.wText), price: Number(r.pText) }; }) };
}

// 开单成功之后的两条提醒（回款、吨数订正要重导提货申请单）
function afterIssue(res, modal) {
  const hint = res && Number(res.recvHint || 0);
  if (hint > 0) {
    setTimeout(function () {
      modal({
        title: '这笔钱收到了吗',
        content: '结算价比出库报价高 ' + hint.toFixed(2) + ' 元，而本单记的是「已回款」。\n'
               + '这部分要是还没收，请到单据详情把回款状态改成未回款，让它进应收。',
        showCancel: false, confirmText: '知道了'
      });
    }, 1200);
  }
  if (res && res.wFix && res.wFix.length) {
    // 吨数动了，之前导出的提货申请单上还是旧数——得提醒重导，否则库房照旧数备货
    setTimeout(function () {
      modal({
        title: '提货申请单要重导',
        content: '吨数订正了：' + res.wFix.join('、') + '\n之前导出的提货申请单上还是旧吨数，重导一份给库房。',
        showCancel: false, confirmText: '知道了'
      });
    }, hint > 0 ? 2400 : 1200);
  }
}

// 按格式出纸（页面上要有 <canvas type="2d" id="billCv">，PDF 靠它画）
function exportAs(fmt, orderId, page) {
  if (fmt === 'pdf') return makeSaleBillPdf(page, orderId);
  // 建投格式出库单：开单定案之后才有得导，跟销售结算单同一批数
  if (fmt === 'jt') return exportXls({ type: 'jtoutbill', orderId: orderId });
  // 财务对账表：同一张版式、价格换成入库价，给财务对成本用，别发给客户
  if (fmt === 'fin') {
    // 2026-10-04 用户定第 2 条：分公司 / 科室领导不导财务对账表（服务端 export 同样拒）
    let ub = false;
    try { ub = !!require('./orgunits.js').scopeTag(require('./user.js').peekMe()); } catch (e) { ub = true; }
    if (ub) return Promise.resolve();
    return exportXls({ type: 'finrecon', orderId: orderId });
  }
  return exportXls({ type: 'salebill', orderId: orderId });
}

module.exports = { money: money, normFmt: normFmt, calc: calc, spreadW: spreadW, badCount: badCount, confirmText: confirmText,
  payload: payload, afterIssue: afterIssue, exportAs: exportAs };
