// 问094-8-02 / 问105：经营报告统一半屏详情——两段（数 / 为什么），明细表默认折叠。
// 只取服务端 qWeeklyReport 已回的数（r.summary / r.comparison / r.factors / r.detail / r.inventory），缺的格不出，不补不编。
// 单位领导没有 detail.fundDetail、没有逐单亏损（服务端已裁），这里不再另判；资金类入口由页面 fundOk 控制。
const num = v => typeof v === 'number' && isFinite(v);
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const MINUS = '−';
const neg = (v, s) => (v < 0 ? MINUS : '') + s;
const yuan2 = fen => neg(fen, grp(String(Math.floor(Math.abs(fen) / 100))) + '.' + String(Math.abs(fen) % 100).padStart(2, '0'));
const signed = (v, s) => (v > 0 ? '+' : (v < 0 ? MINUS : '')) + s;
const signed2 = fen => signed(fen, yuan2(Math.abs(fen)));
const tons = m => (num(m) ? neg(m, (Math.abs(m) / 1000).toFixed(3).replace(/^(\d+)/, x => grp(x))) : '—');
const wan = f => (num(f) ? neg(f, (Math.abs(f) / 1000000).toFixed(3).replace(/^(\d+)/, x => grp(x))) : '—');
const cls = v => (v > 0 ? 'up' : (v < 0 ? 'dn' : ''));
const NAME = { vol: '销量', price: '售价', cost: '成本' };

// 量价成本三格（分）：取页面已按精确值算好的 v.factors.cells，三格相加＝合计
function factorCells(v) {
  const f = v && v.factors;
  if (!f) return null;
  return f.cells.map(c => ({ id: c.id, k: c.k, v: c.v, fen: c.fen, c: num(c.fen) ? cls(c.fen) : '' }));
}
// 程序句：主因必须是绝对值最大的那一格（同绝对值按 量、价、成本 序），不另造数
function program(v, d) {
  const cells = factorCells(v);
  if (!cells || !cells.every(c => num(c.fen))) return { main: '比较期数据不全，暂不分析原因。', cells: cells || [] };
  const o = cells.slice().sort((a, b) => Math.abs(b.fen) - Math.abs(a.fen))[0];
  // 成本格为正＝成本降低、毛利升高；三格符号同口径，正＝抬高毛利
  const s = NAME[o.id] + '因素' + (o.fen < 0 ? '拉低' : '拉高') + '毛利 ' + yuan2(Math.abs(o.fen)) + ' 元';
  return { main: (d && d.lead ? d.lead : '') + '主因是' + s + '。', cells: cells, mainId: o.id };
}

