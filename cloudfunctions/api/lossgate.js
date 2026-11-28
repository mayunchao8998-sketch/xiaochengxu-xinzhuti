// 2026-10-16 G08：亏损单须领导确认——纯函数部分（不碰库、不碰权限）。
// 判亏口径＝账本（先进先出 booking）单张销售结算后的毛利 < 0（分）；等于 0 不算亏；待核（pendMilli>0）或取不到＝unavailable，不给半截数。
// 寄存货（stockOwner）不进自营口径，调用方先挡。
'use strict';
const LOSS_VER = 'g08-2';
const SPECKEY = require('./speckey.js');
function isInt(n) { return Number.isSafeInteger(n); }
// R＝FIFO.fifoBuild 的结果；code＝本单单号。只汇总 outs／direct 里 code 相同的行。
function orderGross(R, code) {
  const out = { status: 'unavailable', grossFen: null, saleFen: null, cogsFen: null, reason: '' };
  const c = String(code || '');
  if (!c) { out.reason = 'NO_CODE'; return out; }
  if (!R || R.ready === false || (Array.isArray(R.issues) && R.issues.length)) { out.reason = 'FIFO_NOT_READY'; return out; }
  const rows = (R.outs || []).concat(R.direct || []).filter(function (x) { return x && String(x.code || '') === c; });
  if (!rows.length) { out.reason = 'NO_ROWS'; return out; }
  let sale = 0, cogs = 0;
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i];
    if (Number(x.pendMilli) > 0) { out.reason = 'PENDING'; return out; }
    const s = Number(x.okSaleFen), g = Number(x.okCogsFen);
    if (!isInt(s) || !isInt(g)) { out.reason = 'BAD_NUM'; return out; }
    sale += s; cogs += g;
  }
  out.status = 'ok'; out.saleFen = sale; out.cogsFen = cogs; out.grossFen = sale - cogs;
  return out;
}

// 2026-10-17 问055：只看本单所涉规格的局部读数。库里一张无关坏单（date 坏、规格空）会让整本 FIFO ready=false，
// 原来这时全公司销售结算都不再被拦；现在只把「含本单规格的行」交给 FIFO，别的规格的坏单不影响本单。
// 含本单规格的坏单仍留在里面（照样算不出，失败关闭）。FIFO 各规格互相独立，干净数据下局部读数与全局读数一致。
function specKeySet(items) {
  const set = Object.create(null);
  (Array.isArray(items) ? items : []).forEach(function (it) { const k = SPECKEY.specKey(it && it.spec); if (k) set[k] = true; });
  return set;
}
function localOrders(list, keySet) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(function (o) {
    if (!o || !Array.isArray(o.items)) return;
    const its = o.items.filter(function (it) { return keySet[SPECKEY.specKey(it && it.spec)] === true; });
    if (!its.length) return;
    out.push(its.length === o.items.length ? o : Object.assign({}, o, { items: its }));
  });
  return out;
}
// 问056：待核（pendMilli>0）不再放行。待核部分的成本：已配层的（同日层等）取它配到的成本，没配到的由 estFn(行, 分配) 按价目表估；
// 估不出（无价目、无售价、退货行待核）＝unavailable，调用方送领导确认。ok 部分照旧。estFn 缺省＝估不出。
function orderGrossEst(R, code, estFn) {
  const out = { status: 'unavailable', grossFen: null, saleFen: null, cogsFen: null, reason: '', estimated: false };
  const c = String(code || '');
  if (!c) { out.reason = 'NO_CODE'; return out; }
  if (!R || R.ready === false || (Array.isArray(R.issues) && R.issues.length)) { out.reason = 'FIFO_NOT_READY'; return out; }
  const rows = (R.outs || []).concat(R.direct || []).filter(function (x) { return x && String(x.code || '') === c; });
  if (!rows.length) { out.reason = 'NO_ROWS'; return out; }
  let sale = 0, cogs = 0;
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i];
    const s = Number(x.okSaleFen), g = Number(x.okCogsFen);
    if (!isInt(s) || !isInt(g)) { out.reason = 'BAD_NUM'; return out; }
    sale += s; cogs += g;
    if (Number(x.pendMilli) > 0) {
      if (!(Number(x.milli) > 0)) { out.reason = 'PENDING'; return out; }
      const ps = Number(x.pendSaleFen);
      if (x.saleFen === null || x.saleFen === undefined || !(Number(x.saleFen) > 0) || !isInt(ps) || ps < 0) { out.reason = 'PENDING_NO_SALE'; return out; }
      sale += ps;
      const al = Array.isArray(x.allocs) ? x.allocs : [];
      let got = 0;
      for (let j = 0; j < al.length; j++) {
        const a = al[j];
        if (!a || a.kind === 'ok' || a.kind === 'COIL_EXCESS' || a.kind === 'BORROW') continue;
        if (!(Number(a.milli) > 0)) { out.reason = 'PENDING'; return out; }
        let f = isInt(a.fen) ? a.fen : null;
        if (f === null && typeof estFn === 'function') { try { f = estFn(x, a); } catch (err) { f = null; } }
        if (!isInt(f) || f < 0) { out.reason = 'PENDING'; return out; }
        cogs += f; got += a.milli; out.estimated = true;
      }
      if (got !== Number(x.pendMilli)) { out.reason = 'PENDING'; return out; }
    }
  }
  out.status = 'ok'; out.saleFen = sale; out.cogsFen = cogs; out.grossFen = sale - cogs;
  return out;
}
function isLoss(g) { return !!g && g.status === 'ok' && isInt(g.grossFen) && g.grossFen < 0; }
function yuan(fen) { const a = Math.abs(fen); return (a / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// 保本价：把本单售价抬到账面成本刚好打平，元/吨（向上取整到元）；吨数取不到＝null
function breakevenPerTon(saleFen, grossFen, weight) {
  const w = Number(weight);
  if (!isInt(saleFen) || !isInt(grossFen) || !(w > 0)) return null;
  return Math.ceil((saleFen - grossFen) / 100 / w);
}
function lossText(bookFen, wholeFen, minPrice) {
  let t = '账面亏 ' + yuan(bookFen) + ' 元';
  if (isInt(wholeFen)) t += '，整体' + (wholeFen < 0 ? '亏 ' : '赚 ') + yuan(wholeFen) + ' 元';
  if (minPrice > 0) t += '，至少卖到 ' + yuan(Math.round(minPrice * 100)) + ' 元/吨';   // 元 2 位加千分位（1,000.00）
  return t;
}
// 计划审批确认卡用：金额取整千分位（2,700 元，不带 .00）；问770：只讲账面（先进先出）亏多少，不再带整体加权成本和保本价数字
function yuanInt(fen) { return String(Math.round(Math.abs(fen) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function lossTextInt(bookFen) {
  return '账面亏 ' + yuanInt(bookFen) + ' 元';
}
module.exports = { specKeySet: specKeySet, localOrders: localOrders, orderGrossEst: orderGrossEst, lossTextInt: lossTextInt, LOSS_VER: LOSS_VER, orderGross: orderGross, isLoss: isLoss, yuan: yuan, breakevenPerTon: breakevenPerTon, lossText: lossText };
