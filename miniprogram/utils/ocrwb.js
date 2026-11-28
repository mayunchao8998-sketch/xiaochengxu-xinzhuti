// 出库单照片识别的标记（问044）：detail／planexport／pickup-tool 共用。识别逻辑（ocrOutBill 规则解析）不动，
// 这里只做三件事：识别后给格子打标、人改后更新标、重拍时把人已改的格还回去。
const OM = require('./ocrmark.js');

// 识别前的快照：只留页内这几格的值，重拍时用来还原人已改的格
function snap(d) {
  return { wbNo: d.wbNo, wbDate: d.wbDate, wbTruck: d.wbTruck,
    rows: (d.wbRows || []).map(x => ({ wText: x.wText, pcText: x.pcText })) };
}
// b：ocrOutBill 的 bill；rows：回填后的 wbRows；old：上一次的标记；opts.head：除单号外要打标的抬头格；opts.pieces：是否有件数格
// 返回 { ocr, cnt, back }：back 是要还回去的人已改格（setData 补丁）
function build(b, rows, old, prev, opts) {
  opts = opts || {};
  const hit = {};
  (b.rows || []).forEach(r => { if (r.spec) hit[String(r.spec)] = 1; });
  const ai = { billNo: b.billNo, shipDate: b.shipDate, truck: b.truck, rows: [] };
  const paths = ['billNo'], low = [];
  (opts.head || []).forEach(k => { if (b[k]) paths.push(k); });
  (rows || []).forEach((x, i) => {
    if (!hit[x.spec]) { ai.rows[i] = {}; paths.push('rows.' + i + '.weight'); if (opts.pieces && !x.coil) paths.push('rows.' + i + '.pieces'); return; }
    ai.rows[i] = { weight: x.wText, pieces: x.pcText };
    paths.push('rows.' + i + '.weight');
    if (b.sumOk === false) low.push('rows.' + i + '.weight');
    if (opts.pieces && !x.coil) paths.push('rows.' + i + '.pieces');   // 问139：盘螺行不出件数标记
  });
  const marks = OM.retake(old || {}, OM.fresh(paths, ai, low, {}), {});
  // 人已改的格：值还回去（重拍不覆盖）
  const back = {};
  const nrows = (rows || []).map(x => Object.assign({}, x));
  let rowsTouched = false;
  Object.keys(marks).forEach(k => {
    const m = marks[k];
    if (m.st !== 'edit' || !prev) return;
    if (k === 'billNo') back.wbNo = prev.wbNo;
    else if (k === 'shipDate') back.wbDate = prev.wbDate;
    else if (k === 'truck') back.wbTruck = prev.wbTruck;
    else {
      const r = /^rows_(\d+)_(weight|pieces)$/.exec(k);
      if (r && nrows[+r[1]] && prev.rows[+r[1]]) {
        rowsTouched = true;
        if (r[2] === 'weight') nrows[+r[1]].wText = prev.rows[+r[1]].wText; else nrows[+r[1]].pcText = prev.rows[+r[1]].pcText;
      }
    }
  });
  if (rowsTouched) back.wbRows = nrows;
  // 问044-⑪：认出了哪几样（车牌、单号、日期、明细），识别不全时标题写「只认出车牌」
  const ok = k => marks[k] && marks[k].st !== 'miss';
  const names = [];
  if (b.truck) names.push('车牌');
  if (ok('billNo')) names.push('单号');
  if (ok('shipDate')) names.push('日期');
  if (Object.keys(marks).some(k => /^rows_\d+_/.test(k) && marks[k].st !== 'miss')) names.push('明细');
  return { ocr: marks, cnt: OM.counts(marks), back: back, names: names };
}
// 键名：页内输入 → 标记路径
function pathOf(ds) {
  if (!ds) return '';
  if (ds.k) return ds.i !== undefined && ds.i !== '' ? 'rows.' + ds.i + '.' + ds.k : ds.k;
  return '';
}
module.exports = { snap, build, pathOf };