// kind：gross / rate / tons / sale / after / pend / stock / fund / aged / mgr / spec
function build(r, v, kind, key) {
  if (!r || (kind !== 'val' && (!r.ready || !r.summary))) return null;
  const S = r.summary || {}, C = r.comparison, D = r.detail || {}, I = r.inventory || {};
  // 问841②：差额只比过完的整天。止日是今天时服务端另给 comparisonCurrent（不含今天的本期），格子不增，只是差额按它算；本期没有过完的整天（cmpCur===null）整块比较不出
  const Sd = r.comparisonCurrent || S, cmpEmpty = !!(r.period && r.period.cmpCur === null);
  const dif = (a, b) => (num(a) && num(b) ? a - b : null);
  const out = { kind: kind, title: '', seg1: [], links: [], fold: [], foldHead: [], foldTitle: '', why: null };
  const pr = program(v, null);
  if (kind === 'gross') {
    out.title = '毛利（元，未扣资金）';
    out.seg1 = [{ k: '本期（元）', v: yuan2(S.grossFen) }];
    if (C) out.seg1.push({ k: '比较期（元）', v: yuan2(C.grossFen) }, { k: '差额（元）', v: signed2(Sd.grossFen - C.grossFen), c: cls(Sd.grossFen - C.grossFen) });
    out.why = pr;
    out.links = [{ t: '怎么算的 ›', act: 'fq' }];
    out.foldTitle = '按客户'; out.foldHead = ['客户', '出库（吨）', '毛利（元）'];
    out.fold = (D.customers || []).slice(0, 40).map(c => [c.customerName, tons(c.quantityMilli), yuan2(c.grossFen)]);
  } else if (kind === 'rate') {
    out.title = '毛利率';
    const rt = m => (m && m.saleFen > 0 ? (m.grossFen * 100 / m.saleFen) : null);
    const a = rt(S), b = rt(C), ad = rt(Sd);
    out.seg1 = [{ k: '本期（%）', v: num(a) ? a.toFixed(1) : '—' }];
    if (!cmpEmpty) out.seg1.push({ k: '比较期（%）', v: num(b) ? b.toFixed(1) : '—' },
      { k: '差（个百分点）', v: num(ad) && num(b) ? (d10 => signed(d10, (Math.abs(d10) / 10).toFixed(1)))(Math.round(ad * 10) - Math.round(b * 10)) : '—' });   // 符号跟着显示的一位小数走，不出「+−0.0」
    out.why = pr;
    out.foldTitle = '按规格'; out.foldHead = ['规格', '销售额（万元）', '毛利（元）'];
    out.fold = (r.specs || []).map(s => [s.specKey, wan(s.saleFen), yuan2(s.grossFen)]);
  } else if (kind === 'tons') {
    out.title = '出库吨';
    out.seg1 = [{ k: '本期（吨）', v: tons(S.quantityMilli) }];
    if (C) out.seg1.push({ k: '比较期（吨）', v: tons(C.quantityMilli) }, { k: '差额（吨）', v: signed(Sd.quantityMilli - C.quantityMilli, tons(Math.abs(Sd.quantityMilli - C.quantityMilli))), c: cls(Sd.quantityMilli - C.quantityMilli) });
    out.why = pr;
    out.foldTitle = '按客户'; out.foldHead = ['客户', '出库（吨）', '毛利（元）'];
    out.fold = (D.customers || []).slice(0, 40).map(c => [c.customerName, tons(c.quantityMilli), yuan2(c.grossFen)]);
  } else if (kind === 'sale') {
    out.title = '销售额';
    out.seg1 = [{ k: '本期（万元）', v: wan(S.saleFen) }];
    if (C) out.seg1.push({ k: '比较期', v: wan(C.saleFen) }, { k: '差额', v: signed(Sd.saleFen - C.saleFen, wan(Math.abs(Sd.saleFen - C.saleFen))), c: cls(Sd.saleFen - C.saleFen) });
    out.why = pr;
    out.foldTitle = '按客户'; out.foldHead = ['客户', '销售额（万元）', '毛利（元）'];
    out.fold = (D.customers || []).slice(0, 40).map(c => [c.customerName, wan(c.saleFen), yuan2(c.grossFen)]);
  } else if (kind === 'after') {
    out.title = '扣资金成本后收益（元）';
    out.seg1 = [{ k: '毛利（元）', v: yuan2(S.grossFen) }, { k: '资金成本（元）', v: yuan2(S.fundingFen) }, { k: '收益（元）', v: yuan2(S.afterFundingFen), c: cls(S.afterFundingFen) }];
  } else if (kind === 'pend') {
    // 问1166：旧标题「待核吨」「待核（吨）」「待核单（张）」及逐单的「磅差 N‰」说明撤掉，改写真实缺项「缺进价或售价」，不隐藏
    out.title = '缺进价或售价吨';
    out.seg1 = [{ k: '缺进价或售价（吨）', v: tons(S.pendingMilli) }, { k: '涉及单（张）', v: String((D.pendRows || []).length) }];
    out.foldTitle = '逐单'; out.foldHead = ['单号', '客户', '缺进价或售价（吨）'];
    out.fold = (D.pendRows || []).map(x => [x.code, x.cust, tons(x.pendingMilli)]);
  } else if (kind === 'stock') {
    out.title = '在库吨';
    const apr = num(I.afterApprovalMilli);
    out.seg1 = [{ k: '在库（吨）', v: tons(I.quantityMilli) }].concat(apr ? [{ k: '批完后在库（吨，预计）', v: tons(I.afterApprovalMilli) }] : [], [{ k: '在库货值（万元）', v: wan(I.bookValueFen) }]);
    out.foldTitle = '按规格'; out.foldHead = ['规格', '在库（吨）', '货值（万元）'];
    out.fold = (I.specs || []).map(x => [x.specKey, tons(x.quantityMilli), wan(x.valueFen)]);
  } else if (kind === 'ledger') {
    // 两本账：账本 FIFO 毛利与 AI 扣资金成本毛利只差资金成本，资金成本只在这里扣一次；没有「库龄加价」
    out.title = '两本账';
    const gap = -S.fundingFen;
    out.seg1 = [{ k: '账本 FIFO 毛利（元）', v: yuan2(S.grossFen) }, { k: 'AI 保本价毛利（元）', v: yuan2(S.afterFundingFen) }, { k: '差额（元）', v: signed2(gap), c: cls(gap) }];
    out.why = { main: 'AI 保本价比账本少算 ' + yuan2(S.fundingFen) + ' 元，全是资金成本；不另扣。', cells: [{ id: 'fund', k: '资金成本（元）', v: yuan2(S.fundingFen) }] };
    out.foldTitle = '按规格'; out.foldHead = ['规格', '毛利（元）', '资金成本（元）'];
    out.fold = (r.specs || []).map(s => [s.specKey, yuan2(s.grossFen), num(s.fundingFen) ? yuan2(s.fundingFen) : '—']);
  } else if (kind === 'val') {
    out.title = '在库货值';
    const ic = r.inventoryComparable === false ? null : r.inventoryComparison;
    out.seg1 = [{ k: '在库（吨）', v: tons(I.quantityMilli) }, { k: '货值（万元）', v: wan(I.bookValueFen) }];
    if (ic && num(ic.bookValueFen)) out.seg1.push({ k: ((v && v.cw) || '较比较期'), v: signed(ic.bookValueFen, wan(Math.abs(ic.bookValueFen))), c: cls(ic.bookValueFen) });
    out.links = [{ t: '口径', act: 'vnote' }, { t: '怎么算的 ›', act: 'fqi' }];
    out.foldTitle = '按规格'; out.foldHead = ['规格', '在库（吨）', '货值（万元）'];
    out.fold = (I.specs || []).map(x => [x.specKey, tons(x.quantityMilli), wan(x.valueFen)]);
    if (!out.fold.length) return null;
  } else if (kind === 'fund') {
    const F = D.fundDetail;
    if (!F) return null;
    out.title = '预付额度占用';
    out.seg1 = [{ k: '已用（万元）', v: wan(F.usedFen) }, { k: '额度（万元）', v: wan(F.limitFen) }, { k: '占用（%）', v: num(F.occupancyPct) ? F.occupancyPct.toFixed(2) : '—' }];
    // 08-03：逐入库单占用（FIFO 剩余入库层，服务端只给公司领导与运维）；没有层明细（旧封存）退回按规格
    const L = I.fifoLayers && Array.isArray(I.fifoLayers.rows) && I.fifoLayers.rows.length ? I.fifoLayers : null;
    if (L && num(F.limitFen)) {
      out.foldTitle = '逐入库单'; out.foldHead = ['入库单', '入库日', '在库（吨）', '货值（万元）', '占用（%）'];
      out.fold = L.rows.map(x => [x.batch || '—', String(x.date || '').slice(5), tons(x.leftMilli), num(x.leftFen) ? wan(x.leftFen) : '—', num(x.leftFen) && F.limitFen > 0 ? (x.leftFen * 100 / F.limitFen).toFixed(2) : '—']);
      if (L.rest) out.fold.push(['更早 ' + L.rest.n + ' 层', '—', tons(L.rest.leftMilli), wan(L.rest.leftFen), F.limitFen > 0 ? (L.rest.leftFen * 100 / F.limitFen).toFixed(2) : '—']);
    } else {
      out.foldTitle = '按规格'; out.foldHead = ['规格', '在库（吨）', '货值（万元）'];
      out.fold = (F.specs || []).map(x => [x.specKey, tons(x.quantityMilli), wan(x.valueFen)]);
    }
  } else return null;
  out.foldIds = out.foldIds || [];
  out.hasFold = out.fold.length > 0;
  out.foldN = out.fold.length;
  return out;
}

module.exports = { build, program };
