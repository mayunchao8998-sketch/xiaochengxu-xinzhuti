// -*- coding: utf-8 -*-
// 问597 集采分公司、物资贸易总部：每个客户两本账——「预付」「赊销」。贸易（山晋国贸）不进这里，照旧走 climit／先款后货。
// 哪些单位用这一套＝orgunits 配置 payTerm:true 的单位（OU.unitPayTerm），这里不手写单位名。
// 口径（问597 已裁定）：
//   预付：可用＝已打款−已占用；已占用＝已出库已用＋待审批＋已批未出。
//   赊销：可用＝额度−（已占用＋应收）；额度由两类领导和运维设。
//   接近：可用低于本账总数 10%（预付按已打款，赊销按额度）；可用为负即超额。
// 时点：提交即占用（待审批）；驳回、撤回、作废即释放（按计划状态算，不另记流水）；
//   出库后预付转已用（ar_entries 里现金单的 fund 流水）、赊销转应收（ar_entries 里赊销单的 ship／adjust／fund，按 arcalc 冲抵后的余额）。
// 集合：cust_books（单位＋客户一份：赊销额度及改动历史）、cust_pays（打款批次，只追加）、cust_pay_keys（凭证号占位，问658-3）。都只走云函数。
// 隔离：每条都带 ownerUnit；看哪本账由服务端按人定（d.ownUnit），员工传别家单位、别家客户一律只得本账或被拒。
const crypto = require('crypto');
const C = require('./arcalc.js');
const OU = require('./orgunits.js');
const EC = require('./ensurecol.js');
const BK = 'cust_books';
const PY = 'cust_pays';
const ABANDON_MS = 30000;  // 写打款前占位已满 30 秒：放弃本笔
// 租约 LEASE_MS 必须大于云函数超时（api/config.json 的 timeout，现 20 秒；JSON 里不能写注释，故记在此）：改超时前先核租约，ABANDON_MS 也要小于 LEASE_MS
const LEASE_MS = 60000;   // 占位租约：60 秒内的空占位当作那笔打款还在路上，不许接管
const PK = 'cust_pay_keys';   // 问658-3 凭证号占位（固定 _id，add 重复即失败）
const E = 'ar_entries';
const NEWCOL = [BK, PY, PK];   // 问686-③：本版新集合，首次使用不存在就自动建（ensurecol.js）
const PAGE = 1000;
const NEAR = 0.1;
const OCC = ['customer_submitted', 'pending'];          // 待审批：提交即占用
const LIVE = ['approved', 'locked', 'done', 'closed'];   // 已批：未出部分占用，出了的转已用／应收
const GONE = { rejected: '已驳回', canceled: '已撤回' };  // 已释放

function sha(s) { return crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 32); }
function s_(v) { return String(v == null ? '' : v).trim(); }
function idsOf(me) { return [me._openid, me.uid, me.oldOpenid].concat(me.retiredOpenids || []).filter(Boolean).map(String); }
function vkeyOf(v) { return C.ckNorm(v).toUpperCase(); }   // 凭证号比对口径：全半角、大小写、空白不同写法算同一个
function wan3(f) { return Number((Number(f || 0) / 1e6).toFixed(3)); }
function units() { return C.AR_UNITS.filter(function (u) { return OU.unitPayTerm(u); }); }
function wxDone(o) { return !!o && (['kconfirm', 'done', 'recheck'].indexOf(String(o.wxStatus || '')) >= 0 || o.wbConfirmed === true); }
// 计划金额（分）：批准后以快照里的批准价为准，没快照用录入时的报价
function planAmtFen(p) {
  const rows = p && p.arSnap && Array.isArray(p.arSnap.rows) && p.arSnap.rows.length ? p.arSnap.rows.map(function (r) { return { w: r.weight, pr: r.price }; })
    : ((p && p.rows) || []).map(function (r) { return { w: r.weight, pr: r.quotePrice }; });
  return rows.reduce(function (a, r) { const w = Number(r.w) || 0, pr = Number(r.pr) || 0; return a + (w > 0 && pr > 0 ? C.fen(w * pr) : 0); }, 0);
}
function bookOf(p) { return p && (p.payTerm === 'cash' || p.payTerm === 'credit') ? p.payTerm : ''; }
function flagOf(avail, base) { return avail < 0 ? 'over' : (base > 0 && avail < base * NEAR ? 'near' : ''); }

