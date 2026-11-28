// d1830 · 2026-10-15：收发存报表换新样表（用户：「收发存报表的格式改成这个，这个是样表，内容还是按照原来既定的填写」）
// 桩数据导出一份，逐项对样表（lab/_ref/收发存报表-样表-20261015.xlsx，用户给的原件冻结副本）：
// 20 列 A–T、表头区合并、第 4 行表头逐字、列宽、行高、字体边框、每列对应字段、合计公式、空期间不出坏公式、库管不见钱。
// 样表之外只有第 21 列 U「装订状态」（2026-10-10 用户令，d1170～d1174 管它）。
const C = require('./d117x_common'); const ok = C.mkOk();
const XLSX = C.XLSX, path = C.path, fs = C.fs;
const TPLP = path.join(__dirname, '_ref', '收发存报表-样表-20261015.xlsx');
const OUT = process.env.D1830_OUT;   // 给人看的成品落点（可选）
(async () => {
  console.log('\n【d1830】收发存新样表');
  const tw = XLSX.readFile(TPLP, { cellStyles: true, bookFiles: true });
  const tpl = tw.Sheets[tw.SheetNames[0]];
  const A = (r, c) => XLSX.utils.encode_cell({ r: r, c: c });
  const v = (w, a) => (w[a] && w[a].v !== undefined ? w[a].v : '');
  C.seed();
  const { r, ws, buf } = await C.gen('o-b', '2026-09-01', '2026-09-30');
  ok(r.ok, '公司领导导出成功');
  if (OUT) fs.writeFileSync(OUT, buf);
  const calc = C.load('cloudfunctions/export/index.js')._t.sfcRows(C.S.orders, require('../miniprogram/utils/price.js').expandPrices(C.S.prices), '2026-09-01', '2026-09-30');

  // ① 20 列、表头区
  const refCols = ws['!ref'].split(':')[1].replace(/\d+/g, '');
  ok(refCols === 'U', '范围末列 U＝样表 20 列 A–T + 样表之外的装订状态：' + ws['!ref']);
  ok(Array.from({ length: 20 }, (_x, c) => c).every(c => ws[A(3, c)] && ws[A(3, c)].v === v(tpl, A(3, c)) && v(tpl, A(3, c)) !== ''), '第 4 行 A–T 表头 20 格逐字等于样表');
  ok(['B2', 'I2', 'M2', 'Q2'].every(a => ws[a].v === tpl[a].v) && ws.A2.v === '', '第 2 行：B2 期初库存、I2 入库、M2 出库、Q2 期末库存；A2 空（没有「填报单位」）');
  ok(!Object.keys(ws).some(k => k[0] !== '!' && ws[k].v === '填报单位：'), '没有「填报单位」格');
  const mg = w => (w['!merges'] || []).map(m => XLSX.utils.encode_range(m)).filter(x => !/^A5\d|^A\d{2,}:/.test(x) || true).sort();
  const head = w => mg(w).filter(x => /^[A-T][123]:/.test(x));
  ok(JSON.stringify(head(ws)) === JSON.stringify(head(tpl)) && head(ws).join(',') === 'A1:T1,A2:A3,B2:H3,I2:L3,M2:P3,Q2:T3'.split(',').sort().join(','), '表头区合并＝样表：' + head(ws).join(' '));
  const t = String(ws.A1.v), t0 = String(tpl.A1.v);
  ok(t.replace(/日期：.*$/, '') === t0.replace(/日期：.*$/, '') && /日期：2026年9月30日$/.test(t), '标题（含空格排版）与样表一致，日期取结束日');
  const dws = C.load('cloudfunctions/export/index.js')._t.sheetSfc(calc, '2026-09-01', '2026-09-30');   // 样式看生成对象本身（读回的 xlsx 不带样式）
  ok(dws.A1.s.border === undefined, '标题行无边框（样表第 1 行无边框）');

  // ② 列宽、行高、字体边框
  const rt = XLSX.read(buf, { cellStyles: true });
  const rw = rt.Sheets[rt.SheetNames[0]];
  ok(Array.from({ length: 20 }, (_x, c) => c).every(c => rw['!cols'][c] && Math.abs(rw['!cols'][c].width - tpl['!cols'][c].width) < 0.2), '列宽 A–T 与样表一致（Excel 宽度单位，误差 < 0.2）：' + rw['!cols'].slice(0, 20).map(c => c.width.toFixed(1)).join(' '));
  ok(rw['!rows'][0].hpt === 32 && [1, 2, 3, 5, 6, 7].every(i => rw['!rows'][i].hpt === 21) && rw['!rows'][4].hpt === 32 && tpl['!rows'][0].hpt === 32 && tpl['!rows'][4].hpt === 21, '行高：标题 32、其余 21（同样表）；出库日期是「起 至 止」区间的行换两行显示，行高 32');
  const sty = tw.files['xl/styles.xml'].content.toString();
  ok(/<font><sz val="12"\/>[^]*?<name val="宋体"\/>/.test(sty) && /<border><left style="thin">/.test(sty), '样表基准：宋体 12、细线边框（读样表 styles.xml 核实）');
  const bd = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  const fine = a => dws[a].s.font.name === '宋体' && dws[a].s.font.sz === 12 && !dws[a].s.font.bold && JSON.stringify(dws[a].s.border) === JSON.stringify(bd) && dws[a].s.alignment.horizontal === 'center' && !dws[a].s.numFmt;
  ok(['A4', 'T4', 'B2', 'A5', 'F5', 'T5'].every(fine) && dws.A1.s.font.sz === 12 && !dws.A1.s.font.bold, '表头、数据格：宋体 12 不加粗、居中、四边细线、数字格式 General；标题同为 12');

  // ③ 每列对应字段（calc.rows 逐行逐列）
  const dr = calc.rows;
  const f2 = (x) => (x === undefined ? '' : x);
  const col = (x) => [x.cat, x.grade, x.spec, x.unit,
    x.openW > 0 ? x.openDate : '', f2(x.openW), f2(x.openP), f2(x.openAmt),
    f2(x.inDate), f2(x.inW), f2(x.inP), f2(x.inAmt),
    f2(x.outDate), f2(x.outW), f2(x.outP), f2(x.outAmt),
    x.closeW > 0 ? '2026-09-30' : '', f2(x.closeW), f2(x.closeP), f2(x.closeAmt)];
  ok(dr.length === 3, '桩数据 3 车（期初有量 / 本期入库有出库 / 本期入库无出库）');
  const mism = [];
  dr.forEach((x, i) => col(x).forEach((e, c) => { if (v(ws, A(4 + i, c)) !== e) mism.push(A(4 + i, c) + ' 期望 ' + JSON.stringify(e) + ' 得 ' + JSON.stringify(v(ws, A(4 + i, c)))); }));
  ok(mism.length === 0, '20 列每格对应既定字段（A–D 品规、E 期初入库日期、F–H 期初、I–L 入库、M 出库日期区间、N–P 出库、Q 期末日期、R–T 期末）' + (mism.length ? '：' + mism.slice(0, 4).join('；') : ''));
  ok(dws.M5.s.alignment.wrapText === true && !dws.M6.s.alignment.wrapText, '出库日期区间格自动换行（比样表 M 列宽），单日不换')
  ok(v(ws, 'E5') === '2026-08-05' && v(ws, 'I5') === '' && v(ws, 'M5') === '2026-09-10 至 2026-09-29' && v(ws, 'Q5') === '2026-09-30', '期初行：E 有入库日期、I 空、M 出库区间、Q 期末日');
  ok(v(ws, 'E6') === '' && v(ws, 'I6') === '2026-09-02' && v(ws, 'M6') === '2026-09-20', '本期入库行：E 空、I 入库日期、M 出库日期');
  ok(v(ws, 'M7') === '' && v(ws, 'N7') === '' && v(ws, 'Q7') === '2026-09-30' && v(ws, 'R7') === 10, '没出库的行：M、N、O、P 空；期末有量，Q 填截止日');
  ok(v(ws, 'U5') !== '' && ws.U4.v === '装订状态', '样表之外 U 列：装订状态仍在（d1170～d1174 管）');

  // ④ 合计行
  ok(v(ws, 'A8') === '合计', '合计行在数据行之后，A 列「合计」');
  const sm = { F: 5, H: 7, J: 9, L: 11, N: 13, P: 15, R: 17, T: 19 };
  ok(Object.keys(sm).every(k => ws[k + '8'].f === 'SUM(' + k + '5:' + k + '7)'), '合计 F/H/J/L/N/P/R/T 都是 SUM(x5:x7)');
  ok(Object.keys(sm).every(k => Math.abs(ws[k + '8'].v - dr.reduce((a, x) => a + (x[{ F: 'openW', H: 'openAmt', J: 'inW', L: 'inAmt', N: 'outW', P: 'outAmt', R: 'closeW', T: 'closeAmt' }[k]] || 0), 0)) < 0.0051), '合计缓存值＝各行相加');
  ok(['G', 'K', 'O', 'S', 'E', 'I', 'M', 'Q'].every(k => !ws[k + '8'].f && ws[k + '8'].v === ''), '单价、日期列合计格留空');
  // 表尾注释行合并 A:T
  const lastR = Number(ws['!ref'].split(':')[1].replace(/\D/g, ''));
  ok(lastR >= 9 && ws['!merges'].some(m => m.s.r === lastR - 1 && m.s.c === 0 && m.e.c === 19), '表尾注释行合并 A:T（最后一行 ' + lastR + '）');

  // ⑤ 库管不见钱、吨数照印
  C.seed();
  const k = await C.gen('o-k', '2026-09-01', '2026-09-30');
  const moneyCols = [6, 7, 10, 11, 14, 15, 18, 19];
  ok(k.r.ok && [4, 5, 6].every(rr => moneyCols.every(c => v(k.ws, A(rr, c)) === '')) && v(k.ws, 'F5') === 30 && v(k.ws, 'R5') === 10, '库管：单价／金额格全空，吨数照印');
  ok(['H8', 'L8', 'P8', 'T8'].every(a => v(k.ws, a) === '') && k.ws.F8.f === 'SUM(F5:F7)', '库管：金额合计空，吨数合计仍是 SUM');
  ok(Object.keys(k.ws).filter(x => x[0] !== '!').every(x => !/^(G|K|O|S)\d+$/.test(x) || /^[A-Z]4$/.test(x) || k.ws[x].v === ''), '库管：单价列没有任何数');

  // ⑥ 空期间：不出坏公式
  const { sheetSfc } = C.load('cloudfunctions/export/index.js')._t;
  const e = sheetSfc({ rows: [], est: [], over: {}, pend: {}, issues: [] }, '2026-01-01', '2026-01-31');
  const fs2 = Object.keys(e).filter(x => x[0] !== '!' && e[x].f);
  ok(fs2.length === 0, '空期间：合计行不写公式（没有 SUM(F5:F4) 这种坏公式）');
  ok(e.A5.v === '合计' && ['F', 'H', 'J', 'L', 'N', 'P', 'R', 'T'].every(c => e[c + '5'].v === 0), '空期间：合计行紧接表头，各合计 0');
  ok(e['!merges'].some(m => m.s.r === 5 && m.e.c === 19 && m.s.c === 0), '空期间：注释行合并 A:T');
  ok(Array.from({ length: 20 }, (_x, c) => c).every(c => e[A(3, c)].v === v(tpl, A(3, c))), '空期间：表头照样');

  if (ok.bad()) { console.log('❌ d1830 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1830 通过');
})();
