// 问600：集采结算页按批导出「入库单」「实提出库单」两张 xlsx。纯函数 + 模板改写，不碰库、不调平台接口。
//   模板＝iobill-tpl.xlsx（样表原件，一字不改地放进来），生成时只做审核四处裁定：
//     ① 入库单合计行 M/O 写 =SUM(…)（实收数量列按审核裁 3 留空，合计也不写）；② 金额、单价显示 #,##0.00，重量显示 0.000（只改显示，公式照样表 =重量×单价）；
//     ③ 黄底保留，入库单第 5 行 F～I 的红字换成同字号黑字；④ 出库单价按炉批号取对应入库行的回填结算价，对不上按先进先出取最早未出完的同规格批次。
//   版式：入库单每张 10 行（第 5～14 行），超出另起工作表「入库单（2）」…；出库单一次提货一张、每张 8 行（第 5～12 行），超出另起。
//   取数口径（谁的单能进）由调用方按本单位寄存单筛好再传进来，这里不再判单位。
'use strict';
const AdmZip = require('adm-zip');
const zlib = require('zlib');
const { specKey, isCoil } = require('./speckey.js');

const IN_ROWS = 10, OUT_ROWS = 8;
const FMT_W = 164, FMT_M = 165;   // 新增两个数字格式：0.000（吨）、#,##0.00（元）

