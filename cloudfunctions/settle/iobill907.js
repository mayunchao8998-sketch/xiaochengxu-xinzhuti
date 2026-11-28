// 问907：集采「入库单」「实提出库单」按表2 样式导出（模板＝iobill-tpl907.xlsx，用户给的原件字节原样放进来，只填数据）。
//   与问600 的 iobill.js 并存：老模板、老导出行为不动；这里只复用它的拆包、写格、FIFO 配对（batchView／allocate）。
//   用户死令「那两个表不能动」：版式、表头、合计行、样式、公式照模板原样；唯一改动（用户拍板）是税额公式——
//     入库单 N 列 =L×M÷(1+M)、出库单 Q 列 =O×P÷(1+P)（金额×税率÷(1＋税率)，价内拆分）。
//   取数口径（谁的单能进）由调用方按本单位单据筛好再传进来，这里不判单位。
//   取不到的字段（品牌、税率、项目名称拆分）留空不编；税率只取该入库行上回填的 taxRate（0～1 之间的小数），取不到留空。
'use strict';
const B = require('./iobill.js');
const { setCell, styleOf, unzipAll, zipAll, esc, headTruck, cmpLine, milli, chunks, outCode, specCols } = B;

const ROWS = 10;                         // 模板每张第 5～14 行
const KEEPER = '山晋国际贸易（海南）有限公司';   // 保管单位：本公司全称常量

function s(v) { return v === null || v === undefined ? '' : String(v); }
function rate(it) { const r = Number(it && it.taxRate); return isFinite(r) && r > 0 && r < 1 ? r : null; }
// 价内拆分：税额 = 金额 × 税率 ÷ (1 + 税率)
function tax(amt, r) { return r === null ? 0 : amt * r / (1 + r); }
// 项目名称拆分：只拆能拆出的，拆不出留空（省/市/…分公司项目 的格式才拆，其余整串进「项目名称」）
function splitProj(p) {
  const x = s(p).trim();
  const m = x.match(/^(.+?[省市])\/([^/]+?市)\/(.+)$/);
  if (m) { const m2 = m[3].match(/^(.+?分公司)(.+)$/); if (m2) return { two: '', br: m2[1], proj: m2[2] }; }
  return { two: '', br: '', proj: x };
}

// 填一张入库单（rows 最多 10 行；rowBase 是前面已有的行数，给续页接序号）
function fillIn(tpl, head, rows, rowBase) {
  let x = tpl;
  x = setCell(x, 'A2', '存货单位：' + head.owner);
  x = setCell(x, 'H2', '编号：' + head.no);
  x = setCell(x, 'A3', '仓库名称：' + head.warehouse);
  x = setCell(x, 'H3', '保管单位：' + KEEPER);
  for (let k = 0; k < ROWS; k++) {
    const R = 5 + k, r = rows[k];
    x = setCell(x, 'A' + R, rowBase + k + 1);
    const cols = 'BCDEFGHIJKLMNOP'.split('');
    const c = r ? specCols(r.it) : {};
    const w = r ? r.w / 1000 : 0, p = r ? r.p : 0, rt = r ? rate(r.it) : null;
    const amt = w * p, tx = tax(amt, rt);
    const v = r ? {
      B: c.product, C: c.grade, D: c.spec, E: c.len, F: s(r.it.factory), G: '过磅', H: '', I: w, J: s(r.date), K: p,
      L: { f: 'I' + R + '*K' + R, v: amt }, M: rt === null ? '' : rt,
      N: { f: 'L' + R + '*M' + R + '/(1+M' + R + ')', v: tx }, O: { f: 'L' + R + '-N' + R, v: amt - tx }, P: s(r.it.truck || r.o.truck)
    } : {};
    cols.forEach(col => { x = setCell(x, col + R, r ? v[col] : ''); });
  }
  return x;
}
// 填一张实提出库单（一次出库一张；rows 最多 10 行）
function fillOut(tpl, head, rows, rowBase) {
  let x = tpl;
  x = setCell(x, 'A2', '货主：' + head.owner);
  x = setCell(x, 'I2', '日期：' + head.date);
  x = setCell(x, 'K2', '单据号：' + head.no);
  x = setCell(x, 'A3', '提货单位：' + head.party);
  x = setCell(x, 'I3', '仓库：' + head.warehouse);
  x = setCell(x, 'K3', '提货车号：' + head.truck);
  let sumW = 0, sumA = 0;
  for (let k = 0; k < ROWS; k++) {
    const R = 5 + k, r = rows[k];
    x = setCell(x, 'A' + R, rowBase + k + 1);
    const cols = 'BCDEFGHIJKLMNOPQRST'.split('');
    const c = r ? specCols(r.it) : {};
    const w = r ? r.m / 1000 : 0, p = r ? Number(r.price || 0) : 0, rt = r ? rate(r.lot.it) : null;
    const amt = w * p, tx = tax(amt, rt);
    if (r) { sumW += w; sumA += amt; }
    const pj = r ? splitProj(r.o.projectName) : null;
    const v = r ? {
      B: pj.two, C: pj.br, D: pj.proj, E: c.product, F: c.grade, G: c.spec, H: c.len, I: s(r.lot.it.factory), J: '过磅', K: '', L: w,
      M: s(r.lot.date), N: p, O: { f: 'N' + R + '*L' + R, v: amt }, P: rt === null ? '' : rt,
      Q: { f: 'O' + R + '*P' + R + '/(1+P' + R + ')', v: tx }, R: { f: 'O' + R + '-Q' + R, v: amt - tx }, S: s(r.o.date), T: s(r.it.truck || headTruck(r.o))
    } : {};
    cols.forEach(col => { x = setCell(x, col + R, r ? v[col] : ''); });
  }
  // 合计行：公式照模板（K／L／O 的 SUM），只把缓存值换成本页算出的
  x = setCell(x, 'K15', { f: 'SUM(K5:K14)', v: 0 });
  x = setCell(x, 'L15', { f: 'SUM(L5:L14)', v: sumW });
  x = setCell(x, 'O15', { f: 'SUM(O5:O14)', v: sumA });
  return x;
}

