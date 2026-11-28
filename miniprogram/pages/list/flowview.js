// -*- coding: utf-8 -*-
// 问106-7：流水页「一车账」纯函数（不碰 wx，演练直接 require）。
// 数格格式：吨、万元 3 位；元 2 位加千分位；单位写进标签，数格里只放数。
// 讲解层两段：数格（这个数是什么）、为什么（口径与比较）。讲解只在点开层出现，格内不写灰字。

var STUCK_DAYS = 7;   // 问106-65：卡住阈值，只改这一个常数
var DAY_MS = 86400000;

function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
function has(v) { return v !== undefined && v !== null && v !== '' && isFinite(Number(v)); }
function thousands(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function ton3(v) { return Math.abs(num(v)).toFixed(3); }
function yuan2(v) {
  var n = num(v), neg = n < 0, p = Math.abs(n).toFixed(2).split('.');
  return (neg ? '−' : '') + thousands(p[0]) + '.' + p[1];
}
function wan3(v) {   // 元 → 万元，3 位
  var n = num(v) / 10000, neg = n < 0, p = Math.abs(n).toFixed(3).split('.');
  return (neg ? '−' : '') + thousands(p[0]) + '.' + p[1];
}
function fen2yuan(fen) { return num(fen) / 100; }

var ROLE_NAME = { keeper: '库管', sales: '业务经理', purchase: '物采', boss: '领导', admin: '运维', guest: '客户' };
var ST_ROLE = { keeper_export: 'keeper', keeper_confirm: 'keeper', settle_pending: 'sales', purchase_settle: 'purchase' };

// 这一单有没有钱字：服务端按岗位已经擦过，没有就是没权看，不在页面上猜
function isOutDoc(o) { return o && (o.mode === 'out' || o.mode === 'direct'); }
function itemsOf(o) { return Array.isArray(o && o.items) ? o.items : []; }

function lineRows(o) {
  return itemsOf(o).map(function (i) {
    var w = Math.abs(num(i.weight));
    var price = has(i.salePrice) ? num(i.salePrice) : null;
    var amt = has(i.saleAmount) ? num(i.saleAmount) : null;
    var cost = has(i.costAmount) ? num(i.costAmount) : null;
    return { spec: String(i.spec || ''), w: w, price: price, amt: amt, cost: cost };
  });
}

// 销售金额：已结算取 totalSale；没结算取报价合计并标「按报价」
function saleOf(o) {
  if (!isOutDoc(o)) return { has: false };
  var settled = o.saleSettleStatus === 'settled' || o.mode === 'direct';
  var total = has(o.totalSale) ? num(o.totalSale) : null;
  var quote = has(o.saleQuoteTotal) ? num(o.saleQuoteTotal) : null;
  var amt = null, basis = '';
  if (settled && total !== null && total !== 0) { amt = total; basis = 'settle'; }
  else if (quote !== null && quote !== 0) { amt = quote; basis = 'quote'; }
  else if (total !== null && total !== 0) { amt = total; basis = settled ? 'settle' : 'quote'; }
  if (amt === null) {
    var rs = lineRows(o).filter(function (r) { return r.amt !== null; });
    if (rs.length) { amt = rs.reduce(function (s, r) { return s + r.amt; }, 0); basis = settled ? 'settle' : 'quote'; }
  }
  return { has: amt !== null, amt: amt, basis: basis };
}
function buyOf(o) {
  if (!o || o.mode !== 'in') return { has: false };
  var amt = has(o.totalCost) && num(o.totalCost) !== 0 ? num(o.totalCost) : null;
  if (amt === null) {
    var rs = lineRows(o).filter(function (r) { return r.cost !== null && r.cost !== 0; });
    if (rs.length) amt = rs.reduce(function (s, r) { return s + r.cost; }, 0);
  }
  return { has: amt !== null, amt: amt };
}

// 列表行的三格：有钱字出「金额／单价／业务经理(供应商)」，没有（库管等）退回原三格由页面处理
// 业务经理格只显示姓名：服务端给的 salesLabel 形如「单位 + 间隔点 + 姓名」，取最后一段；不再把单位和姓名串在一起
function personName(v) {
  var t = String(v || '').split(/\s*[\u00b7\u30fb\uff65]\s*/);
  return String(t[t.length - 1] || '').trim();
}
function rowMoney(o) {
  var w = Math.abs(num(o && o.totalWeight));
  var s = isOutDoc(o) ? saleOf(o) : buyOf(o);
  if (!s.has) return { has: false };
  var isIn = o.mode === 'in';
  return {
    has: true,
    kLabel1: isIn ? '采购金额（万元）' : '销售金额（万元）',
    kLabel2: isIn ? '采购单价（元/吨）' : '结算单价（元/吨）',
    kLabel3: isIn ? '供应商' : '业务经理',
    amt: wan3(s.amt),
    unit: w > 0 ? yuan2(s.amt / w) : '—',
    who: isIn ? String(o.party || '—') : (personName(o.salesLabel || o.salesManager) || '—'),
    quote: !isIn && s.basis === 'quote'
  };
}

function stTone(st) {
  if (!st) return '';
  if (st.code === 'canceled' || st.code === 'exception' || st.code === 'rejected' || st.code === 'unknown') return 'warn';
  return st.done ? 'done' : 'live';
}
function waitDays(st, now) {
  if (!st || st.done || !st.role || !st.enteredAt) return -1;
  var t = new Date(st.enteredAt).getTime();
  if (!isFinite(t)) return -1;
  var n = Math.floor((num(now) - t) / DAY_MS);
  return n < 0 ? 0 : n;
}
function stuckOf(st, now) { return waitDays(st, now) >= STUCK_DAYS; }
function mdOf(ts) {   // 北京时间 MM-DD
  var t = new Date(ts).getTime();
  if (!isFinite(t)) return '';
  var d = new Date(t + 8 * 3600000);
  return String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

// 单据时间线：按状态顺序排；已完成珠、当前珠（呼吸光效）、未到珠。每行：状态名／单号／日期／处理人；可点的带 go
function timeline(o, st, now) {
  var out = [];
  if (!o) return out;
  var cur = st && st.code || '';
  var isOut = o.mode === 'out';
  var code = String(o.code || '');
  var seq, idx;
  function stat(i) { return i < idx ? 'done' : (i === idx ? (st && st.done ? 'done' : 'cur') : 'wait'); }
  if (isOut) {
    // 中间的现场环节：服务端状态不是另外四个、又还在办（有岗位待处理）就是它；不在页面里另写它的状态码
    seq = ['keeper_export', 'field_mid', 'keeper_confirm', 'settle_pending', 'completed'];
    idx = seq.indexOf(cur);
    if (idx < 0 && st && !st.done && st.role && ['canceled', 'exception', 'rejected', 'unknown'].indexOf(cur) < 0) idx = 1;
    if (cur === 'completed') idx = seq.length - 1;
    if (idx < 0) idx = (o.saleSettleStatus === 'settled') ? seq.length - 1 : 0;
    var names = { 'keeper_export': '待库管导出', 'field_mid': '待现场核实', 'keeper_confirm': '待库管确认', 'settle_pending': '待销售结算', 'completed': '销售结算完成' };
    // 问804：走完的步骤用完成态措辞，不再写「待XX」（当前状态字典 state12 不动）
    var doneNames = { 'keeper_export': '库管已导出', 'field_mid': '现场已核实', 'keeper_confirm': '库管已确认', 'settle_pending': '销售已结算', 'completed': '销售结算完成' };
    if (o.planCode) out.push({ key: 'plan', name: '需用计划', no: String(o.planCode), date: '', who: '', st: 'done', go: 'plan' });
    seq.forEach(function (c, i) {
      var s = stat(i);
      var r = { key: c, name: s === 'done' ? doneNames[c] : ((i === idx && st && st.label && (c === cur || (c === 'field_mid' && !st.done))) ? st.label : names[c]), no: '', date: '', who: ROLE_NAME[ST_ROLE[c]] || '', st: s, go: '' };
      if (c === 'keeper_export') { r.no = code; r.date = String(o.date || ''); r.go = 'detail'; }
      if (c === 'settle_pending') { r.no = ''; }
      if (c === 'completed') { r.no = String(o.saleCode || ''); r.date = String(o.saleSettleDate || ''); r.who = ''; r.go = o.saleCode ? 'settle' : ''; }
      if (s === 'cur') {
        r.who = (st && st.roleName) || r.who;
        r.date = st && st.enteredAt ? mdOf(st.enteredAt) : r.date;
        var wd = waitDays(st, now);
        if (wd >= 0) { r.wait = wd; r.approx = !!(st && st.approx); }
      }
      out.push(r);
    });
  } else {
    seq = ['register', 'purchase_settle', 'completed'];
    idx = (cur === 'completed') ? 2 : 1;
    out.push({ key: 'register', name: o.mode === 'direct' ? '直发登记' : (o.source === 'settle' ? '结算单补录' : (o.source === 'field' ? '现场登记' : '发货表导入')), no: code, date: String(o.date || ''), who: '', st: 'done', go: 'detail' });
    var s2 = stat(1);
    var r2 = { key: 'purchase_settle', name: s2 === 'done' ? '采购已结算' : '待采购结算', no: '', date: '', who: ROLE_NAME.purchase, st: s2, go: '' };
    if (s2 === 'cur') { r2.who = (st && st.roleName) || r2.who; r2.date = st && st.enteredAt ? mdOf(st.enteredAt) : ''; var w2 = waitDays(st, now); if (w2 >= 0) { r2.wait = w2; r2.approx = !!(st && st.approx); } }
    out.push(r2);
    out.push({ key: 'completed', name: '已完成', no: '', date: '', who: '', st: stat(2), go: '' });
  }
  return out;
}

var GROSS_WHY = {
  FIFO_NOT_READY: '先进先出还没算通（库里有一张坏单），这一单先不出数',
  NO_ROWS: '先进先出里没找到本单的出库行',
  NO_CODE: '本单没有编号',
  BAD_NUM: '先进先出给出的数不是整数分',
  PENDING: '有一部分吨数还没配到入库批次，也估不出成本',
  PENDING_NO_SALE: '有一部分吨数没配到入库批次，且这部分没有售价',
  WEEK_PENDING: '本单所在周还没封存，分公司只看上一完整自然周封存之前的单',
  ERROR: '先进先出没算出来'
};
function grossText(g) {
  if (!g) return '—';
  if (g.status === 'ok' && g.grossFen !== null && g.grossFen !== undefined) return wan3(fen2yuan(g.grossFen) );
  return '—';
}

function lotLine(a, scope) {
  var t = (a.lot || '未配到') + ' ' + ton3(num(a.milli) / 1000) + ' 吨';
  if (!scope && a.fen !== undefined && a.fen !== null && num(a.milli) !== 0) {
    var per = fen2yuan(a.fen) / (num(a.milli) / 1000);
    t += ' × ' + yuan2(per) + ' 元/吨 ＝ ' + yuan2(fen2yuan(a.fen)) + ' 元';
  }
  if (scope && a.days !== null && a.days !== undefined) t += '，在库 ' + a.days + ' 天';
  if (a.est) t += '（估价）';
  if (a.kind && a.kind !== 'ok') t += '（' + (a.kind === 'SAME_DAY' ? '同日入库' : a.kind === 'UNPRICED' ? '无入库价' : a.kind === 'UNMATCHED' ? '没配到批次' : a.kind === 'COIL_EXCESS' ? '按最后一批进价' : a.kind === 'BORROW' ? '借货，由后到的一批补还' : a.kind) + '）';
  return t;
}

// 配次明细：全部批次逐行列出（不截断），各批吨数之和要等于本单出库吨；scope 真＝单位领导，不带每批的钱
function lotRows(g, scope, spec) {
  var rows = [], milli = 0;
  ((g && g.rows) || []).forEach(function (r) {
    if (spec && String(r.spec || '') !== spec) return;
    var as = r.allocs || [];
    if (!as.length && num(r.milli) > 0) {   // 直发单不走先进先出批次：整行吨数按本单入库价直接计成本
      milli += num(r.milli);
      rows.push({ spec: String(r.spec || ''), text: '直发 ' + ton3(num(r.milli) / 1000) + ' 吨，成本按本单入库价直接计，不配先进先出批次' });
      return;
    }
    as.forEach(function (a) {
      milli += num(a.milli);
      rows.push({ spec: String(r.spec || ''), text: lotLine(a, scope) });
    });
  });
  return { rows: rows, milli: milli };
}
// 点分规格行：该规格逐批配次（全部列出，吨数之和对本规格出库吨）
function specExplain(o, g, idx, scope) {
  var rs = lineRows(o), r = rs[idx];
  if (!r) return null;
  var out = { key: 'spec', title: r.spec + ' 配次', val: ton3(r.w), unit: '吨', why: '', src: '按入库先后配到的批次', lots: [], lotSum: '', lotOk: null };
  if (g && Array.isArray(g.rows) && g.rows.length) {
    var lr = lotRows(g, scope, r.spec);
    out.lots = lr.rows; out.lotSum = ton3(lr.milli / 1000); out.lotOk = Math.abs(lr.milli - Math.round(r.w * 1000)) < 1;
    out.why = '最早入库的批次先出；同日入库、没有入库价的批次会标出来，没有入库价的按价目表估价。';
  } else {
    out.why = '算不出时不拿估数顶，等先进先出能算通再出数。';
  }
  out.ws = clipWs(out.lots.length ? '最早入库的批次先出' : '算不出时不拿估数顶');
  return out;
}
var GROSS_SHORT = {
  FIFO_NOT_READY: '先进先出未算通', NO_ROWS: '没找到出库行', NO_CODE: '本单无编号', BAD_NUM: '数不是整数分',
  PENDING: '有吨数未配批次', PENDING_NO_SALE: '有吨数无售价', WEEK_PENDING: '本周未封存', ERROR: '没算出来'
};


// 问111-A：讲解层图形化。一句话 ws（≤28 字）、图形条 bar、出处芯片 src。
// bar.kind：stack 堆叠条、div 发散条、rank 排行条、prog 进度轴；segs 的 pct 是 0～100 的整数。
var WS_MAX = 28;
function clipWs(t) { t = String(t || ''); return t.length > WS_MAX ? t.slice(0, WS_MAX - 1) + '…' : t; }
function stackBar(items) {   // items: [[标签, 数值(元或吨), 显示文本]]
  var tot = items.reduce(function (a, b) { return a + Math.abs(b[1]); }, 0);
  if (!tot) return null;
  var segs = items.map(function (b, i) { return { lab: b[0], v: b[2], pct: Math.max(4, Math.round(Math.abs(b[1]) / tot * 100)), i: i % 4 }; });
  return { kind: 'stack', segs: segs };
}
function addLayer(out, key, c) {
  var rows = c.rows, w = c.w, sale = c.sale, buy = c.buy, o = c.o, g = c.g;
  var ws = '', bar = null;
  if (key === 'ton') {
    if (rows.length > 0 && rows.length <= 3) {
      if (rows.length > 1) bar = stackBar(rows.map(function (r) { return [r.spec, r.w, ton3(r.w)]; }));
    }
    ws = '以库房盖章的单为准，不是计划量';
  } else if (key === 'sale') {
    var pr = rows.filter(function (r) { return r.price !== null && r.w > 0; });
    if (pr.length > 1) bar = stackBar(pr.map(function (r) { return [r.spec, r.w * r.price, yuan2(r.w * r.price)]; }));
    var d = num(o.saleDiffAmount);
    ws = sale.basis === 'quote' ? '结算开出后，这里换成结算价合计' : (Math.abs(d) > 0.005 ? '结算价比报价合计' + (d > 0 ? '高 ' : '低 ') + yuan2(Math.abs(d)) + ' 元' : '结算价与报价合计一致');
  } else if (key === 'unit') {
    if (sale.has && w > 0 && buy.has) bar = { kind: 'rank', segs: [{ lab: '销售单价', v: yuan2(sale.amt / w), pct: 100 }, { lab: '采购单价', v: yuan2(buy.amt / w), pct: Math.max(4, Math.round(buy.amt / sale.amt * 100)) }] };
    ws = '指导价 − 103 就是采购价';
  } else if (key === 'gross') {
    if (g && g.status === 'ok') {
      var gy = fen2yuan(g.grossFen), sy = fen2yuan(g.saleFen), cy = fen2yuan(g.cogsFen);
      if (sy > 0) {
        if (gy >= 0) bar = { kind: 'stack', segs: [{ lab: '成本', v: yuan2(cy), pct: Math.max(4, Math.round(cy / sy * 100)), i: 0 }, { lab: '毛利', v: yuan2(gy), pct: Math.max(4, 100 - Math.round(cy / sy * 100)), i: 1 }] };
        else bar = { kind: 'div', segs: [{ lab: '亏损', v: yuan2(gy), pct: Math.min(100, Math.max(4, Math.round(-gy / sy * 100))), neg: true }] };
      }
      ws = '毛利率 ' + (sy ? (gy / sy * 100).toFixed(2) : '—') + ' %' + (gy < 0 ? '，亏损单须领导确认' : (g.estimated ? '，含估价' : ''));
    } else ws = '算不出时不拿估数顶';
  } else if (key === 'pay') {
    bar = { kind: 'prog', steps: [{ lab: '结算', on: !!sale.has && sale.basis !== 'quote' }, { lab: '回款', on: o.payStatus === 'paid' }] };
    ws = o.channel === 'external' ? '对外销售，先款后货记已回款' : (o.payStatus === 'paid' ? '先款后货，已回款' : '对内保供，未回款');
  } else if (key === 'inv') {
    bar = { kind: 'prog', steps: [{ lab: '结算', on: !!sale.has && sale.basis !== 'quote' }, { lab: '开票', on: o.saleInvoiceStatus === 'invoiced' }] };
    ws = o.saleInvoiceStatus === 'invoiced' ? '发票由业务经理在结算后标记' : '没标就是未开';
  } else if (key === 'buy') {
    var cp = rows.filter(function (r) { return r.cost !== null; });
    if (buy.has && cp.length > 0 && cp.length <= 3) {
      if (cp.length > 1) bar = stackBar(cp.map(function (r) { return [r.spec, r.cost, yuan2(r.cost)]; }));
    }
    ws = o.settleStatus === 'settled' ? '已采购结算，按结算价' : '还没结算，按指导价暂估';
  } else if (key === 'buyUnit') {
    ws = '指导价 − 103 就是采购价';
  } else if (key === 'settle') {
    bar = { kind: 'prog', steps: [{ lab: '入库', on: true }, { lab: '结算', on: o.settleStatus === 'settled' }] };
    ws = '没结算的行按指导价暂估';
  }
  if (bar) out.bar = bar;
  out.ws = clipWs(ws);
  return out;
}

// 讲解层：key ∈ ton／sale／unit／gross／pay／inv／buy／buyUnit／settle；ctx 带原单、毛利结果、岗位
function explain(key, ctx) {
  var o = ctx.o || {}, g = ctx.gross || null, rows = lineRows(o), w = Math.abs(num(o.totalWeight));
  var out = { key: key, title: '', val: '', unit: '', why: '', src: '', lots: [], lotSum: '', lotOk: null };
  var sale = saleOf(o), buy = buyOf(o);
  var specW = rows.map(function (r) { return r.spec + ' ' + ton3(r.w); }).join(' ＋ ');
  if (key === 'ton') {
    out.title = '吨数'; out.val = ton3(w); out.unit = '吨'; out.src = '库房盖章的出库单';
    out.why = '以库房盖章的单为准，不是计划量。' + (ctx.diff ? '与计划不一致的部分在差异事项里处理。' : '');
  } else if (key === 'sale') {
    out.title = '销售金额'; out.val = sale.has ? wan3(sale.amt) : '—'; out.unit = '万元'; out.src = sale.basis === 'quote' ? '业务经理开的报价（还没结算）' : '业务经理开的销售结算单';
    var parts = rows.filter(function (r) { return r.price !== null; }).map(function (r) { return r.spec + ' ' + ton3(r.w) + ' 吨 × ' + yuan2(r.price) + ' 元'; });
    var d = num(o.saleDiffAmount);
    out.why = sale.basis === 'quote' ? '销售结算开出之后，这里换成结算价合计。'
      : (Math.abs(d) > 0.005 ? '结算价比报价合计' + (d > 0 ? '高 ' : '低 ') + yuan2(Math.abs(d)) + ' 元' + (o.saleSettleNo ? '，结算单号 ' + o.saleSettleNo : '') + '。' : '结算价与报价合计一致' + (o.saleSettleNo ? '，结算单号 ' + o.saleSettleNo : '') + '。');
  } else if (key === 'unit') {
    out.title = '结算单价'; out.val = sale.has && w > 0 ? yuan2(sale.amt / w) : '—'; out.unit = '元/吨'; out.src = '销售结算金额除以库房盖章吨数';
    out.why = '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价，这个单价与采购价之差就是每吨的账面空间。';
  } else if (key === 'gross') {
    out.title = 'FIFO 毛利'; out.src = '销售金额，减去按入库先后配到的批次成本';
    out.unit = '万元';
    if (g && Array.isArray(g.rows)) { var lr = lotRows(g, ctx.scope); out.lots = lr.rows; out.lotSum = ton3(lr.milli / 1000); out.lotOk = Math.abs(lr.milli - Math.round(w * 1000)) < 1; }
    if (g && g.status === 'ok') {
      var gy = fen2yuan(g.grossFen), sy = fen2yuan(g.saleFen), cy = fen2yuan(g.cogsFen);
      out.val = wan3(gy);
      out.why = '毛利率 ' + (sy ? (gy / sy * 100).toFixed(2) : '—') + ' %。' + (g.estimated ? '含估价：有批次没有入库价，按价目表估。' : '') + (gy < 0 ? '本单账面为负，亏损单须领导确认。' : '') + '库存在领导审批完才核减，未来单不算在库。';
    } else {
      out.val = g && g.status === 'WEEK_PENDING' ? '待周结' : '—';
      out.why = '算不出时不拿估数顶，等先进先出能算通再出数。';
    }
  } else if (key === 'pay') {
    out.title = '回款'; out.src = '销售结算方式和先款后货规则';
    var paid = o.payStatus === 'paid';
    out.val = paid ? '已回款' : '未回款'; out.unit = '';
    var diff = num(o.saleDiffAmount);
    out.why = (o.channel === 'external' ? '本单结算方式为对外销售，按先款后货规则记为已回款。' : (paid ? '' : '本单不是对外销售（对内保供），未回款。'))
      + (paid && diff > 0.005 ? '结算价高出报价 ' + yuan2(diff) + ' 元，需补收。' : '') + '事前可以拦，事后只能记。';
  } else if (key === 'inv') {
    out.title = '销项发票'; out.src = '业务经理在销售结算后标记的销项发票';
    var inv = o.saleInvoiceStatus === 'invoiced';
    out.val = inv ? '已开票' : '未开票'; out.unit = '';
    out.why = inv ? '发票由业务经理在结算后标记。' : '销项发票由业务经理在销售结算之后标记，没标就是未开。';
  } else if (key === 'buy') {
    out.title = '采购金额'; out.val = buy.has ? wan3(buy.amt) : '—'; out.unit = '万元'; out.src = '入库单的各规格采购金额';
    var cp = rows.filter(function (r) { return r.cost !== null; }).map(function (r) { return r.spec + ' ' + yuan2(r.cost) + ' 元'; });
    out.why = o.settleStatus === 'settled' ? '已采购结算，按结算价。' : '还没采购结算，按指导价暂估。';
  } else if (key === 'buyUnit') {
    out.title = '采购单价'; out.val = buy.has && w > 0 ? yuan2(buy.amt / w) : '—'; out.unit = '元/吨'; out.src = '采购金额除以入库吨数';
    out.why = '指导价 − 103 就是采购价；价差 103 ＝ 93 到太原运费 ＋ 10 让价。';
  } else if (key === 'settle') {
    out.title = '结算'; out.src = '物采的采购结算';
    out.val = o.settleStatus === 'settled' ? '已结算' : o.settleStatus === 'part' ? '部分结算' : '未结算'; out.unit = '';
    out.why = '没结算的行按指导价暂估，结算后换成结算价。';
  }
  return addLayer(out, key, { rows: rows, w: w, sale: sale, buy: buy, o: o, g: g });
}

// 台账讲解层：点在库货值格（idx>=0 一个规格，-1 合计）。口径：先进先出，最早入库的批次先出；未来单不算在库；领导审批完才核减
function ledExplain(r) {
  var out = { key: 'led', title: '在库货值', val: '', unit: '万元', why: '', src: '库存台账和入库价', lots: [], lotSum: '', lotOk: null };
  if (r && r.total) {
    out.title = '在库货值合计'; out.val = r.amtW;
  } else if (r) {
    out.title = r.name + ' 在库货值'; out.val = r.amtW || '—';
  }
  out.why = '先进先出：最早入库的批次先出，剩下的是较新的批次。未来单不算在库；库存在领导审批完才核减。';
  out.ws = clipWs('先进先出，未来单不算在库');
  return out;
}

// 列表行的筛选标志：未回款（出库/直发、没作废、回款状态不是已回款）、卡住（没办完且在当前环节停够 STUCK_DAYS 天）
function flagsOf(o, st, now) {
  var live = o && o.voided !== true;
  return {
    unpaid: !!live && isOutDoc(o) && o.payStatus !== 'paid',
    stuck: !!live && stuckOf(st, now)
  };
}
// 列表顶部合计：销售和采购各加各的，不混加；选了规格时只加该规格的行金额
function sumMoney(rows, spec) {
  var sale = 0, buy = 0, hasSale = false, hasBuy = false;
  (rows || []).forEach(function (r) {
    if (!r || r.voided) return;
    if (spec) {
      (r.ia || []).forEach(function (x) { if (x.s === spec) { if (x.sale !== null) { sale += x.sale; hasSale = true; } if (x.buy !== null) { buy += x.buy; hasBuy = true; } } });
    } else {
      if (r.ms !== null && r.ms !== undefined) { sale += r.ms; hasSale = true; }
      if (r.mb !== null && r.mb !== undefined) { buy += r.mb; hasBuy = true; }
    }
  });
  return { sale: sale, buy: buy, hasSale: hasSale, hasBuy: hasBuy, saleText: wan3(sale), buyText: wan3(buy) };
}

module.exports = {
  STUCK_DAYS: STUCK_DAYS, ton3: ton3, yuan2: yuan2, wan3: wan3, saleOf: saleOf, buyOf: buyOf, rowMoney: rowMoney, personName: personName, lineRows: lineRows,
  stTone: stTone, waitDays: waitDays, stuckOf: stuckOf, timeline: timeline, explain: explain, lotLine: lotLine, grossText: grossText,
  GROSS_WHY: GROSS_WHY, mdOf: mdOf, isOutDoc: isOutDoc, lotRows: lotRows, ledExplain: ledExplain, specExplain: specExplain, GROSS_SHORT: GROSS_SHORT, sumMoney: sumMoney, flagsOf: flagsOf
};
