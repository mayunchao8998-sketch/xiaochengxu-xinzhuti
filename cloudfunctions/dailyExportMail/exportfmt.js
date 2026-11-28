// 生成文件，禁止手改：正本 shared/exportfmt.js，由 tools/gen_shared.py 生成。正本 sha256 2bb61bf0755537a721d46a2cb4322451c8778f9fec1bf6ee8ac026f41c1283fe
// 导出版式共用（问957）：export 与 dailyExportMail 两份导出里同一处只改一次，以 export 版为准。
// 只给这两个运行时（tools/gen_shared.py 的 ONLY）；XLSX 由调用方传入，本文件不 require 任何包。
function dispW(v) { let w = 0; String(v === undefined || v === null ? '' : v).split('\n').forEach(function (ln) { let x = 0; for (const ch of ln) x += /[\u0000-ÿ]/.test(ch) ? 1 : 2; if (x > w) w = x; }); return w; }
// 列头 → 数字格式：先判钱（「元/吨」里也有吨），万元 3 位，吨 3 位，件数整数
function fmtOf(h) {
  if (/万元/.test(h)) return '#,##0.000';
  if (/金额|单价|价差|价格|差价|元|货款|额度|余额|成本|毛利|厂价|净价|指导价|进价|售价/.test(h)) return '#,##0.00';
  if (/吨|重量|数量|^(期初|期末)?结存$|^本期(入库|出库)$/.test(h)) return '#,##0.000';
  if (/件数|序号|张数|单数|凭证张/.test(h)) return '0';
  return null;
}
function decorate(XLSX, ws, opt) {
  opt = opt || {};
  const hr = opt.hr === undefined ? 3 : opt.hr;
  const ref = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
  if (!ref) return ws;
  const maxW = opt.maxW || 40;
  const heads = {};
  for (let c = ref.s.c; c <= ref.e.c; c++) { const h = ws[XLSX.utils.encode_cell({ r: hr, c: c })]; heads[c] = h ? String(h.v === undefined ? '' : h.v) : ''; }
  const merged = {};
  (ws['!merges'] || []).forEach(function (m) { if (m.s.r === m.e.r && m.e.c > m.s.c) merged[m.s.r] = true; });
  const widths = {};
  for (let r = ref.s.r; r <= ref.e.r; r++) {
    for (let c = ref.s.c; c <= ref.e.c; c++) {
      const a = XLSX.utils.encode_cell({ r: r, c: c });
      const cell = ws[a];
      if (!cell) continue;
      const st = Object.assign({}, cell.s || {});
      if (r === hr) {
        st.font = Object.assign({ bold: true }, st.font || {}, { bold: true });
        st.alignment = Object.assign({ horizontal: 'center', vertical: 'center', wrapText: true }, st.alignment || {});
        if (!st.fill) st.fill = { patternType: 'solid', fgColor: { rgb: 'EFEAE0' } };
      } else if (r > hr) {
        if (cell.t === 'n') {
          const z = fmtOf(heads[c] || '');
          if (z && !cell.z) cell.z = z;
          st.alignment = Object.assign({ vertical: 'center' }, st.alignment || {}, { horizontal: 'right' });
        } else {
          st.alignment = Object.assign({ vertical: 'center', wrapText: true }, st.alignment || {});
        }
      } else if (r === 0 && !st.font) {
        st.font = { bold: true, sz: 14 };
      }
      cell.s = st;
      if (r >= hr && !merged[r]) widths[c] = Math.max(widths[c] || 0, dispW(cell.v));
    }
  }
  if (opt.fit !== false) {
    ws['!cols'] = ws['!cols'] || [];
    for (let c = ref.s.c; c <= ref.e.c; c++) {
      const w = Math.min(maxW, Math.max(8, (widths[c] || 0) + 2));
      ws['!cols'][c] = { wch: w };
    }
  }
  ws['!freezeRows'] = hr + 1;   // 记号：落盘时由 withFreeze 写成真正的冻结窗格（xlsx-js-style 自己不写）
  return ws;
}
// 提货申请单／到货通知单的重量格（第 7 列）统一 0.000
function weightFmt(XLSX, ws, aoa) {
  aoa.forEach(function (row, ri) { const a = XLSX.utils.encode_cell({ r: ri, c: 6 }); if (ws[a] && ws[a].t === 'n') ws[a].z = '0.000'; });
}
// 流水表「结算状态」列：出库单看销售结算（saleSettleStatus），不看进货侧行 settled——否则已结算的出库永远印「未结算」；
// 入库按这一行判（问1203-11：集采、本部入库行与自营同样出结算状态，不再留空）。est＝这一行按指导价暂估
function flowSettleText(o, it, est) {
  if (o.mode === 'out') return o.saleSettleStatus === 'settled' ? '已结算' : '未结算';
  return it.settled === true ? '已结算' : (est ? '未结算(暂估)' : '未结算');
}
module.exports = { dispW, fmtOf, decorate, weightFmt, flowSettleText };