const HQ_BOOK = '物资贸易总部';
const isTradeSales = function (me) { return !!me && me.role === 'sales' && String(me.orgUnit || '').trim() === '贸易分公司'; };   // 问1305-55
// d：{ db, now, ownUnit(me)→本单位或空串, canEdit(me)→两类领导和运维 }
function create(d) {
  const db = d.db, _ = d.db.command;
  const now = d.now || (() => new Date());
  const today = function () { return C.ymd(now()); };

  async function readAll(col, where) {
    const out = [];
    for (let i = 0; i < 200; i++) {
      const q = function () { return db.collection(col).where(where).orderBy('_id', 'asc').skip(i * PAGE).limit(PAGE).get(); };
      const r = NEWCOL.indexOf(col) >= 0 ? await EC.withCol(db, col, q) : await q();
      const rows = r.data || [];
      out.push.apply(out, rows);
      if (rows.length < PAGE) break;
    }
    return out;
  }
  async function addOnce(col, doc) {
    try { await (NEWCOL.indexOf(col) >= 0 ? EC.withCol(db, col, function () { return db.collection(col).add({ data: doc }); }) : db.collection(col).add({ data: doc })); return true; } catch (e) {
      if (e && e.colCreateFailed) throw e;   // 建集合失败不能当「重复」吞掉
      if (EC.absent(e)) throw e;   // 「not exist」含 exist，原正则会把集合不存在当重复
      if (/duplicate|exist|conflict|-502001|-502003/i.test(String(e && (e.message || e.errMsg || e)))) return false;
      throw e;
    }
  }
  const bookId = function (unit, ck) { return 'cb_' + sha(unit + '|' + ck); };

  // ---------- 算账：一个单位（可只算一个客户）的两本账与占用明细 ----------
  async function load(unit, ck) {
    const w = ck ? { ownerUnit: unit, customerKey: ck } : { ownerUnit: unit };
    const books = await readAll(BK, w), pays = await readAll(PY, w), ents = await readAll(E, w);
    const plans = (await readAll('plans', { stockOwner: unit, payTerm: _.in(['cash', 'credit']) })).filter(function (p) { return !ck || C.ckNorm(p.customerName) === ck; });
    const live = plans.filter(function (p) { return LIVE.indexOf(p.status) >= 0; }).map(function (p) { return String(p._id); });
    const orders = [];
    for (let i = 0; i < live.length; i += 100) orders.push.apply(orders, await readAll('orders', { stockOwner: unit, mode: 'out', planId: _.in(live.slice(i, i + 100)) }));
    return { books: books, pays: pays, ents: ents, plans: plans, orders: orders };
  }
  function blank(ck, name) {
    return { customerKey: ck, customerName: name || ck, limitFen: 0, paidFen: 0, usedFen: 0, occCashFen: 0, occCreditFen: 0, arFen: 0, pays: [], items: [], ents: [] };
  }
  function compute(raw, excludeId, selfId) {
    const m = new Map();
    // 问1309-d5996：落库后复核只数「比本单早」的在途单（创建时间早；同时刻 _id 小者在前），两张并发单必留最早一张、撤后一张；只用于新建路径（opt.earlier），且只跳过「更晚且仍待审批」的单，晚建但已批／在途的照数（审核令：重提的旧单不得借此绕过占额）
    const tOf = function (p) { return p && p.createTime ? (new Date(p.createTime).getTime() || 0) : 0; };
    const me0 = selfId ? raw.plans.find(function (p) { return String(p._id) === String(selfId); }) : null;
    const t0 = tOf(me0);
    const get = function (ck, name) { if (!ck) return null; let x = m.get(ck); if (!x) { x = blank(ck, name); m.set(ck, x); } else if (name && x.customerName === ck) x.customerName = name; return x; };
    raw.books.forEach(function (b) { const x = get(b.customerKey, b.customerName); if (x) x.limitFen = Math.max(0, Number(b.limitFen) || 0); });
    raw.pays.forEach(function (p) { const x = get(p.customerKey, p.customerName); if (!x) return; x.paidFen += Number(p.amountFen) || 0; x.pays.push({ id: p._id, payDate: s_(p.payDate), amountFen: Number(p.amountFen) || 0, voucherNo: s_(p.voucherNo), byName: s_(p.byName) }); });
    raw.ents.forEach(function (e) { const x = get(e.customerKey, e.customerName); if (x) x.ents.push(e); });
    const ordBy = new Map(); raw.orders.forEach(function (o) { const k = s_(o.planId); if (!ordBy.has(k)) ordBy.set(k, []); ordBy.get(k).push(o); });
    const shipBy = new Map(); raw.ents.forEach(function (e) { if (e.kind === 'pay' || !e.planId) return; shipBy.set(String(e.planId), (shipBy.get(String(e.planId)) || 0) + (Number(e.amountFen) || 0)); });
    raw.plans.forEach(function (p) {
      const id = String(p._id); if (excludeId && id === String(excludeId)) return;
      if (me0 && OCC.indexOf(p.status) >= 0 && id !== String(selfId) && (tOf(p) > t0 || (tOf(p) === t0 && id > String(selfId)))) return;
      const ck = C.ckNorm(p.customerName), x = get(ck, s_(p.customerName)); if (!x) return;
      const book = bookOf(p), amt = planAmtFen(p);
      let occ = 0, st = '';
      if (OCC.indexOf(p.status) >= 0) { occ = amt; st = '待审批'; }
      else if (LIVE.indexOf(p.status) >= 0) {
        const os = (ordBy.get(id) || []).filter(function (o) { return o.voided !== true; });
        const finished = p.status === 'done' || p.status === 'closed' || (os.length > 0 && os.every(wxDone));
        occ = finished ? 0 : Math.max(0, amt - (shipBy.get(id) || 0));
        st = occ > 0 ? '已批未出' : (book === 'cash' ? '已用' : '已出未结');
      } else if (GONE[p.status]) st = GONE[p.status];
      else return;
      if (book === 'cash') x.occCashFen += occ; else x.occCreditFen += occ;
      x.items.push({ sid: s_(p.salesOpenid), planId: id, code: s_(p.schemeCode || p.code || id), book: book, status: st, gone: !!GONE[p.status], weight: Number(p.totalWeight) || 0, amountFen: amt, occFen: occ, at: p.createTime ? new Date(p.createTime).getTime() || 0 : 0 });
    });
    const out = [];
    m.forEach(function (x) {
      const es = x.ents;
      x.usedFen = es.reduce(function (a, e) { return a + (e.kind === 'fund' && e.payTerm === 'cash' ? Number(e.amountFen) || 0 : 0); }, 0);
      const arEs = es.filter(function (e) { return !(e.kind === 'fund' && e.payTerm === 'cash'); });
      x.arFen = arEs.length ? Math.max(0, C.customerState(arEs, today(), { invDates: {} }).balanceFen) : 0;
      delete x.ents;
      out.push(x);
    });
    return out;
  }
  function shape(x) {
    const pOcc = x.usedFen + x.occCashFen, pAv = x.paidFen - pOcc;
    const cOcc = x.occCreditFen + x.arFen, cAv = x.limitFen - cOcc;
    const pf = flagOf(pAv, x.paidFen), cf = flagOf(cAv, x.limitFen);
    return {
      customerKey: x.customerKey, customerName: x.customerName,
      prepay: { paidFen: x.paidFen, usedFen: x.usedFen, occFen: pOcc, availFen: pAv, flag: pf },
      credit: { limitFen: x.limitFen, occFen: cOcc, arFen: x.arFen, availFen: cAv, flag: cf },
      flag: pf === 'over' || cf === 'over' ? 'over' : (pf === 'near' || cf === 'near' ? 'near' : '')
    };
  }
  function availOf(sh, book) { return book === 'credit' ? sh.credit.availFen : sh.prepay.availFen; }

  // ---------- 谁看哪本账 ----------
  // 返回 { unit, mineOnly, mine:Set, canEdit } 或 { err }。员工（本单位领导、业务经理）一律锁本单位，传什么单位都不理
  async function scope(me, e) {
    if (!me || me.status !== 'active') return { err: '账号未启用' };
    const us = units(), own = s_(d.ownUnit(me));
    if (d.canEdit(me)) {
      const u = s_(e && (e.ownerUnit || e.book));
      if (us.indexOf(u) < 0) return { err: '请选集采分公司或物资贸易总部' };
      return { unit: u, mineOnly: false, canEdit: true };
    }
    // 问1305-55（问736：业务经理只看不改、本人名下）：贸易分公司业务经理只读看本部账里指定给他本人的名下客户额度；集采不开，设额度、记打款仍只给两类领导和运维
    if (isTradeSales(me)) {
      const u = s_(e && (e.ownerUnit || e.book));
      if (u && u !== HQ_BOOK) return { err: '没有权限看客户额度' };
      const ids = idsOf(me);
      const bs = await readAll(BK, { ownerUnit: HQ_BOOK, mgrOpenid: _.in(ids) });
      return { unit: HQ_BOOK, mineOnly: true, canEdit: false, mine: new Set(bs.map(function (b) { return s_(b.customerKey); }).filter(Boolean)), ids: ids };
    }
    if (!own || us.indexOf(own) < 0) return { err: '没有权限看客户额度' };
    if (me.role === 'boss') return { unit: own, mineOnly: false, canEdit: false };
    if (me.role !== 'sales') return { err: '没有权限看客户额度' };
    // 问641①：客户归属只认客户档（cust_books）里领导／运维指定的负责业务经理（mgrOpenid），不按提过单、出过库推断
    const ids = idsOf(me);
    const bs = await readAll(BK, { ownerUnit: own, mgrOpenid: _.in(ids) });
    const mine = new Set(bs.map(function (b) { return s_(b.customerKey); }).filter(Boolean));
    return { unit: own, mineOnly: true, canEdit: false, mine: mine, ids: ids };
  }
  // 问678③：能不能记打款——两类领导和运维，或集采分公司领导（只本单位）；前端据此显示「记一笔」
  const payOk = function (me, sc) { return !!sc.canEdit || (!!d.canPay && !sc.mineOnly && !!d.canPay(me)); };
  const FAIL = function (m) { return { ok: false, msg: m }; };
  const OK = function (x) { return { ok: true, data: x === undefined ? null : x }; };

  // 问1231-02：自营（山晋国贸）这本账——客户额度只有「先款后货」一种：客户预付台账里货主为空（自营）的流水，按客户公司汇总（已打款＝存入、已占用＝占用−释放、可用＝差）；
  //   没有赊销额度、没有应收（章程：先款后货，不做应收类），credit 一块全 0 并带 noCredit；只给两类领导和运维（同集采、本部的额度口径），只读，不开记打款、设额度。
  //   台账读不全或数对不上的客户不出部分数、不当 0，只计进 summary.unknown。
  const SELF = 'self';
  async function selfBooks(me) {
    if (!me || me.status !== 'active') return FAIL('账号未启用');
    const tradeSales = !d.canEdit(me) && isTradeSales(me);   // 问1305-55：贸易分公司业务经理只读看名下客户的山晋自营额度
    if (!d.canEdit(me) && !tradeSales) return FAIL('没有权限看客户额度');
    const CC = require('./custcredit.js');
    let rows = [];
    // 货主为空＝自营；没有 stockOwner 字段的老流水也是自营（同 custcredit.bookRows 口径）
    try { rows = (await readAll(CC.COLL, {})).filter(function (r) { return r && s_(r.stockOwner) === ''; }); } catch (err) { if (!(err && (err.errCode === -502005 || /collection not exist/i.test(String(err.message || ''))))) throw err; rows = []; }
    const by = new Map(); rows.forEach(function (r) { const k = s_(r && r.companyKey); if (!k) return; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    const nm = new Map();
    if (by.size) (await readAll('users', { role: 'guest' })).forEach(function (u) { const c = s_(u.company), k = s_(u.companyKey) || c; if (c && k && !nm.has(k)) nm.set(k, c); });
    if (tradeSales) {   // 名下客户＝自营计划（货主为空）里 salesOpenid 是他本人的客户公司；别人的客户不出行、也不进未核计数
      const mineCk = new Set((await readAll('plans', { salesOpenid: _.in(idsOf(me)) })).filter(function (p) { return !s_(p.stockOwner); }).map(function (p) { return C.ckNorm(p.customerName); }).filter(Boolean));
      Array.from(by.keys()).forEach(function (k) { if (!mineCk.has(C.ckNorm(k)) && !mineCk.has(C.ckNorm(nm.get(k) || ''))) by.delete(k); });
    }
    const out = []; let unknown = 0;
    by.forEach(function (rs, k) {
      const sm = CC.summarize(rs, k);
      if (sm.state !== 'ok') { unknown++; return; }
      const pAv = sm.availableFen;
      out.push({ customerKey: k, customerName: nm.get(k) || k,
        prepay: { paidFen: sm.prepaidFen, usedFen: 0, occFen: sm.occupiedFen, availFen: pAv, flag: flagOf(pAv, sm.prepaidFen) },
        credit: { limitFen: 0, occFen: 0, arFen: 0, availFen: 0, flag: '' }, noCredit: true });
    });
    out.sort(function (a, b) { const o = { over: 0, near: 1, '': 2 }; return o[a.prepay.flag] - o[b.prepay.flag] || String(a.customerKey).localeCompare(String(b.customerKey)); });
    return OK({ ownerUnit: SELF, selfBook: true, mineOnly: tradeSales, canEdit: !tradeSales, canPay: false, rows: out,
      summary: { n: out.length, over: out.filter(function (r) { return r.prepay.flag === 'over'; }).length, near: out.filter(function (r) { return r.prepay.flag === 'near'; }).length, unknown: unknown } });
  }
  async function qCustBooks(me, e) {
    if (s_(e && (e.ownerUnit || e.book)) === SELF) return selfBooks(me);
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    let rows = compute(await load(sc.unit, '')).map(shape);
    if (sc.mineOnly) rows = rows.filter(function (r) { return sc.mine.has(r.customerKey); });
    rows.sort(function (a, b) { const o = { over: 0, near: 1, '': 2 }; return o[a.flag] - o[b.flag] || String(a.customerKey).localeCompare(String(b.customerKey)); });
    return OK({ ownerUnit: sc.unit, mineOnly: sc.mineOnly, canEdit: sc.canEdit, canPay: payOk(me, sc), rows: rows,
      summary: { n: rows.length, over: rows.filter(function (r) { return r.flag === 'over'; }).length, near: rows.filter(function (r) { return r.flag === 'near'; }).length } });
  }
  async function qCustBook(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = C.ckNorm(e && e.customerKey); if (!ck) return FAIL('请选客户');
    if (sc.mineOnly && !sc.mine.has(ck)) return FAIL('不是你的客户');
    const x = compute(await load(sc.unit, ck)).find(function (r) { return r.customerKey === ck; });
    if (!x) return FAIL('这个客户在本单位没有往来');
    const pays = x.pays.slice().sort(function (a, b) { return String(a.payDate).localeCompare(String(b.payDate)) || String(a.id).localeCompare(String(b.id)); }).map(function (p, i) { return Object.assign({ n: i + 1 }, p); }).reverse();
    let items = x.items.slice().sort(function (a, b) { return b.at - a.at || String(b.code).localeCompare(String(a.code)); }).slice(0, 100);
    // 问641②：额度是客户级，可用、已占用照客户全额；业务经理看明细只列本人计划，别人的并成一行「其他占用」只给合计（不给单号、人、吨数）
    if (sc.mineOnly) {
      const mineP = items.filter(function (it) { return sc.ids.indexOf(it.sid) >= 0; });
      const other = x.items.filter(function (it) { return sc.ids.indexOf(it.sid) < 0; }).reduce(function (a, it) { return a + (Number(it.occFen) || 0); }, 0);
      items = mineP;
      if (other > 0) items.push({ planId: 'other', code: '其他占用', book: '', status: '', gone: false, weight: 0, amountFen: other, occFen: other, at: 0, other: true });
    }
    items = items.map(function (it) { const o = Object.assign({}, it); delete o.sid; return o; });
    if (sc.mineOnly) pays.forEach(function (p) { delete p.byName; });   // 问641：业务经理不见记打款的领导姓名
    return OK(Object.assign(shape(x), { ownerUnit: sc.unit, canEdit: sc.canEdit, canPay: payOk(me, sc), pays: pays, items: items }));
  }
  // 录计划：选了客户和账本后取这一本账（业务经理只给本人名下或还没人认的客户）
  async function qCustBookOf(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = C.ckNorm(e && e.customerName); if (!ck) return FAIL('请选客户');
    const x0 = compute(await load(sc.unit, ck)).find(function (r) { return r.customerKey === ck; });
    // 隔离审查越1／越2：不是本人客户时按归一后的客户键看本账本有没有任何记录（额度、打款、计划占用、出库应收），有就拒；全空才回空账（没有可泄的数）
    if (sc.mineOnly && !sc.mine.has(ck) && x0) return FAIL('不是你的客户');
    const x = x0 || blank(ck, s_(e.customerName));
    return OK(Object.assign(shape(x), { ownerUnit: sc.unit }));
  }
  // 本单位客户档：只认本单位已有往来或已建档的客户（计划、出库单、应收、付款条件档案、本账本里已有的）；别家客户、不存在的客户一律拒。
  //   这里只查不建；没有「新增客户」入口（问597 预览没有）
  async function inArchive(unit, raw) {
    const nm = s_(raw), ck = C.ckNorm(raw);
    if (!ck) return false;
    const hit = async function (col, w) { const q = function () { return db.collection(col).where(w).limit(1).get(); }; const r = NEWCOL.indexOf(col) >= 0 ? await EC.withCol(db, col, q) : await q(); return !!(r.data && r.data.length); };
    if (await hit(BK, { ownerUnit: unit, customerKey: ck })) return true;
    if (await hit(PY, { ownerUnit: unit, customerKey: ck })) return true;
    if (await hit(E, { ownerUnit: unit, customerKey: ck })) return true;
    if (await hit('ar_terms', { ownerUnit: unit, customerKey: ck })) return true;
    // 问698-9：计划、出库单上存的是原写法，账本档里是 ck；全半角、空格不同写法也要认——原名先查（快），没中再按 ck 统一比一遍（只读本单位最近 1000 条）
    const same = async function (col, w, fld) { const r = await db.collection(col).where(w).limit(1000).get(); return ((r && r.data) || []).some(function (x) { return C.ckNorm(x && x[fld]) === ck; }); };
    if (await hit('plans', { stockOwner: unit, customerName: nm })) return true;
    if (await hit('orders', { stockOwner: unit, mode: 'out', party: nm })) return true;
    if (await same('plans', { stockOwner: unit }, 'customerName')) return true;
    if (await same('orders', { stockOwner: unit, mode: 'out' }, 'party')) return true;
    return false;
  }
  async function setCustLimit(me, e) {
    if (!d.canEdit(me)) return FAIL('只有公司领导或运维可以设赊销额度');
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const raw = s_(e && e.customerName) || s_(e && e.customerKey), ck = C.ckNorm(raw);
    if (!ck) return FAIL('请选客户');
    const lf = Math.round(Number(e.limitFen));
    if (!(lf >= 0) || lf > 1e12) return FAIL('额度不对');
    if (!(await inArchive(sc.unit, raw))) return FAIL('本单位没有这个客户');
    const id = bookId(sc.unit, ck), by = String(me._openid || me.uid || '');
    const old = (await readAll(BK, { _id: id }))[0] || null;
    const h = { at: now(), by: by, byName: s_(me.name), from: old ? Number(old.limitFen) || 0 : 0, to: lf };
    if (old) await db.collection(BK).doc(id).update({ data: { limitFen: lf, setBy: by, setByName: s_(me.name), setAt: now(), history: (old.history || []).concat([h]).slice(-50) } });
    else if (!(await addOnce(BK, { _id: id, ownerUnit: sc.unit, customerKey: ck, customerName: raw, limitFen: lf, setBy: by, setByName: s_(me.name), setAt: now(), history: [h] }))) return FAIL('刚有人设过这个客户的额度，请刷新后再设');   // 隔离审查疑3：两人同时首次设，后到的没写进不能报成功
    return OK({ limitFen: lf });
  }
  // 问641①：指定客户的负责业务经理（客户档 cust_books 的 mgrOpenid）；只给两类领导和运维；mgrUid 空＝撤销指定；只能指定本单位在职业务经理
  async function setCustMgr(me, e) {
    if (!d.canEdit(me)) return FAIL('只有公司领导或运维可以指定负责业务经理');
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const raw = s_(e && e.customerName) || s_(e && e.customerKey), ck = C.ckNorm(raw);
    if (!ck) return FAIL('请选客户');
    if (!(await inArchive(sc.unit, raw))) return FAIL('本单位没有这个客户');
    const uid = e && e.mgrUid !== undefined && e.mgrUid !== null ? e.mgrUid : '';
    if (typeof uid !== 'string') return FAIL('请选业务经理');
    let mgr = { openid: '', name: '' };
    if (s_(uid)) {
      const u = await d.findSales(s_(uid));
      if (!u || s_(d.ownUnit(u)) !== sc.unit) return FAIL('要选本单位在职的业务经理');
      mgr = { openid: String(u._openid), name: s_(u.name).slice(0, 20) };
    }
    const id = bookId(sc.unit, ck), by = String(me._openid || me.uid || '');
    const old = (await readAll(BK, { _id: id }))[0] || null;
    const set = { mgrOpenid: mgr.openid, mgrName: mgr.name, mgrSetBy: by, mgrSetAt: now() };
    if (old) await db.collection(BK).doc(id).update({ data: set });
    else if (!(await addOnce(BK, Object.assign({ _id: id, ownerUnit: sc.unit, customerKey: ck, customerName: raw, limitFen: 0, history: [] }, set)))) return FAIL('刚有人改过这个客户，请刷新后再指定');
    return OK({ mgrName: mgr.name });
  }
  async function addCustPay(me, e) {
    // 问597／问678③：集采分公司领导算两类领导，只能给本单位客户记打款；单位只认本人所在单位，传别家单位直接拒（事前拦）
    const ownPay = !d.canEdit(me) && !!d.canPay && d.canPay(me);
    if (!d.canEdit(me) && !ownPay) return FAIL('只有公司领导或运维可以记打款');
    let sc;
    if (ownPay) {
      if (!me || me.status !== 'active') return FAIL('账号未启用');
      const own = s_(d.ownUnit(me)), u = s_(e && (e.ownerUnit || e.book));
      if (!own || units().indexOf(own) < 0) return FAIL('没有权限记打款');
      if (u && u !== own) return FAIL('只能给本单位客户记打款');
      sc = { unit: own, mineOnly: false, canEdit: false };
    } else { sc = await scope(me, e); if (sc.err) return FAIL(sc.err); }
    const raw = s_(e && e.customerName) || s_(e && e.customerKey), ck = C.ckNorm(raw);
    const rid = s_(e && e.reqId).slice(0, 64), amt = Math.round(Number(e && e.amountFen));
    if (!ck) return FAIL('请选客户');
    if (!rid) return FAIL('缺提交编号');
    if (!(amt > 0) || amt > 1e12) return FAIL('打款金额不对');
    if (!(await inArchive(sc.unit, raw))) return FAIL('本单位没有这个客户');
    const payDate = C.isDate(s_(e.payDate)) ? s_(e.payDate) : today();
    // 问641③＋问658-3：同一单位、同一本账、同一客户、同凭证号不许第二次记打款（事前拦）；凭证号空照收；同一提交编号重放仍回 duplicate
    // 程序硬拦：先按「单位＋本账＋客户＋归一凭证号」占位（固定 _id 的 add，同号第二笔占位失败即拦），再写打款；不靠先读后写，并发两笔同号只成一笔。
    // 先归一再截：键用全长归一值的摘要（不截断）；存的凭证号原文仍截 40；键各段先各自取摘要再拼，不会因分隔符歧义撞键
    const vno = s_(e.voucherNo).slice(0, 40), vkey = vkeyOf(s_(e.voucherNo)), pid = 'cp_' + sha(sc.unit + '|' + rid);
    const kid = 'cv_' + sha([sha(sc.unit), 'cash', sha(ck), sha(vkey)].join('|'));
    const DUP = '这个凭证号已经记过打款了';   // 一律同一句，不泄露占位里的编号
    let fresh = false;   // 本笔新占（或接管）的位，失败或重放要自己撤
    const dropMine = async function () { if (fresh) { try { await db.collection(PK).where({ _id: kid, payId: pid }).remove(); } catch (e2) { /* 撤不掉留给租约到期后接管 */ } } };
    if (vkey) {
      const got = await addOnce(PK, { _id: kid, ownerUnit: sc.unit, book: 'cash', customerKey: ck, vkey: sha(vkey), payId: pid, at: +now() });
      if (got) fresh = true;
      else {
        const cur = (await readAll(PK, { _id: kid }))[0];
        if (!cur) return FAIL(DUP);
        if (cur.payId !== pid) {   // 同一提交编号重试（占位后写打款前断过）才直接放行；别的编号要自愈判断
          // 问658-3 自愈（带租约）：占位里记的那笔打款在库＝真重复；不在库且占位还没过 60 秒＝那笔也许还在路上，一律拦；不在库且超过 60 秒＝上次断了，条件更新接管。
          if ((await readAll(PY, { _id: String(cur.payId || '') })).length) return FAIL(DUP);
          // 占位时间缺失、null、不是有限数：一律拦，不自动接管（只许更严）
          const t0 = cur.at instanceof Date ? +cur.at : (typeof cur.at === 'number' ? cur.at : NaN);
          const age = +now() - t0;
          if (!isFinite(age) || age <= LEASE_MS) return FAIL(DUP);
          const up = await db.collection(PK).where({ _id: kid, payId: cur.payId, at: cur.at }).update({ data: { payId: pid, at: +now() } });
          if (!(up && up.stats && up.stats.updated === 1)) return FAIL(DUP);
          fresh = true;
        }
      }
      // 上线前就记下的老打款没有占位（也没有 vkey 字段），补读一次只防老数据；新打款带 vkey 字段按全长比，老的按截断后的比
      const had = await readAll(PY, { ownerUnit: sc.unit, customerKey: ck });
      if (had.some(function (r) { return r._id !== pid && (r.vkey ? r.vkey === sha(vkey) : (vkeyOf(vno) !== '' && vkeyOf(r.voucherNo) === vkeyOf(vno))); })) { await dropMine(); return FAIL(DUP); }
      // 写前再确认占位还是自己的（被别人接管了就放弃）
      const cur2 = (await readAll(PK, { _id: kid }))[0];
      if (!cur2 || cur2.payId !== pid) return FAIL(DUP);
      // 本笔拿到位后卡过 30 秒（远小于租约 60 秒，也不到别人能接管的时候）：放弃，不再写打款，把残余窗口压到租约之内
      const mine = cur2.at instanceof Date ? +cur2.at : (typeof cur2.at === 'number' ? cur2.at : NaN);
      if (!isFinite(mine) || +now() - mine > ABANDON_MS) { await dropMine(); return FAIL(DUP); }
    }
    let first;
    try {
      first = await addOnce(PY, { _id: pid, ownerUnit: sc.unit, customerKey: ck, customerName: raw, amountFen: amt, payDate: payDate, voucherNo: vno, vkey: vkey ? sha(vkey) : '', reqId: rid, at: now(), by: String(me._openid || me.uid || ''), byName: s_(me.name) });
    } catch (err) {
      // 问658-3：写打款失败，顺手撤掉自己刚占的位（只撤占位里打款编号是本笔的；别人接管后的不动）；撤失败也不盖掉原错
      if (vkey) { try { await db.collection(PK).where({ _id: kid, payId: pid }).remove(); } catch (e2) { /* 撤不掉留给租约到期后接管 */ } }
      throw err;
    }
    if (!first) await dropMine();   // 同提交编号换了凭证号／客户再提：打款早就在，本笔新占的位指向旧打款，撤掉
    return OK({ duplicate: !first });
  }

  // ---------- 计划提交、重提的事前拦：本单落进对应账本后可用不许为负 ----------
  // 返回 null（不用这一套的单位、没选账本的老本部计划）｜{ book, amtFen, availFen }｜{ err }
  async function planGate(plan, opt) {
    const unit = s_(plan && plan.stockOwner), book = bookOf(plan);
    if (!OU.unitPayTerm(unit) || !book) return null;
    const ck = C.ckNorm(plan.customerName); if (!ck) return null;
    const self = opt && opt.selfIn;   // true：本单已在库里（落库后复核），可用里已含本单
    const x = compute(await load(unit, ck), self ? '' : (opt && opt.excludeId), (self && opt.earlier) ? plan._id : '').find(function (r) { return r.customerKey === ck; }) || blank(ck, plan.customerName);
    const amt = planAmtFen(plan), av = availOf(shape(x), book);
    const after = self ? av : av - amt;
    if (after < 0) {
      const w = (book === 'credit' ? '赊销' : '预付');
      // 隔离审查衍生：业务经理给不在本人名下的客户提单（含落库后复核，那时本单已算进名下），报错不带数，免得反推别人客户的可用
      let hide = !!(opt && opt.guest);
      if (!hide && opt && opt.me && opt.me.role === 'sales') { const sc = await scope(opt.me, {}); hide = !!(sc.err || sc.unit !== unit || !sc.mine || !sc.mine.has(ck) || self); }
      return { err: opt && opt.guest ? w + '可用不足，请联系业务经理' : (hide ? '超额度' : '超出' + w + '可用 ' + wan3(-after).toFixed(3) + ' 万元'), book: book, amtFen: amt, availFen: av };
    }
    return { book: book, amtFen: amt, availFen: av };
  }
  // 问597：集采、本部的业务经理只能给「名下客户」（cust_books.mgrOpenid 指定给他的）提单；领导、运维、客户不走这里。服务端硬拦，界面拦不算
  async function salesMayFor(me, unit, customerName) {
    if (!me || me.role !== 'sales') return true;
    if (!OU.unitPayTerm(s_(unit))) return true;
    const ck = C.ckNorm(customerName); if (!ck) return false;   // 问698-9：没写客户名一律拒，不放行
    // 问1004-46（并问1011）：贸易分公司业务经理可做物资贸易总部业务，客户仍须是本部账里指定给他本人的名下客户；集采不开
    if (s_(me.orgUnit) === '贸易分公司' && s_(unit) === '物资贸易总部') {
      const bs = await readAll(BK, { ownerUnit: s_(unit), mgrOpenid: _.in(idsOf(me)) });
      return bs.some(function (b) { return s_(b.customerKey) === ck; });
    }
    const sc = await scope(me, {});
    return !sc.err && sc.unit === s_(unit) && !!sc.mine && sc.mine.has(ck);
  }
  // 审批页：本单在哪本账、本单三格、账本三格（批后剩余＝可用，本单提交时已占）
  async function planView(plan) {
    const unit = s_(plan && plan.stockOwner), book = bookOf(plan);
    if (!OU.unitPayTerm(unit) || !book) return null;
    const ck = C.ckNorm(plan.customerName); if (!ck) return null;
    const x = compute(await load(unit, ck)).find(function (r) { return r.customerKey === ck; }) || blank(ck, plan.customerName);
    const sh = shape(x), amt = planAmtFen(plan);
    const occNow = OCC.indexOf(plan.status) >= 0;
    const b = book === 'credit' ? { totalFen: sh.credit.limitFen, occFen: sh.credit.occFen, availFen: sh.credit.availFen }
      : { totalFen: sh.prepay.paidFen, occFen: sh.prepay.occFen, availFen: sh.prepay.availFen };
    return Object.assign({ book: book, occupied: occNow, amtFen: amt }, b);
  }

  // 建集合失败（colCreateFailed）统一转成明确中文失败，不让分发层吞成「还没确认是否提交上」
  const guard = function (fn) { return async function () { try { return await fn.apply(null, arguments); } catch (err) { if (err && err.colCreateFailed) return FAIL(err.userMsg); throw err; } }; };
  return { scope, inArchive, qCustBooks: guard(qCustBooks), qCustBook: guard(qCustBook), qCustBookOf: guard(qCustBookOf), setCustLimit: guard(setCustLimit), setCustMgr: guard(setCustMgr), addCustPay: guard(addCustPay), planGate, salesMayFor, planView, planAmtFen, _compute: compute, _load: load };
}

module.exports = { create, BK, PY, units };
