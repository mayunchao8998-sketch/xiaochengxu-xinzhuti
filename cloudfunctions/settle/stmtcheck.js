// 2026-10-31 问162-03（问205-17/18）：对账单逐行对——对方 Excel 行 vs 系统出库，纯函数、不读库、不写库。
//   系统出库一律以库房填的数为准（orders.warehouseBills[].rows，问205 口径 10-25 用户定）；盘螺不比件数、吨按盘螺容差（speckey.COIL_TOL，1%）算一致。
//   每行判一致／对方多／对方少／吨差／价差；单价列没认出时价差写「—」，不猜。
//   只给两个入口：parseStatement（认列、取行）、compare（配对、判行、数格）。取数在 settle/index.js，本文件不碰任何数据源。
//   价差只在 seePrice 为真时才读系统单价、才返回：库管只看吨差（调用方传 seePrice:false，系统单价根本不取）。
'use strict';

const MINUS = '−';
function group3(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function ton(v, signed) {
  if (!isFinite(v)) return '—';
  const r = Math.round(v * 1000) / 1000;
  const t = group3(Math.abs(r).toFixed(3));
  if (r === 0) return t;
  return (r < 0 ? MINUS : signed ? '+' : '') + t;
}
function yuan(v, signed) {
  if (!isFinite(v)) return '—';
  const c = Math.round(v * 100);
  const t = group3((Math.abs(c) / 100).toFixed(2));
  if (c === 0) return t;
  return (c < 0 ? MINUS : signed ? '+' : '') + t;
}
const milli = function (v) { const n = Number(v); return isFinite(n) ? Math.round(n * 1000) : NaN; };
const { COIL_TOL } = require('./speckey.js');   // 盘螺吨差容差：问936 起引 speckey 那一份（1‰，问973；旧 1%），不再自留字面量；只对盘螺
function isCoil(spec) { return String(spec || '').indexOf('盘螺') >= 0; }
function normTruck(s) { return String(s === undefined || s === null ? '' : s).toUpperCase().replace(/\s+/g, ''); }

const COLS = {
  date: ['日期', '出库日期', '发货日期', '出厂日期', '发运日期'],
  truck: ['车号', '车牌号', '车牌', '车辆号'],
  spec: ['规格', '规格型号', '品种规格', '型号规格'],
  weight: ['吨位', '重量', '净重', '实发', '实发数量', '数量', '吨数', '重量（吨）', '重量(吨)', '数量（吨）', '数量(吨)', '实发吨位'],
  price: ['单价', '含税单价', '销售单价', '价格', '单价（元/吨）', '单价(元/吨)', '含税价', '结算单价'],
  product: ['货物名称', '品名', '品种', '产品名称']
};
function colOf(joined, names) { for (let i = 0; i < names.length; i++) { const k = joined.indexOf(names[i]); if (k >= 0) return k; } return -1; }

// rows：sheet_to_json(header:1) 的二维数组；deps：{ toYMD, ledgerSpec, specKey }（settle/index.js 注入，本文件不依赖它们的实现）
// 回 { ok, reason, rows:[{line,date,truck,spec,weight,price}], priceFound, dateMin, dateMax, head }；line 是 Excel 里的行号（从 1 起）
function parseStatement(rows, deps) {
  const d = deps || {};
  const toYMD = d.toYMD || function (x) { return String(x || ''); };
  const lspec = d.ledgerSpec || function (s) { return String(s || ''); };
  const key = d.specKey || function (s) { return String(s || ''); };
  const raw = Array.isArray(rows) ? rows : [];
  let h = -1, c = {};
  for (let i = 0; i < Math.min(12, raw.length); i++) {
    const row = raw[i]; if (!Array.isArray(row)) continue;
    const j = row.map(function (x) { return String(x === undefined || x === null ? '' : x).trim(); });
    const cd = colOf(j, COLS.date), ct = colOf(j, COLS.truck), cs = colOf(j, COLS.spec), cw = colOf(j, COLS.weight);
    if (cd >= 0 && ct >= 0 && cs >= 0 && cw >= 0) { h = i; c = { date: cd, truck: ct, spec: cs, weight: cw, price: colOf(j, COLS.price), product: colOf(j, COLS.product) }; break; }
  }
  if (h < 0) return { ok: false, reason: '表头要有日期、车号、规格、吨位四列', rows: [], priceFound: false, dateMin: '', dateMax: '', head: '' };
  const head = raw.slice(0, h).map(function (r) { return (r || []).join(' '); }).join(' ').trim();
  const out = [];
  let curD = '', curT = '';
  for (let r = h + 1; r < raw.length; r++) {
    const row = raw[r]; if (!Array.isArray(row) || row.every(function (x) { return x === '' || x === null || x === undefined; })) continue;
    const t0 = String(row[c.truck] === undefined || row[c.truck] === null ? '' : row[c.truck]).trim();
    if (/合计|小计|总计/.test(t0) || /合计|小计|总计/.test(String(row[c.date] || '')) || /合计|小计|总计/.test(String(row[c.spec] || ''))) continue;
    const dv = row[c.date];
    if (dv !== '' && dv !== null && dv !== undefined) curD = toYMD(dv);
    if (t0) curT = t0;
    if (!curD || !curT || !/^\d{4}-\d{2}-\d{2}$/.test(curD)) continue;
    const specRaw = String(row[c.spec] === undefined || row[c.spec] === null ? '' : row[c.spec]).trim();
    const spec = key(lspec(specRaw, c.product >= 0 ? row[c.product] : ''));
    if (!spec) continue;
    const w = Number(row[c.weight]);
    if (!isFinite(w) || !(w > 0)) continue;
    let p = null;
    if (c.price >= 0) { const pv = Number(row[c.price]); if (isFinite(pv) && pv > 0 && row[c.price] !== '') p = pv; }
    out.push({ line: r + 1, date: curD, truck: normTruck(curT), spec: spec, weight: Math.round(w * 1000) / 1000, price: p });
  }
  if (!out.length) return { ok: false, reason: '没读出有效的出库行', rows: [], priceFound: false, dateMin: '', dateMax: '', head: head };
  let dMin = out[0].date, dMax = out[0].date;
  out.forEach(function (x) { if (x.date < dMin) dMin = x.date; if (x.date > dMax) dMax = x.date; });
  return { ok: true, reason: '', rows: out, priceFound: c.price >= 0 && out.some(function (x) { return x.price !== null; }), dateMin: dMin, dateMax: dMax, head: head };
}

// 系统侧：每辆车的闻喜库凭证（warehouseBills，未作废未被顶替）按 日期＋车号＋规格 汇总
// orders：已过滤到「本客户、本人可见」的出库单；opts.seePrice 为假时不取系统单价
function sysGroups(orders, dateMin, dateMax, opts) {
  const o = opts || {};
  const key = o.specKey || function (s) { return String(s || ''); };
  const map = {};
  (Array.isArray(orders) ? orders : []).forEach(function (od) {
    if (!od || od.voided === true || od.mode !== 'out') return;
    // 问499 修补二：opts.owner 给了单位全称＝只取那家寄存单（集采人员对本单位）；没给＝只取自营（无 stockOwner），三家互不进对方池
    if (o.owner ? (String(od.stockOwner || '') !== String(o.owner) || od.stockHost) : od.stockOwner) return;
    const bills = (Array.isArray(od.warehouseBills) ? od.warehouseBills : []).filter(function (b) { return b && !b.superseded && !b.voided && Array.isArray(b.rows); });
    bills.forEach(function (b) {
      const date = String(b.shipDate || '').slice(0, 10) || String(od.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < dateMin || date > dateMax) return;
      const truck = normTruck(b.truck);
      b.rows.forEach(function (r) {
        const sp = key(r && r.spec); const w = Number(r && r.weight);
        if (!sp || !isFinite(w) || !(w > 0)) return;
        const k = date + '|' + truck + '|' + sp;
        const g = map[k] || (map[k] = { date: date, truck: truck, spec: sp, weight: 0, code: String(od.showCode || od.code || od._id || ''), orderId: String(od._id || ''), billNo: String(b.billNo || ''), billDate: date, amt: 0, amtW: 0 });
        g.weight += w;
        if (o.seePrice) {
          (Array.isArray(od.items) ? od.items : []).forEach(function (it) {
            if (!it || key(it.spec) !== sp) return;
            const tr = normTruck(it.truck);
            if (tr && truck && tr.indexOf(truck) < 0 && truck.indexOf(tr) < 0) return;
            const pr = Number(it.salePrice), iw = Number(it.weight);
            if (isFinite(pr) && pr > 0 && isFinite(iw) && iw > 0) { g.amt += pr * iw; g.amtW += iw; }
          });
        }
      });
    });
  });
  return map;
}

function newCells(seePrice, priceFound) {
  const pf = seePrice && priceFound;
  return { stmtN: 0, sysN: 0, ok: 0, more: 0, less: 0, ton: 0, price: pf ? 0 : null, diff: 0, tonSum: 0 };
}

// stmt：parseStatement 的 rows；orders：系统出库单；opts：{ seePrice, priceFound, specKey, dateMin, dateMax }
// 回 { rows（只含有差的行，按日期、车号排）, cells, okRows, priceCol }；cells 全是数字，显示格式在 view() 里
function compare(stmt, orders, opts) {
  const o = opts || {};
  const key = o.specKey || function (s) { return String(s || ''); };
  const rows = Array.isArray(stmt) ? stmt : [];
  const seePrice = !!o.seePrice, pf = seePrice && !!o.priceFound;
  let dMin = o.dateMin, dMax = o.dateMax;
  if (!dMin || !dMax) { rows.forEach(function (x) { if (!dMin || x.date < dMin) dMin = x.date; if (!dMax || x.date > dMax) dMax = x.date; }); }
  const sys = sysGroups(orders, dMin, dMax, { seePrice: seePrice, specKey: key, owner: o.owner });
  const mine = {};
  rows.forEach(function (x) {
    const k = x.date + '|' + x.truck + '|' + x.spec;
    const g = mine[k] || (mine[k] = { date: x.date, truck: x.truck, spec: x.spec, weight: 0, lines: [], amt: 0, amtW: 0 });
    g.weight += x.weight; g.lines.push(x.line);
    if (x.price !== null && x.price !== undefined) { g.amt += x.price * x.weight; g.amtW += x.weight; }
  });
  const cells = newCells(seePrice, o.priceFound);
  cells.stmtN = rows.length;
  const out = [];
  let okN = 0, tonSumM = 0;
  const mk = function (status, sg, og) {
    const base = sg || og;
    const sm = og ? milli(og.weight) : NaN, tm = sg ? milli(sg.weight) : NaN;
    const dm = (isFinite(tm) ? tm : 0) - (isFinite(sm) ? sm : 0);
    let dp = '—', hasP = false;
    if (pf && sg && og && sg.amtW > 0 && og.amtW > 0) {
      const dv = Math.round((sg.amt / sg.amtW - og.amt / og.amtW) * 100) / 100;
      dp = yuan(dv, true); hasP = dv !== 0;
    }
    return { status: status, date: base.date, truck: base.truck, spec: base.spec, code: og ? og.code : '', orderId: og ? og.orderId : '', billNo: og ? og.billNo : '', billDate: og ? og.billDate : '',
      line: sg ? sg.lines[0] : 0, lines: sg ? sg.lines.slice() : [], stmtT: sg ? ton(sg.weight) : '—', sysT: og ? ton(og.weight) : '—',
      diffT: ton(dm / 1000, true), diffM: dm, diffP: dp, hasP: hasP, label: og ? og.code : '无出库单' };
  };
  Object.keys(mine).forEach(function (k) {
    const sg = mine[k], og = sys[k];
    if (!og) { cells.more++; tonSumM += milli(sg.weight); out.push(mk('more', sg, null)); return; }
    const dm = milli(sg.weight) - milli(og.weight);
    const tol = isCoil(sg.spec) ? Math.round(og.weight * COIL_TOL * 1000) : 0;
    const tonBad = Math.abs(dm) > tol && Math.abs(dm) >= 1;
    const row = mk('ok', sg, og);
    if (tonBad) { row.status = 'ton'; cells.ton++; tonSumM += dm; out.push(row); return; }
    if (row.hasP) { row.status = 'price'; if (cells.price !== null) cells.price++; out.push(row); return; }
    okN++;
  });
  Object.keys(sys).forEach(function (k) { if (!mine[k]) { const og = sys[k]; cells.less++; tonSumM -= milli(og.weight); out.push(mk('less', null, og)); } });
  cells.sysN = Object.keys(sys).length;
  cells.ok = okN;
  cells.diff = out.length;
  cells.tonSum = tonSumM / 1000;
  out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.truck < b.truck ? -1 : a.truck > b.truck ? 1 : (a.spec < b.spec ? -1 : 1)); });
  return { rows: out, cells: cells, priceCol: pf, dateMin: dMin, dateMax: dMax };
}