// 生成工作簿：kind='in' 入库单（每 10 行一张，续页「入库单（2）」…）；'out' 实提出库单（每次出库一张，超 10 行续页）。模板里的空 Sheet3 原样留在最后。
function buildBook907(tplBuf, kind, view, meta) {
  const pk = unzipAll(tplBuf);
  const read = p => (pk.files[p] ? pk.files[p].toString('utf8') : '');
  const put = (p, txt) => { if (!pk.files[p]) pk.order.push(p); pk.files[p] = Buffer.from(txt, 'utf8'); };
  const tpl = read(kind === 'in' ? 'xl/worksheets/sheet1.xml' : 'xl/worksheets/sheet2.xml').replace(/\stabSelected="1"/, '');
  const blank = read('xl/worksheets/sheet3.xml');
  const base = kind === 'in' ? '入库单' : '出库单';
  const sheets = [];
  if (kind === 'in') {
    chunks(view.inRows, ROWS).forEach((rows, i) => sheets.push(fillIn(tpl, { owner: meta.owner, no: (meta.noBase || 'JC-RK') + '-' + (i < 9 ? '0' : '') + (i + 1), warehouse: meta.warehouse || '' }, rows, i * ROWS)));
  } else {
    const byOut = {}, order = [];
    view.outs.forEach(p => { const k = s(p.o._id); if (!byOut[k]) { byOut[k] = []; order.push(p.o); } byOut[k].push(p); });
    order.sort((a, b) => cmpLine({ date: s(a.date), code: outCode(a), idx: 0 }, { date: s(b.date), code: outCode(b), idx: 0 }));
    order.forEach(o => {
      const rows = byOut[s(o._id)].sort((a, b) => a.idx - b.idx || cmpLine(a.lot, b.lot));
      const pj = splitProj(o.projectName);
      chunks(rows, ROWS).forEach((pg, i) => sheets.push(fillOut(tpl, {
        owner: meta.owner, date: s(o.date), no: outCode(o), party: pj.br || s(o.party), warehouse: s(o.warehouse), truck: headTruck(o)
      }, pg, i * ROWS)));
    });
    if (!sheets.length) sheets.push(fillOut(tpl, { owner: meta.owner, date: '', no: '', party: '', warehouse: '', truck: '' }, [], 0));
  }
  const names = sheets.map((_, i) => i ? base + '（' + (i + 1) + '）' : base).concat(['Sheet3']);
  pk.order = pk.order.filter(p => !/^xl\/worksheets\/sheet\d+\.xml$/.test(p));
  Object.keys(pk.files).forEach(p => { if (/^xl\/worksheets\/sheet\d+\.xml$/.test(p)) delete pk.files[p]; });
  sheets.concat([blank]).forEach((xml, i) => put('xl/worksheets/sheet' + (i + 1) + '.xml', i === 0 ? xml.replace(/<sheetView /, '<sheetView tabSelected="1" ') : xml));
  let wb = read('xl/workbook.xml');
  wb = wb.replace(/<sheets>[\s\S]*?<\/sheets>/, '<sheets>' + names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rIdS' + (i + 1) + '"/>').join('') + '</sheets>')
    .replace(/activeTab="\d+"/, 'activeTab="0"');
  put('xl/workbook.xml', wb);
  const rel = (id, t) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + t + '.xml"/>';
  let rels = read('xl/_rels/workbook.xml.rels');
  rels = rels.replace(/<Relationship [^>]*?worksheets\/sheet\d+\.xml"\/>/g, '').replace('</Relationships>', names.map((n, i) => rel('rIdS' + (i + 1), i + 1)).join('') + '</Relationships>');
  put('xl/_rels/workbook.xml.rels', rels);
  let ct = read('[Content_Types].xml');
  ct = ct.replace(/<Override PartName="\/xl\/worksheets\/sheet\d+\.xml"[^>]*\/>/g, '')
    .replace('</Types>', names.map((n, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>');
  put('[Content_Types].xml', ct);
  if (pk.files['docProps/app.xml']) {
    let app = read('docProps/app.xml');
    app = app.replace(/<vt:i4>\d+<\/vt:i4>/, '<vt:i4>' + names.length + '</vt:i4>')
      .replace(/<TitlesOfParts>[\s\S]*?<\/TitlesOfParts>/, '<TitlesOfParts><vt:vector size="' + names.length + '" baseType="lpstr">' + names.map(n => '<vt:lpstr>' + esc(n) + '</vt:lpstr>').join('') + '</vt:vector></TitlesOfParts>');
    put('docProps/app.xml', app);
  }
  return { buf: zipAll(pk.order.map(p => ({ name: p, data: pk.files[p] }))), sheets: names };
}

module.exports = { buildBook907, splitProj, KEEPER, ROWS };