function s(v) { return v === null || v === undefined ? '' : String(v); }
function milli(v) { const n = Number(v); return isFinite(n) ? Math.round(n * 1000) : 0; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function cmpLine(a, b) {
  return (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.idx - b.idx;
}

// 批名：按这批回填行的业务日期区间起名（同月 1～15 上半月、16 起下半月、跨两段写整月；跨月写起止）
function batchTitle(dates) {
  const ds = (dates || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(s(d))).sort();
  if (!ds.length) return '建龙结算单';
  const a = ds[0], b = ds[ds.length - 1];
  if (a.slice(0, 7) === b.slice(0, 7)) {
    const m = Number(a.slice(5, 7)), d1 = Number(a.slice(8)), d2 = Number(b.slice(8));
    if (d2 <= 15) return '建龙结算单 ' + m + ' 月上半月';
    if (d1 >= 16) return '建龙结算单 ' + m + ' 月下半月';
    return '建龙结算单 ' + m + ' 月';
  }
  const md = x => Number(x.slice(5, 7)) + '-' + Number(x.slice(8));
  return a.slice(0, 4) === b.slice(0, 4) ? ('建龙结算单 ' + md(a) + ' 至 ' + md(b)) : ('建龙结算单 ' + a + ' 至 ' + b);
}
// 入库单编号：JC-RK-年月 + 上半月 A／下半月 B（跨段、跨月不带）+ -张序
function inNoBase(dates) {
  const ds = (dates || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(s(d))).sort();
  if (!ds.length) return 'JC-RK';
  const a = ds[0], b = ds[ds.length - 1];
  if (a.slice(0, 7) !== b.slice(0, 7)) return 'JC-RK-' + a.replace(/-/g, '') + '-' + b.replace(/-/g, '');
  const d1 = Number(a.slice(8)), d2 = Number(b.slice(8));
  return 'JC-RK-' + a.slice(0, 4) + a.slice(5, 7) + (d2 <= 15 ? 'A' : d1 >= 16 ? 'B' : '');
}

// 问600：人工结算行（settleBy 为 manual）单独成批「采购人工结算 N 月」，编号 JC-RK-年月R，与建龙批区分
function manualTitle(dates) {
  const ds = (dates || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(s(d))).sort();
  return ds.length ? '采购人工结算 ' + Number(ds[0].slice(5, 7)) + ' 月' : '采购人工结算';
}
function manualNoBase(dates) {
  const ds = (dates || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(s(d))).sort();
  return ds.length ? 'JC-RK-' + ds[0].slice(0, 4) + ds[0].slice(5, 7) + 'R' : 'JC-RK-R';
}

// 出库单号：提货单号（SJTH-年月-序）优先，其次销售单号、单号
function outCode(o) {
  const t = s(o && o.ticketNo).trim();
  if (/^SJTH-\d{6}-\d{3}$/.test(t)) return t;
  return s((o && (o.showCode || o.code)) || (o && o._id));
}
function headTruck(o) {
  const t = s(o && o.truck);
  if (!t || t === '待补' || /等\s*\d+\s*车/.test(t)) return '';
  return t;
}
function catOf(spec) { const x = s(spec); if (x.indexOf('盘螺') >= 0) return '盘螺'; if (x.indexOf('高线') >= 0 || x.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
// 产品名称、材质规格、规格、长度：与 export 的 billProduct / billSpec 同一套拆法
function specCols(it) {
  const sp = s(it && it.spec), g = s((it && it.grade) || 'HRB400E').toUpperCase();
  const cat = catOf(sp);
  const dm = sp.match(/(\d+(?:\.\d+)?)/);
  const lm = sp.match(/×(\d{4,5})/);
  return {
    product: (/500/.test(g) ? '四级抗震' : '三级抗震') + cat,
    grade: g,
    spec: dm ? ('Φ' + dm[1]) : sp,
    len: cat === '螺纹钢' && lm ? (Number(lm[1]) / 1000 + 'm') : ''
  };
}

// 入库行池：本单位全部有效入库单的每一行，按（入库日、单号、行号）从老到新
function lotsOf(ins) {
  const lots = [];
  (ins || []).forEach(o => {
    if (!o || o.mode !== 'in' || o.voided === true) return;
    (o.items || []).forEach((it, i) => {
      const m = milli(it && it.weight);
      if (!(m > 0)) return;
      lots.push({ key: s(o._id) + '#' + i, o: o, it: it, idx: i, date: s(o.date), code: s(o.code || o._id),
        sk: specKey(it.spec), heat: s(it.heat).trim(), left: m });
    });
  });
  return lots.sort(cmpLine);
}
// 出库行分配：炉批号对得上（同规格、同炉批号）→ 整行记到那一入库行；对不上 → 先进先出，从入库日不晚于出库日、同规格、还没出完的最早一行起扣，不够拆行
//   返回 { by: { 入库行键: [出库片] }, none: [没处落的出库片] }；出库片 { o, it, idx, m（毫吨）, lot, how:'heat'|'fifo' }
function allocate(ins, outs) {
  const lots = lotsOf(ins);
  const outLines = [];
  (outs || []).forEach(o => {
    if (!o || o.mode !== 'out' || o.voided === true) return;
    (o.items || []).forEach((it, i) => {
      const m = milli(it && it.weight);
      if (m > 0) outLines.push({ o: o, it: it, idx: i, date: s(o.date), code: outCode(o), m: m, sk: specKey(it.spec), heat: s(it.heat).trim() });
    });
  });
  outLines.sort(cmpLine);
  const by = {}, none = [];
  const put = (lot, x, m, how) => { (by[lot.key] = by[lot.key] || []).push({ o: x.o, it: x.it, idx: x.idx, m: m, lot: lot, how: how }); };
  outLines.forEach(x => {
    if (x.heat) {
      const same = lots.filter(l => l.sk === x.sk && l.heat === x.heat);
      const lot = same.find(l => l.left > 0) || same[0];
      if (lot) { put(lot, x, x.m, 'heat'); lot.left -= x.m; return; }
    }
    let need = x.m;
    for (const l of lots) {
      if (need <= 0) break;
      if (l.sk !== x.sk || l.left <= 0 || l.date > x.date) continue;
      const take = Math.min(need, l.left);
      put(l, x, take, 'fifo'); l.left -= take; need -= take;
    }
    if (need > 0) none.push({ o: x.o, it: x.it, idx: x.idx, m: need });
  });
  return { by: by, none: none };
}

// 一批的视图：入库行（只认批里记下、仍是本单位有效入库、仍已结算的行）＋ 分到这些行的出库片
//   ctx.next[批号|行键]＝下一次含这行的批号（红冲后重结）：这一批这行照批里存的回填当时快照（重量 w、单价 p）列、备注写「已红冲，重结见 X 批」，合计不改（第二批裁 3）
function batchView(batch, ins, alloc, ctx) {
  const byId = {};
  (ins || []).forEach(o => { if (o && o._id) byId[o._id] = o; });
  const seen = {};
  const inRows = [];
  ((batch && batch.lines) || []).forEach(ln => {
    const o = byId[s(ln && ln.orderId)];
    const i = Number(ln && ln.itemIndex);
    if (!o || o.mode !== 'in' || o.voided === true || !Number.isInteger(i)) return;
    const it = (o.items || [])[i];
    const k = s(o._id) + '#' + i;
    if (!it || it.settled !== true || seen[k]) return;
    seen[k] = 1;
    const nx = ctx && ctx.next ? s(ctx.next[s(batch && batch._id) + '|' + k]) : '';
    const snap = v => v !== undefined && v !== null && v !== '' && isFinite(Number(v)) && Number(v) > 0;
    const w = nx && snap(ln.w) ? milli(ln.w) : milli(it.weight);
    const p = nx && snap(ln.p) ? Number(ln.p) : Number(it.costPrice || 0);
    const note = nx ? '已红冲，重结见 ' + (s(ctx.noOf && ctx.noOf[nx]) || nx) + ' 批' : '';
    inRows.push({ key: k, o: o, it: it, idx: i, date: s(o.date), code: s(o.code || o._id), w: w, p: p, note: note });
  });
  inRows.sort(cmpLine);
  const outs = [];
  inRows.forEach(r => ((alloc && alloc.by[r.key]) || []).forEach(q => outs.push(Object.assign({}, q, { price: r.p }))));   // 出库片单价跟这一批这行的入库单价（旧批取快照）
  let inM = 0, outM = 0, fen = 0;
  inRows.forEach(r => { inM += r.w; fen += Math.round(r.w * r.p / 10); });
  outs.forEach(p => { outM += p.m; });
  return { inRows: inRows, outs: outs, inT: inM / 1000, outT: outM / 1000, amountWan: Math.round(fen / 1000) / 1000 };
}

// ---------- 模板改写 ----------
// 问701 公式注入防护：文本以 = + - @ 开头补前导单引号（公式格 {f} 和数字不走这里）
function safeText(v) { const x = s(v); return /^[=+\-@]/.test(x) ? "'" + x : x; }
function esc(t) { return s(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function cellRe(ref) { return new RegExp('<c r="' + ref + '"((?:\\s[^>]*?)?)(?:/>|>[\\s\\S]*?</c>)'); }
function styleOf(xml, ref) { const m = xml.match(cellRe(ref)); if (!m) return null; const sm = m[1].match(/\ss="(\d+)"/); return sm ? Number(sm[1]) : 0; }
// 写一格：保留原样式（或换成给定样式），值按类型写；v 为 '' / null 写空格子
function setCell(xml, ref, val, st) {
  const re = cellRe(ref);
  const m = xml.match(re);
  if (!m) throw new Error('模板缺格 ' + ref);
  const sAttr = st !== undefined && st !== null ? ' s="' + st + '"' : ((m[1].match(/\ss="\d+"/) || [''])[0]);
  let body;
  if (val === null || val === undefined || val === '') body = '<c r="' + ref + '"' + sAttr + '/>';
  else if (typeof val === 'object' && val.f) body = '<c r="' + ref + '"' + sAttr + '><f>' + esc(val.f) + '</f><v>' + Number(val.v || 0) + '</v></c>';
  else if (typeof val === 'number') body = '<c r="' + ref + '"' + sAttr + '><v>' + val + '</v></c>';
  else body = '<c r="' + ref + '"' + sAttr + ' t="inlineStr"><is><t xml:space="preserve">' + esc(safeText(val)) + '</t></is></c>';
  return xml.replace(re, body);
}
// 样式表：加两个数字格式；按「原样式 + 数字格式」克隆 cellXfs；第 5 行红字样式克隆一份换黑字（字号不变）
function styleKit(stylesXml) {
  let xml = stylesXml;
  xml = xml.replace(/<numFmts count="(\d+)">([\s\S]*?)<\/numFmts>/, (all, c, body) =>
    '<numFmts count="' + (Number(c) + 2) + '">' + body + '<numFmt numFmtId="' + FMT_W + '" formatCode="0.000"/><numFmt numFmtId="' + FMT_M + '" formatCode="#,##0.00"/></numFmts>');
  const cm = xml.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  const xfs = cm[2].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
  const fonts = xml.match(/<fonts count="\d+"[^>]*>([\s\S]*?)<\/fonts>/)[1].match(/<font>[\s\S]*?<\/font>|<font\/>/g);
  const added = [], cache = {};
  const add = x => { added.push(x); return xfs.length + added.length - 1; };
  const xfAt = i => (i < xfs.length ? xfs[i] : added[i - xfs.length]) || xfs[0];
  function fmt(base, id) {
    const k = base + ':' + id;
    if (cache[k] === undefined) {
      cache[k] = add(xfAt(base).replace(/numFmtId="\d+"/, 'numFmtId="' + id + '"').replace(/<xf /, '<xf applyNumberFormat="1" '));
    }
    return cache[k];
  }
  // 黑字：找与原红字同字号、同字体、颜色为黑（FF000000）的字体；没有就不动（不新造字体）
  function black(base) {
    const k = base + ':black';
    if (cache[k] === undefined) {
      const fid = Number((xfAt(base).match(/fontId="(\d+)"/) || [])[1]);
      const f = fonts[fid] || '';
      const sz = (f.match(/<sz val="([\d.]+)"\/>/) || [])[1];
      const nm = (f.match(/<name val="([^"]+)"\/>/) || [])[1];
      const bi = fonts.findIndex(x => /<color rgb="FF000000"\/>/.test(x) && (x.match(/<sz val="([\d.]+)"\/>/) || [])[1] === sz && (x.match(/<name val="([^"]+)"\/>/) || [])[1] === nm && !/<b\/>|<i\/>|<u\/>/.test(x));
      cache[k] = bi >= 0 ? add(xfAt(base).replace(/fontId="\d+"/, 'fontId="' + bi + '"')) : base;
    }
    return cache[k];
  }
  function done() {
    if (!added.length) return xml;
    return xml.replace(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/, (all, c, body) =>
      '<cellXfs count="' + (xfs.length + added.length) + '">' + body + added.join('') + '</cellXfs>');
  }
  return { fmt: fmt, black: black, done: done };
}
function isRedFont(stylesXml, st) {
  const xfs = stylesXml.match(/<cellXfs count="\d+">([\s\S]*?)<\/cellXfs>/)[1].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
  const fonts = stylesXml.match(/<fonts count="\d+"[^>]*>([\s\S]*?)<\/fonts>/)[1].match(/<font>[\s\S]*?<\/font>|<font\/>/g);
  const fid = Number(((xfs[st] || '').match(/fontId="(\d+)"/) || [])[1]);
  return /<color rgb="FFFF0000"\/>/.test(fonts[fid] || '');
}
const COLS = 'ABCDEFGHIJKLMNOPQ'.split('');
const r3 = n => Math.round(n * 1000) / 1000;

function fillIn(tpl, kit, stylesXml, head, rows, rowBase) {
  let x = tpl;
  x = setCell(x, 'A2', '存货单位：' + head.owner);
  x = setCell(x, 'L2', '编号：' + head.no);
  x = setCell(x, 'A3', '仓库名称：' + head.warehouse);
  x = setCell(x, 'L3', '保管单位：' + head.keeper);
  x = setCell(x, 'A17', '制单人：' + head.maker);
  let sumM = 0, sumO = 0;
  for (let k = 0; k < IN_ROWS; k++) {
    const R = 5 + k, r = rows[k];
    const st = c => styleOf(x, c + R);
    const fixRed = c => { const b = st(c); return isRedFont(stylesXml, b) ? kit.black(b) : b; };
    x = setCell(x, 'A' + R, rowBase + k + 1);
    const c = r ? specCols(r.it) : {};
    const w = r ? r.w / 1000 : null;
    const p = r ? r.p : null;
    if (r) { sumM += w; sumO += w * p; }
    const v = {
      B: r ? s(r.o.party) : '', C: r ? s(r.it.heat) : '', D: r ? s(r.o.date) : '', E: r ? s(r.it.truck || r.o.truck) : '',
      F: r ? c.product : '', G: r ? c.grade : '', H: r ? c.spec : '', I: r ? c.len : '', J: '', K: '',
      L: '', M: r ? w : '', N: r ? p : '', O: r ? { f: 'M' + R + '*N' + R, v: w * p } : '', P: '', Q: r ? r.note : ''
    };
    COLS.slice(1).forEach(col => {
      let sty = fixRed(col);
      if (col === 'M') sty = kit.fmt(sty, FMT_W);
      if (col === 'N' || col === 'O') sty = kit.fmt(sty, FMT_M);
      x = setCell(x, col + R, v[col], sty);
    });
  }
  x = setCell(x, 'M15', { f: 'SUM(M5:M14)', v: r3(sumM) }, kit.fmt(styleOf(x, 'M15'), FMT_W));
  x = setCell(x, 'O15', { f: 'SUM(O5:O14)', v: sumO }, kit.fmt(styleOf(x, 'O15'), FMT_M));
  return x;
}
function fillOut(tpl, kit, head, rows, rowBase) {
  let x = tpl;
  x = setCell(x, 'A2', '货主：' + head.owner);
  x = setCell(x, 'J2', '日期：' + head.date);
  x = setCell(x, 'L2', '单据号：' + head.no);
  x = setCell(x, 'A3', '提货单位：' + head.party);
  x = setCell(x, 'J3', '仓库：' + head.warehouse);
  x = setCell(x, 'L3', '提货车号：' + head.truck);
  for (let k = 0; k < OUT_ROWS; k++) {
    const R = 5 + k, r = rows[k];
    x = setCell(x, 'A' + R, rowBase + k + 1);
    const c = r ? specCols(r.it) : {};
    const w = r ? r.m / 1000 : null;
    const p = r ? Number(r.price !== undefined ? r.price : (r.lot.it.costPrice || 0)) : null;
    const whole = r && milli(r.it.weight) === r.m;   // 拆过的行不写件数（件数没法按吨拆）
    // 第二批裁 1：实提数量照出库单上已填完的件数写（填完＝wxStatus kconfirm／done，件数已折回 items）；没填完的（盘螺、拆分行、只有库管盖章单的）留空，不按比例编
    const byWx = r && ['kconfirm', 'done'].indexOf(s(r.o.wxStatus)) >= 0;
    const pcs = r && byWx && whole && !isCoil(r.it.spec) && Number(r.it.pieces) > 0 ? Number(r.it.pieces) : '';
    const v = {
      B: '', C: r ? s(r.it.heat || r.lot.it.heat) : '', D: r ? s(r.o.date) : '', E: r ? s(r.it.truck || headTruck(r.o)) : '',
      F: r ? c.product : '', G: r ? c.grade : '', H: r ? c.spec : '', I: r ? c.len : '', J: '', K: '',
      L: pcs, M: r ? w : '', N: r ? p : '', O: r ? { f: 'N' + R + '*M' + R, v: p * w } : ''
    };
    COLS.slice(1, 15).forEach(col => {
      let sty = styleOf(x, col + R);
      if (col === 'M') sty = kit.fmt(sty, FMT_W);
      if (col === 'N' || col === 'O') sty = kit.fmt(sty, FMT_M);
      x = setCell(x, col + R, v[col], sty);
    });
  }
  return x;
}
function chunks(a, n) { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out.length ? out : [[]]; }

// 拆包只用 getEntries / getData（真 adm-zip 与 lab 替身都有）；打包自己写（deflate + 中央目录），不依赖 adm-zip 的写接口
function unzipAll(buf) {
  const files = {}, order = [];
  new AdmZip(buf).getEntries().forEach(e => { if (e.isDirectory) return; files[e.entryName] = e.getData(); order.push(e.entryName); });
  return { files: files, order: order };
}
const CRC_T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipAll(entries) {
  const locals = [], cents = [];
  let off = 0;
  entries.forEach(en => {
    const name = Buffer.from(en.name, 'utf8'), raw = en.data, comp = zlib.deflateRawSync(raw), crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x21, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x21, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(off, 42);
    locals.push(lh, name, comp); cents.push(ch, name);
    off += 30 + name.length + comp.length;
  });
  const cd = Buffer.concat(cents), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat(locals.concat([cd, end]));
}

// 生成工作簿：kind='in' 只留入库单工作表（多张续页），'out' 只留出库单工作表；去掉样表里的空 Sheet3
function buildBook(tplBuf, kind, view, meta) {
  const pk = unzipAll(tplBuf);
  const read = p => (pk.files[p] ? pk.files[p].toString('utf8') : '');
  const put = (p, txt) => { if (!pk.files[p]) pk.order.push(p); pk.files[p] = Buffer.from(txt, 'utf8'); };
  const stylesXml = read('xl/styles.xml');
  const kit = styleKit(stylesXml);
  const tpl = read(kind === 'in' ? 'xl/worksheets/sheet1.xml' : 'xl/worksheets/sheet2.xml').replace(/\stabSelected="1"/, '');
  const base = kind === 'in' ? '入库单' : '出库单';
  const sheets = [];
  if (kind === 'in') {
    const pages = chunks(view.inRows, IN_ROWS);
    const nb = meta.noBase || inNoBase(meta.dates);   // 调用方按导入先后给的唯一编号前缀（同半月第二批起带序）
    pages.forEach((rows, i) => sheets.push(fillIn(tpl, kit, stylesXml, {
      owner: meta.owner, no: nb + '-' + pad2(i + 1), warehouse: meta.warehouse || '', keeper: '', maker: meta.maker || ''
    }, rows, i * IN_ROWS)));
  } else {
    const byOut = {}, order = [];
    view.outs.forEach(p => { const k = s(p.o._id); if (!byOut[k]) { byOut[k] = []; order.push(p.o); } byOut[k].push(p); });
    order.sort((a, b) => cmpLine({ date: s(a.date), code: outCode(a), idx: 0 }, { date: s(b.date), code: outCode(b), idx: 0 }));
    order.forEach(o => {
      const rows = byOut[s(o._id)].sort((a, b) => a.idx - b.idx || cmpLine(a.lot, b.lot));
      chunks(rows, OUT_ROWS).forEach((pg, i) => sheets.push(fillOut(tpl, kit, {
        owner: meta.owner, date: s(o.date), no: outCode(o), party: s(o.party), warehouse: s(o.warehouse), truck: headTruck(o)
      }, pg, i * OUT_ROWS)));
    });
    if (!sheets.length) sheets.push(fillOut(tpl, kit, { owner: meta.owner, date: '', no: '', party: '', warehouse: '', truck: '' }, [], 0));
  }
  const names = sheets.map((_, i) => i ? base + '（' + (i + 1) + '）' : base);
  // 清掉样表三张表，按新张数重写
  pk.order = pk.order.filter(p => !/^xl\/worksheets\/sheet\d+\.xml$/.test(p));
  Object.keys(pk.files).forEach(p => { if (/^xl\/worksheets\/sheet\d+\.xml$/.test(p)) delete pk.files[p]; });
  sheets.forEach((xml, i) => put('xl/worksheets/sheet' + (i + 1) + '.xml', i === 0 ? xml.replace(/<sheetView /, '<sheetView tabSelected="1" ') : xml));
  let wb = read('xl/workbook.xml');
  wb = wb.replace(/<sheets>[\s\S]*?<\/sheets>/, '<sheets>' + names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rIdS' + (i + 1) + '"/>').join('') + '</sheets>')
    .replace(/activeTab="\d+"/, 'activeTab="0"')
    .replace(/<calcPr ([^/]*)\/>/, (a, b) => '<calcPr ' + b + (/fullCalcOnLoad/.test(b) ? '' : ' fullCalcOnLoad="1"') + '/>');
  put('xl/workbook.xml', wb);
  let rels = read('xl/_rels/workbook.xml.rels');
  rels = rels.replace(/<Relationship [^>]*?worksheets\/sheet\d+\.xml"\/>/g, '')
    .replace('</Relationships>', names.map((n, i) => '<Relationship Id="rIdS' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>');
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
  put('xl/styles.xml', kit.done());
  return { buf: zipAll(pk.order.map(p => ({ name: p, data: pk.files[p] }))), sheets: names };
}

module.exports = { safeText, IN_ROWS, OUT_ROWS, batchTitle, manualTitle, manualNoBase, inNoBase, allocate, batchView, buildBook, specCols, outCode,
  // 问907：新模板（表2）导出复用同一套拆包、写格、FIFO 配对，只追加导出，老导出行为不变
  setCell, styleOf, unzipAll, zipAll, esc, headTruck, cmpLine, milli, chunks };