const STATUS_TEXT = { ok: '一致', more: '对方多', less: '对方少', ton: '吨差', price: '价差' };

// 一句总述（程序句，混元只许照写、不许碰数；数字校验同 plancheck／p162 的 checkSum 做法由调用方做）
function sentence(party, cells, priceCol) {
  const c = cells;
  const parts = ['对方 ' + c.stmtN + ' 行、系统出库 ' + c.sysN + ' 行', '一致 ' + c.ok + ' 行'];
  if (c.more) parts.push('对方多 ' + c.more + ' 行');
  if (c.less) parts.push('对方少 ' + c.less + ' 行');
  if (c.ton) parts.push('吨差 ' + c.ton + ' 行');
  if (priceCol && c.price) parts.push('价差 ' + c.price + ' 行');
  return (party ? party + '：' : '') + parts.join('，') + '，吨差合计 ' + ton(c.tonSum, true) + ' 吨。';
}

// 数格：与样张 03a 对齐；价差列没认出（或库管不看）时写「—」
function view(res, opts) {
  const o = opts || {}, c = res.cells;
  const pc = res.priceCol;
  const cells = [
    { k: '对方行数（行）', v: String(c.stmtN) }, { k: '系统出库（行）', v: String(c.sysN) }, { k: '一致（行）', v: String(c.ok) },
    { k: '对方多（行）', v: String(c.more), t: c.more ? 'warn' : '' }, { k: '对方少（行）', v: String(c.less), t: c.less ? 'warn' : '' }, { k: '吨差（行）', v: String(c.ton), t: c.ton ? 'bad' : '' },
    { k: '差异合计（行）', v: String(c.diff) }, { k: '吨差合计（吨）', v: ton(c.tonSum, true) }
  ];
  if (o.seePrice) cells.push({ k: '价差（行）', v: pc ? String(c.price) : '—' });
  return cells;
}

module.exports = { parseStatement, compare, sentence, view, sysGroups, STATUS_TEXT, ton, yuan, isCoil, normTruck, COIL_TOL };
