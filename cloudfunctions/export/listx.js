'use strict';
// 2026-10-15 E04：11 张列表页的「导出」——一律走本云函数的门禁，数据一律从 api 的同名读接口取（以调用人本人的身份）。
// 范围由 api 按调用人身份划好（业务经理只有自己名下、分公司只有本单位、客户公司隔离、库管不看钱），这里不另开口子、不自己查库，
// 只做三件事：本函数里再按岗位拦一道（第二道闸）、把 api 回的数排成表、库管一律不出钱的列。
// 依赖由调用方注入（api 调用器、价表库、规格键），lab 可直接用桩跑。

const n3 = v => { const x = Number(v); return (v === null || v === undefined || v === '' || !isFinite(x)) ? '' : Number(x.toFixed(3)); };   // 问894：没数不当 0，空着不显示
const n2 = v => require('./price.js').r2(v || 0);   // 2026-10-16 preflight 六十五：舍入走 price.js r2
const s = v => (v === undefined || v === null) ? '' : String(v);
const bjTime = v => { const t = new Date(v).getTime(); return t > 0 ? new Date(t + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : s(v); };
const SETTLE = { settled: '已结算', unsettled: '未结算', pending: '待结算' };

// 各列表的放行岗位（第二道闸；api 自己还有一道）。库管只放：库存（不带钱）、寄存余额和流水、钢厂库存、车辆。
const ROLES = {
  settle_todo: ['sales', 'boss', 'admin'],
  settle_done: ['purchase', 'boss', 'admin'],
  inv_todo: ['sales', 'boss', 'admin'],
  inv_done: ['sales', 'boss', 'admin'],   // 同 api qSaleInvoiceDone 的读角色（物采读不了，页面也不出入口）
  inventory: ['keeper', 'purchase', 'sales', 'boss', 'admin'],
  unit_bal: ['sales', 'boss', 'keeper', 'admin'],
  unit_flow: ['sales', 'boss', 'keeper', 'admin'],
  mill: ['keeper', 'purchase', 'sales', 'boss', 'admin'],
  profit: ['sales', 'admin'],   // 10-29 用户令：运维全部功能可用
  climit: ['boss', 'admin', 'sales'],   // 问736：业务经理只看额度
  prices: ['purchase', 'sales', 'boss', 'admin'],
  vehicle: ['keeper', 'purchase', 'sales', 'boss', 'admin']
};
const TITLE = {
  settle_todo: '待结算', settle_done: '已结算', inv_todo: '未开票', inv_done: '已开票', inventory: '库存',
  unit_bal: '寄存余额', unit_flow: '寄存流水', mill: '钢厂库存', profit: '在库规格毛利', climit: '授信额度', prices: '指导价', vehicle: '车辆'
};

function allowed(kind, role) { return Object.prototype.hasOwnProperty.call(ROLES, kind) && ROLES[kind].indexOf(role) >= 0; }

// 寄存分页取全（api 每页 ≤100，带游标）；中途一页失败整份不出，不导半份
async function pages(api, action, q) {
  const out = [];
  let cur = '';
  for (let n = 0; n < 200; n++) {
    const d = await api(action, Object.assign({}, q, cur ? { cursor: cur } : {}, { limit: 100 }));
    if (!d || !Array.isArray(d.rows)) throw new Error('数据没读完整，请重试');
    out.push.apply(out, d.rows);
    cur = d && d.nextCursor ? String(d.nextCursor) : '';
    if (!cur) return out;
  }
  throw new Error('记录太多，请缩小范围后再导');
}

// 问1004-84：行所属账本（'' ＝山晋自营；集采分公司、物资贸易总部各一本）；多本账的导出一本一页、不出合计
function bookOfOwner(u) { u = String(u || ''); return require('./orgunits.js').isConsignUnit(u) ? u : ''; }
// 返回 { name, head:[...], rows:[[...]], widths? }
async function build(kind, ev, ctx) {
  const api = ctx.api, role = ctx.role, noMoney = role === 'keeper';
  const t = TITLE[kind];
  if (kind === 'settle_todo') {
    const l = await api('qSaleUnsettled', {});
    if (!Array.isArray(l)) throw new Error('数据没读完整，请重试');
    const rows = [];
    l.forEach(o => (Array.isArray(o.items) ? o.items : []).forEach(it => rows.push([s(o.code), s(o.date), s(o.party), s(it.spec), n3(it.weight), n2(it.quote)])));
    return { name: t, head: ['单号', '日期', '客户', '规格', '吨数', '售价（元/吨）'], rows };
  }
  if (kind === 'settle_done') {
    const l = await api('qSettled', {});
    if (!Array.isArray(l)) throw new Error('数据没读完整，请重试');
    const rows = [];
    l.forEach(o => (Array.isArray(o.items) ? o.items : []).forEach((it, k) => rows.push([s(o.code), s(o.date), s(o.party || o.supplier), s(it.spec), n3(it.weight), s(SETTLE[o.settleStatus] || o.settleStatus), s(it.checkStatus), it.checkDiff === undefined || it.checkDiff === null ? '' : n3(it.checkDiff), k === 0 ? n2(o.totalCost) : ''])));
    return { name: t, head: ['单号', '日期', '往来单位', '规格', '吨数', '结算状态', '核对', '核对差额', '单据成本合计（元）'], rows };
  }
  if (kind === 'inv_todo') {
    let l = await api('qSaleUninvoiced', {});
    if (!Array.isArray(l)) throw new Error('数据没读完整，请重试');
    // 2026-10-15 与页面列表一致：页面按购买方筛过（认出≥4 字且筛得到）就只导筛出来的；筛不到退回全量，同页面。只缩小不放大
    const key = typeof ev.buyer === 'string' ? ev.buyer.replace(/[（）()]/g, '') : '';
    if (key.length >= 4) {
      const hit = l.filter(o => { const p = String(o.party || '').replace(/[（）()]/g, ''); return !!p && (p.indexOf(key) >= 0 || key.indexOf(p) >= 0); });
      if (hit.length) l = hit;
    }
    return { name: t, head: ['单号', '日期', '客户', '吨数', '金额（元）'], rows: l.map(o => [s(o.code), s(o.date), s(o.party), n3(o.weight), n2(o.amount)]), bk: l.map(o => bookOfOwner(o.stockOwner)) };   // 问1004-84：bk＝每行所属账本，多本时分页
  }
  if (kind === 'inv_done') {
    const l = await api('qSaleInvoiceDone', {});
    if (!Array.isArray(l)) throw new Error('数据没读完整，请重试');
    return { name: t, head: ['发票号', '日期', '购买方', '含税金额（元）', '单数'], rows: l.map(v => [s(v.no), s(v.date), s(v.buyer), v.inc === undefined ? s(v.incText) : n2(v.inc), v.n === undefined ? '' : Number(v.n)]) };
  }
  if (kind === 'unit_bal') {
    const unit = typeof ev.unit === 'string' ? ev.unit : '';
    const l = await pages(api, 'qUnitStockBal', unit ? { unit } : {});
    return { bk: l.map(b => bookOfOwner(b.unit)), name: t, head: ['单位', '规格', '账面件数', '账面吨', '占用件数', '占用吨', '在途件数', '在途吨', '冻结件数', '冻结吨', '可用件数', '可用吨'],
      rows: l.map(b => [s(b.unit), s(b.spec), Number(b.bookPieces || 0), n3(b.book), Number(b.reservedPieces || 0), n3(b.reserved), Number(b.inTransitPieces || 0), n3(b.inTransit), Number(b.frozenPieces || 0), n3(b.frozen), Number(b.availablePieces || 0), n3(b.available)]) };
  }
  if (kind === 'unit_flow') {
    const unit = typeof ev.unit === 'string' ? ev.unit : '';
    const l = await pages(api, 'qUnitStockLedger', { unit });
    const KIND = { in: '入库', out: '出库', fix: '更正', open: '期初' };
    return { name: t, head: ['时间', '单位', '类型', '规格', '件数', '吨数', '单号', '车号', '经手人', '说明'],
      rows: l.map(x => [bjTime(x.at), s(x.unit), s(x.kind === 'confirm' ? (x.direction === 'out' ? '出库' : x.direction === 'in' ? '入库' : '记账') : (KIND[x.kind] || (x.direction === 'out' ? '出库' : x.direction === 'in' ? '入库' : '记账'))), s(x.spec), (x.direction === 'out' ? -1 : 1) * Number(x.pieces || 0), (n3(x.weight) === '' ? '' : (x.direction === 'out' ? -1 : 1) * n3(x.weight)), s(x.code), s(x.truck), s(x.byName), s(x.reason)]) };
  }
  if (kind === 'mill') {
    const d = await api('qMillStock', {});
    if (!d || !Array.isArray(d.rows)) throw new Error('数据没读完整，请重试');
    return { name: t, head: ['类别', '品名', '库存（件）', '厂内400E', '厂内500E', '太原', '截至'],
      rows: d.rows.map(r => [s(r.cat), s(r.name), r.stock === undefined ? '' : n3(r.stock), r.e4 === undefined ? '' : n3(r.e4), r.e5 === undefined ? '' : n3(r.e5), r.ty === undefined ? '' : n3(r.ty), s(d.asOf)]) };
  }
  if (kind === 'profit') {
    const d = await api('qQuoteStock', {});
    if (!d || !Array.isArray(d.rows)) throw new Error('数据没读完整，请重试');
    return { name: t, head: ['规格', '在库吨', '指导价（元/吨）', '截至'], rows: d.rows.map(r => [s(r.spec), n3(r.tons), Number(r.guide) > 0 ? n2(r.guide) : '', s(d.asOf)]) };
  }
  if (kind === 'climit') {
    const d = await api('getConfig', {});
    if (!d || d.canSeeBatch !== true) throw new Error('无权限或不存在');
    const lim = Number(d.fundLimit);
    if (!Number.isFinite(lim)) throw new Error('额度暂不可用');
    const rows = [['预付额度合计（元）', '', n2(lim), '']];   // 问869-X1：合计金额放「金额（元）」列，原先落在「日期」列
    (Array.isArray(d.fundBatches) ? d.fundBatches : []).forEach(b => rows.push(['批次', s(b.date || b.at || b.day), n2(b.amount !== undefined ? b.amount : b.amt), s(b.byName || b.note || '')]));
    return { name: t, head: ['项目', '日期', '金额（元）', '经手人/备注'], rows };
  }
  if (kind === 'prices') {
    const docs = await api('qPrices', {});
    if (!Array.isArray(docs)) throw new Error('数据没读完整，请重试');
    const rows = [];
    ctx.PRICE.expandPrices(docs).sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(p => rows.push([s(p.date), s(p.category), s(p.label), s(p.diameter), p.mill === undefined ? '' : n2(p.mill), p.net === undefined ? '' : n2(p.net), p.price === undefined ? '' : n2(p.price)]));
    return { name: t, head: ['报价日期', '品类', '名称', '直径', '厂价', '净价', '指导价'], rows };
  }
  if (kind === 'vehicle') {
    const truck = typeof ev.truck === 'string' ? ev.truck.trim() : '';
    if (!truck) throw new Error('请先查车号');
    const days = Math.max(1, Math.min(365, Math.floor(Number(ev.days) || 90)));
    const d = await api('qVehicle', { truck, days });
    if (!d || !Array.isArray(d.trips)) throw new Error('数据没读完整，请重试');
    const rows = [];
    d.trips.forEach(tp => (Array.isArray(tp.rows) && tp.rows.length ? tp.rows : [{}]).forEach((r, k) => rows.push([s(tp.date), tp.dir === 'in' ? '进' : '出', s(tp.code), s(tp.party), s(r.spec), r.plan === undefined ? '' : Number(r.plan), r.act === null || r.act === undefined ? '' : Number(r.act), k === 0 ? n3(tp.weight) : '', s(tp.state), s(tp.dest), s(tp.driver), s(truck)])));
    return { name: t + '-' + truck, head: ['日期', '进出', '单号', '往来单位', '规格', '计划件数', '实际件数', '吨数', '状态', '去向', '司机', '车号'], rows };
  }
  if (kind === 'inventory') {
    const [orders, docs] = await Promise.all([api('qOrders', {}), api('qPrices', {})]);
    if (!Array.isArray(orders) || !Array.isArray(docs)) throw new Error('数据没读完整，请重试');
    const prices = ctx.PRICE.expandPrices(docs).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    // 问1172：整份单据同属一个寄存账（本部／集采）时清货主标记再进 FIFO（同 api ownerWorthBySpec）；混有自营单的不清
    const ow1172 = {}; orders.forEach(o => { ow1172[String((o && o.stockOwner) || '')] = true; });
    const fifoOrd = orders, bk1201 = Object.keys(ow1172).length === 1 ? Object.keys(ow1172)[0] : '';   // 问1201：不再清货主标记；整份属一个账就按该账算，混账按自营（待问1186 切换条落地后跟所选账）
    let rem;
    if (orders.some(o => o && o._trim)) {
      // 分公司/科室领导拿到的入库单裁过（没进价）：与页面一样改用服务端按真实进价算好的汇总
      const uc = await api('qUnitCost', { today: ctx.today, fb: true });
      rem = uc && uc.rem && uc.rem.all;
      if (!rem) throw new Error('库存数据没读完整，请重试');
    } else rem = ctx.PRICE.stockRemain(fifoOrd, prices, undefined, bk1201);
    // 2026-10-16 S1：业务经理（贸易分公司）手里只有自己的出库，自算结存虚高——吨数改用服务端全库聚合 specAgg（只有吨，无钱）
    // 问894续H4：在库成本不再按吨比例缩放（那是均价法，不是先进先出）。成本取 ctx.bookRem（调用方按全库先进先出算好的剩余），
    //   且只在它的在库吨、超卖吨与 specAgg 对得上（容差 0.0005）时采信；对不上或没给，该规格成本印「待核」，不拿均价顶
    if (role === 'sales') {
      const st = await api('qStock', {});
      const ag = st && (st.data || st);
      if (!ag || !Array.isArray(ag.specAgg)) throw new Error('库存数据没读完整，请重试');
      const ph = {};
      ag.specAgg.forEach(r => { const k = ctx.specKey(ctx.normSpec(r._id)); if (!k) return; ph[k] = (ph[k] || 0) + (r.inW || 0) - (r.outW || 0); });
      const br = ctx.bookRem || null, nr = {};
      Object.keys(Object.assign({}, rem, ph)).forEach(k => {
        const net = Number((ph[k] || 0).toFixed(3)), bal = Math.max(0, net), ov = Math.max(0, -net), b = br && br[k];
        const ok = !!b && Math.abs(Number(b.weight || 0) - bal) <= 0.0005 && Math.abs(Number(b.over || 0) - ov) <= 0.0005;
        nr[k] = ok ? { weight: bal, over: ov, cost: Number(b.cost || 0), pricedW: Number(b.pricedW || 0) }
          : { weight: bal, over: ov, cost: null, pricedW: 0, costPend: bal > 0.0005 };
      });
      rem = nr;
    }
    const nameOf = {};
    orders.forEach(o => (o.items || []).forEach(it => { const k = ctx.specKey(ctx.normSpec(it.spec)); if (k && !nameOf[k]) nameOf[k] = s(it.spec); }));
    const keys = Object.keys(rem || {}).filter(k => { const r = rem[k] || {}; return Number(r.weight || 0) > 0.0005 || Number(r.over || 0) > 0.0005; });
    keys.sort();
    // 问1093-06 退回一（问887）：同规格不同批次逐批列出——入库日、入库单号、剩余吨、采购价、库龄；规格行保留合计，不加均价（问448）
    //   采购价走先进先出剩余层（与看板同口径）；没取到价的批次单列「待核」，不编数；库管（noMoney）不出价，单号、库龄照出
    //   批次层来源：库管／公司领导等拿到完整入库单的，本地按先进先出排；业务经理或入库单被裁过的，用调用方按全库排好的 bookPool，且只在该规格剩余吨对得上时采信
    let pool = null;
    if (role === 'sales' || orders.some(o => o && o._trim)) pool = ctx.bookPool || null;
    else pool = ctx.PRICE.stockLayers(fifoOrd, prices, undefined, bk1201);
    const ageOf = d => { const a = Date.parse(String(d || '') + 'T00:00:00+08:00'), z = Date.parse(String(ctx.today || '') + 'T00:00:00+08:00'); return isNaN(a) || isNaN(z) ? '' : Math.max(0, Math.round((z - a) / 86400000)); };
    const lotsOf = k => {
      const g = pool && pool.specs && pool.specs[k];
      if (!g || !Array.isArray(g.layers)) return [];
      const sum = g.layers.reduce((x, L) => x + Math.max(0, L.leftMilli || 0), 0) / 1000;
      return Math.abs(sum - Number((rem[k] || {}).weight || 0)) <= 0.0005 ? g.layers : [];
    };
    const head = noMoney ? ['规格', '入库日', '入库单号', '剩余吨', '库龄（天）', '在库吨', '超卖吨']
      : ['规格', '入库日', '入库单号', '剩余吨', '采购价（元/吨）', '库龄（天）', '在库吨', '超卖吨', '未计价吨', '在库成本（元）'];   // 问448：用户令不要均价，只留在库成本；问894续M11：成本只含取到价的吨，没取到价的吨单列「未计价吨」
    const rows = [];
    keys.forEach(k => {
      const r = rem[k], w = n3(r.weight);
      const pend = r.costPend ? Number(r.weight || 0) : (r.unpricedW !== undefined ? Number(r.unpricedW || 0) : Math.max(0, Number(r.weight || 0) - Number(r.pricedW || 0)));
      rows.push(noMoney ? [nameOf[k] || k, '', '', '', '', w, n3(r.over)]
        : [nameOf[k] || k, '', '', '', '', '', w, n3(r.over), pend > 0.0005 ? n3(pend) : '', r.cost === null || r.cost === undefined ? '—' : n2(r.cost)]);
      lotsOf(k).forEach(L => {
        const priced = L.leftFen !== null && L.leftFen !== undefined && Number(L.unit) > 0;
        const age = L.date ? ageOf(L.date) : '';
        if (noMoney) rows.push(['', L.date || '更早', L.code || '', n3(L.leftMilli / 1000), age, '', '']);
        else rows.push(['', L.date || '更早', L.code || '', n3(L.leftMilli / 1000), priced ? (L.est ? n2(L.unit) + '（暂估）' : n2(L.unit)) : '—', age, '', '', '', '']);
      });
    });
    return { name: t, head, rows };
  }
  throw new Error('不认识的导出');
}

module.exports = { ROLES, TITLE, allowed, build };
