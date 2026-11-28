// -*- coding: utf-8 -*-
// 问451 应收（集采分公司、物资贸易总部）：数据层与接口。山晋国贸自营不进这里（先付后发，走 payMode／planPrepayGate，不记应收）。
// 集合：ar_entries（只增不改）、ar_follow（催收记录）、ar_terms（客户账期／集采客户付款条件档案）；都是「所有用户不可读写」，只走云函数。
// 出库形成应收的钩子 syncOrder 由服务端出库落账处调（库房传齐之后），库房页面和接口一字不改。
// 2026-11-03 问501／问526／问499 E1：计划带付款方式（现金 cash／赊销 credit）。哪些单位带＝orgunits 配置里 payTerm:true 的单位（现为集采分公司、物资贸易总部），这里不手写单位名。
//   批准时付款方式、单价、付款条件锁进计划快照 arSnap（批准后付款方式、条件只认快照；单价改走既有的贸易改单再审批，批准后刷新快照里的价 snapWithRows）。
//   出库时先扣客户资金（本单位应收账里的预收，加租约锁防同客户并发重复扣），赊销不足部分记应收（ship），现金不记应收；超收回款退回客户资金池（预收）。
//   首单赊销条件批准后才落客户档案（撤回、驳回不写），以后同客户自动带出。
//   本部（配置 arLegacy:true）老计划没有快照、提交时也可不选：照旧缺省 30 天账期记应收；集采老计划没快照就不记、列进核对。
//   客户自选赊销一律拒（只有业务经理能录赊销）。现金单资金不足：不新增任何处理，照既有贸易现金逻辑（只记、不拦，问499 D2）。
// 【payTerm 与 payMode 并存、不合并（问499 D9）】
//   payMode（prepay／credit，只管山晋国贸自营）：决定自营单的 payStatus 与出库闸门 planPrepayGate，不进应收账。
//   payTerm（cash／credit，只管集采、本部）：决定是否记应收、到期日、利息、出库先扣客户资金；不进 payStatus、不挡出库。
//   两套按单位分开，互不读对方字段。
// 日报推送应收不做（问499 D10）。
const crypto = require('crypto');
const C = require('./arcalc.js');
const OU = require('./orgunits.js');
const E = 'ar_entries', F = 'ar_follow', T = 'ar_terms';
const JC = '集采分公司';
const PAGE = 1000;
const LOCK_TTL = 20000;   // 问499 D5：同客户资金核算的租约锁有效毫秒数，过期可被接手
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

function sha(s) { return crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 32); }
function s_(v) { return String(v == null ? '' : v).trim(); }
function idsOf(me) { return [me._openid, me.uid, me.oldOpenid].concat(me.retiredOpenids || []).filter(Boolean).map(String); }
function wan3(f) { return Number((Number(f || 0) / 1e6).toFixed(3)); }
function custOf(o) { const name = s_(o && (o.party || o.customerName)); return { name: name, key: C.ckNorm(name) }; }
// 库房已传齐（含库管确认、退回重拍中）的出库单：吨数已折回 items
function wxDone(o) { return !!o && (['kconfirm', 'done', 'recheck'].indexOf(String(o.wxStatus || '')) >= 0 || o.wbConfirmed === true); }

// d：{ db, _, now, granted(me,'read'), today() }
function create(d) {
  const db = d.db, _ = d.db.command;
  const now = d.now || (() => new Date());
  const today = d.today || (() => C.ymd(now()));

  async function readAll(col, where) {
    const out = [];
    for (let i = 0; i < 200; i++) {
      const r = await db.collection(col).where(where).orderBy('_id', 'asc').skip(i * PAGE).limit(PAGE).get();
      const rows = r.data || [];
      out.push.apply(out, rows);
      if (rows.length < PAGE) break;
    }
    return out;
  }
  async function docOf(col, id) {   // 只读 T 与 plans；走 readAll 那一处变量名调用，不另加（d420 钉 2 处）
    if (!id) return null;
    const rows = await readAll(col, { _id: String(id) }).catch(function () { return []; });
    return rows[0] || null;
  }
  const termId = function (unit, ck) { return 't_' + sha(unit + '|' + ck); };
  async function termOf(unit, customerKey) {
    try { const x = await docOf(T, termId(unit, customerKey)); const n = Number(x && x.days); return x && n >= 0 && n <= 365 ? Math.floor(n) : C.TERM_DEFAULT; } catch (e) { return C.TERM_DEFAULT; }
  }
  async function archiveOf(unit, ck) { return ck ? docOf(T, termId(unit, ck)) : null; }
  async function addOnce(col, doc) {   // 固定 _id 防重：同 id 已有就当已记过
    try { await db.collection(col).add({ data: doc }); return true; } catch (e) {
      if (/duplicate|exist|conflict|-502001|-502003/i.test(String(e && (e.message || e.errMsg || e)))) return false;
      throw e;
    }
  }
  // 问499 D5：同一单位同一客户的资金扣减串行（租约锁，存在 ar_terms 里一条 lk_ 文档，不带 ownerUnit 所以不混进档案列表）。
  //   抢到＝新建成功，或旧锁已过期且用「旧到期时间」当条件原子接手；抢不到等一等重试，仍不行就抛错（出库钩子外层会记日志，之后任何一次重调是幂等补差）
  async function withLock(unit, ck, fn) {
    const id = 'lk_' + sha(unit + '|' + ck);
    const tok = crypto.randomBytes(8).toString('hex');   // 问543-1：锁主人标记，释放只放自己的
    let held = false;
    for (let i = 0; i < 60 && !held; i++) {
      const t = now().getTime();
      if (await addOnce(T, { _id: id, lock: true, until: t + LOCK_TTL, owner: tok })) { held = true; break; }
      const cur = await docOf(T, id);
      if (cur && Number(cur.until) <= t) {
        const r = await db.collection(T).where({ _id: id, until: cur.until }).update({ data: { until: t + LOCK_TTL, owner: tok } });
        if (r && r.stats && r.stats.updated === 1) { held = true; break; }
      }
      await sleep(25);
    }
    if (!held) throw new Error('同一客户的资金正在核算，请稍后重试');
    try { return await fn(); } finally { try { await db.collection(T).where({ _id: id, owner: tok }).update({ data: { until: 0 } }); } catch (e) { /* 过期后会被接手 */ } }
  }
  // 开票日起算的项：开票日取出库单的销项开票日（已开票才算）
  async function invDatesOf(unit, entries) {
    const codes = Array.from(new Set((entries || []).filter(function (e) { return e.terms && e.terms.startBy === 'invoice' && e.outCode; }).map(function (e) { return e.outCode; })));
    const out = {};
    for (let i = 0; i < codes.length; i += 100) {
      const os = await readAll('orders', { stockOwner: unit, code: _.in(codes.slice(i, i + 100)) });
      os.forEach(function (o) { if (o.saleInvoiceStatus === 'invoiced' && C.isDate(o.saleInvoiceDate)) out[o.code] = String(o.saleInvoiceDate); });
    }
    return out;
  }
  async function optsOf(unit, entries) { return { invDates: await invDatesOf(unit, entries) }; }

  // ---------- 出库形成应收（钩子）：吨数取库房填的数（已折回 items），单价取审批通过的报价（items.salePrice） ----------
  function linesOf(order) {
    if (!order || order.voided === true || order.mode !== 'out') return [];
    const out = [];
    (order.items || []).forEach(function (it) {
      const w = Number(it && it.weight) || 0, pr = Number(it && it.salePrice) || 0;
      if (!(w > 0) || !(pr > 0)) return;
      const spec = s_(it.spec);
      const amt = Number(it.saleAmount) > 0 ? C.fen(it.saleAmount) : C.fen(w * pr);
      const hit = out.find(function (x) { return x.spec === spec && x.unitPrice === pr; });
      if (hit) { hit.weight = Number((hit.weight + w).toFixed(3)); hit.amountFen += amt; } else out.push({ spec: spec, weight: Number(w.toFixed(3)), unitPrice: pr, amountFen: amt });
    });
    // 同规格不同单价合不到一条：键里带规格即可，价不同的行已按价拆开，这里再按规格并回（唯一键 ownerUnit+outCode+spec）
    return bySpecOf(out);
  }
  function bySpecOf(out) {
    const bySpec = new Map();
    out.forEach(function (l) { const x = bySpec.get(l.spec); if (!x) bySpec.set(l.spec, Object.assign({}, l)); else { x.weight = Number((x.weight + l.weight).toFixed(3)); x.amountFen += l.amountFen; x.unitPrice = Math.round(x.amountFen / 100 / x.weight * 100) / 100; } });
    return Array.from(bySpec.values());
  }
  // 集采：吨数取库房填的数，单价取批准快照里的价（同规格快照只有一个价时用快照价，否则用该行批准价）
  function linesJC(order, snap) {
    if (!order || order.voided === true || order.mode !== 'out') return [];
    const pm = new Map();
    ((snap && snap.rows) || []).forEach(function (r) { const k = s_(r.spec); if (!pm.has(k)) pm.set(k, new Set()); pm.get(k).add(Number(r.price) || 0); });
    const out = [];
    (order.items || []).forEach(function (it) {
      const w = Number(it && it.weight) || 0, spec = s_(it && it.spec);
      const ps = pm.get(spec), pr = ps && ps.size === 1 ? Array.from(ps)[0] : Number(it && it.salePrice) || 0;
      if (!(w > 0) || !(pr > 0)) return;
      out.push({ spec: spec, weight: Number(w.toFixed(3)), unitPrice: pr, amountFen: C.fen(w * pr) });
    });
    return bySpecOf(out);
  }
  function dueOf(snap, shipDate) {
    if (snap.payTerm !== 'credit') return shipDate;
    const t = snap.creditTerms;
    if (t.startBy === 'invoice') return '';   // 待开票
    return C.addDays(t.startBy === 'month' ? C.monthEnd(shipDate) : shipDate, t.days);
  }
  async function snapOfPlan(planId) {
    if (!planId) return null;
    const p = await docOf('plans', planId);
    return p && p.arSnap && C.PAY_TERMS.indexOf(p.arSnap.payTerm) >= 0 ? p.arSnap : null;
  }

  // 带付款方式单位的出库：计划快照定现金／赊销；唯一键 ownerUnit+planId+outCode+spec；重复调只补差。
  //   没快照：arLegacy 单位（本部）返回 null 走老路；其余（集采）不记。整段在同客户租约锁里，资金扣减不会并发重复
  async function syncPT(order, cu, unit) {
    const planId = s_(order.planId);
    const snap = await snapOfPlan(planId);
    if (!snap) return OU.unitArLegacy(unit) ? null : { skipped: true, n: 0, why: '历史计划没有付款方式' };
    return withLock(unit, cu.key, function () { return syncPTLocked(order, cu, unit, planId, snap); });
  }
  async function syncPTLocked(order, cu, unit, planId, snap) {
    const lines = linesJC(order, snap);
    const prefix = unit + '|' + planId + '|' + order.code + '|';
    const exist = (await readAll(E, { ownerUnit: unit, outCode: order.code })).filter(function (e) { return e.kind !== 'pay' && String(e.outKey || '').indexOf(prefix) === 0; });
    const groups = new Map();
    exist.forEach(function (e) { const k = e.outKey; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
    const shipDate = s_(order.date) || today();
    const credit = snap.payTerm === 'credit';
    const base = { ownerUnit: unit, customerKey: cu.key, customerName: cu.name, projectName: s_(order.projectName || order.address), planId: planId, planCode: s_(snap.planCode), payTerm: snap.payTerm, outCode: order.code, shipDate: shipDate, by: 'system', byName: '系统' };
    if (credit) base.terms = snap.creditTerms;
    let funds = null;
    const avail = async function () { if (funds === null) { const all = await readAll(E, { ownerUnit: unit, customerKey: cu.key }); funds = Math.max(0, C.customerState(all, today(), await optsOf(unit, all)).prepaidFen); } return funds; };
    const sum = function (es) { return (es || []).reduce(function (a, e) { return a + (Number(e.amountFen) || 0); }, 0); };
    let n = 0;
    const put = async function (doc) { if (await addOnce(E, Object.assign({}, base, doc, { at: now() }))) n++; };
    const want = new Map(lines.map(function (l) { return [prefix + l.spec, l]; }));
    for (const [key, l] of want) {
      const fk = key + '#fund', se = groups.get(key) || [], fe = groups.get(fk) || [];
      const line = { spec: l.spec, weight: l.weight, unitPrice: l.unitPrice };
      if (!se.length && !fe.length) {
        if (!credit) { await put(Object.assign({ _id: 'arc_' + sha(fk), kind: 'fund', outKey: fk, amountFen: l.amountFen, dueDate: shipDate, reason: '现金：出库扣客户资金' }, line)); continue; }
        const cov = Math.min(await avail(), l.amountFen);
        if (cov > 0) { funds -= cov; await put(Object.assign({ _id: 'arc_' + sha(fk), kind: 'fund', outKey: fk, amountFen: cov, dueDate: shipDate, reason: '赊销：先扣客户资金' }, line)); }
        if (l.amountFen - cov > 0) await put(Object.assign({ _id: 'ars_' + sha(key), kind: 'ship', outKey: key, amountFen: l.amountFen - cov, dueDate: dueOf(snap, shipDate) }, line));
        continue;
      }
      const cur = sum(se) + sum(fe), diff = l.amountFen - cur;
      if (diff === 0) continue;
      const why = '库房改数：' + (cur / 100).toFixed(2) + '→' + (l.amountFen / 100).toFixed(2) + ' 元';
      if (!credit) await put(Object.assign({ _id: 'arc_' + sha(fk + '|' + fe.length + '|' + l.amountFen), kind: 'fund', auto: true, outKey: fk, amountFen: diff, dueDate: shipDate, reason: why }, line));
      else await put(Object.assign({ _id: 'ara_' + sha(key + '|' + se.length + '|' + l.amountFen), kind: 'adjust', auto: true, outKey: key, amountFen: diff, dueDate: dueOf(snap, shipDate), reason: why }, line));
    }
    for (const [key, es] of groups) {   // 原来记过、现在这行没了（改成 0 吨或作废）：冲回去
      const isFund = /#fund$/.test(key);
      if (want.has(isFund ? key.slice(0, -5) : key)) continue;
      const cur = sum(es); if (cur === 0) continue;
      const one = es[0];
      await put({ _id: (isFund ? 'arc_' : 'ara_') + sha(key + '|' + es.length + '|0'), kind: isFund ? 'fund' : 'adjust', auto: true, outKey: key, spec: one.spec, weight: 0, unitPrice: one.unitPrice, amountFen: -cur, dueDate: one.dueDate, reason: '库房改数：该规格改为 0 吨（或单据作废）' });
    }
    return { skipped: false, n: n };
  }

  // 幂等：同一单重复调只补差；库房改数（重拍、补填）按差额写 adjust，原记录不改
  async function syncOrder(order) {
    const unit = s_(order && order.stockOwner);
    if (C.AR_UNITS.indexOf(unit) < 0 || !order.code || order.mode !== 'out') return { skipped: true, n: 0 };
    const cu = custOf(order);
    if (!cu.key) return { skipped: true, n: 0, why: '没有购货单位' };
    if (OU.unitPayTerm(unit)) { const r = await syncPT(order, cu, unit); if (r) return r; }
    const customerKey = cu.key;
    const lines = linesOf(order);
    const prefix = unit + '|' + order.code + '|';
    const exist = await readAll(E, { ownerUnit: unit, outCode: order.code });
    const bySpec = new Map();
    exist.forEach(function (e) { if (e.kind === 'pay') return; const k = e.outKey; if (!bySpec.has(k)) bySpec.set(k, []); bySpec.get(k).push(e); });
    const term = await termOf(unit, customerKey);
    const shipDate = s_(order.date) || today();
    let n = 0;
    const want = new Map(lines.map(function (l) { return [prefix + l.spec, l]; }));
    for (const [key, l] of want) {
      const es = bySpec.get(key) || [];
      if (!es.length) {
        const ok = await addOnce(E, { _id: 'ars_' + sha(key), ownerUnit: unit, customerKey: customerKey, customerName: cu.name, projectName: s_(order.projectName || order.address), kind: 'ship', planId: s_(order.planId || order.planCode), outCode: order.code, outKey: key, spec: l.spec, weight: l.weight, unitPrice: l.unitPrice, amountFen: l.amountFen, shipDate: shipDate, dueDate: C.addDays(shipDate, term), at: now(), by: 'system', byName: '系统' });
        if (ok) n++;
      } else {
        const cur = es.reduce(function (a, e) { return a + (Number(e.amountFen) || 0); }, 0), diff = l.amountFen - cur;
        if (diff !== 0) {
          const ship = es.find(function (e) { return e.kind === 'ship'; }) || es[0];
          const ok = await addOnce(E, { _id: 'ara_' + sha(key + '|' + es.length + '|' + l.amountFen), ownerUnit: unit, customerKey: ship.customerKey, customerName: ship.customerName, projectName: ship.projectName, kind: 'adjust', auto: true, planId: ship.planId, outCode: order.code, outKey: key, spec: l.spec, weight: l.weight, unitPrice: l.unitPrice, amountFen: diff, shipDate: ship.shipDate, dueDate: ship.dueDate, reason: '库房改数：' + (cur / 100).toFixed(2) + '→' + (l.amountFen / 100).toFixed(2) + ' 元', at: now(), by: 'system', byName: '系统' });
          if (ok) n++;
        }
      }
    }
    for (const [key, es] of bySpec) {   // 原来记过、现在这行没了（改成 0 吨或作废）：冲回去
      if (want.has(key)) continue;
      const cur = es.reduce(function (a, e) { return a + (Number(e.amountFen) || 0); }, 0);
      if (cur === 0) continue;
      const ship = es.find(function (e) { return e.kind === 'ship'; }) || es[0];
      const ok = await addOnce(E, { _id: 'ara_' + sha(key + '|' + es.length + '|0'), ownerUnit: unit, customerKey: ship.customerKey, customerName: ship.customerName, projectName: ship.projectName, kind: 'adjust', auto: true, planId: ship.planId, outCode: order.code, outKey: key, spec: ship.spec, weight: 0, unitPrice: ship.unitPrice, amountFen: -cur, shipDate: ship.shipDate, dueDate: ship.dueDate, reason: '库房改数：该规格改为 0 吨（或单据作废）', at: now(), by: 'system', byName: '系统' });
      if (ok) n++;
    }
    return { skipped: false, n: n };
  }

  // ---------- 集采计划的付款方式：提交、重提时由服务端定，批准时锁快照 ----------
  // 返回 { set: null }（不带付款方式的单位：前端传了也不存）｜{ set: { payTerm, creditTerms, termsSource } }｜{ err }
  //   带付款方式的单位由配置定（OU.unitPayTerm）；arLegacy 单位（本部）可以不选（走老账期），选了就照同一口径校验
  const SJ_CREDIT_MSG = '山晋国贸只能先款后货，不能选先货后款（赊销）';
  async function planPayTerm(stockOwner, customerName, e, prev) {
    const unit = s_(stockOwner);
    if (!OU.unitPayTerm(unit)) return s_(e && e.payTerm) === 'credit' ? { err: SJ_CREDIT_MSG } : { set: null };   // 问1305-22：山晋（不带付款方式的单位）只先款后货，传赊销服务端硬拒，不再静默忽略
    const pt = s_(e && e.payTerm) || s_(prev && prev.payTerm);
    if (C.PAY_TERMS.indexOf(pt) < 0) return OU.unitArLegacy(unit) && !pt ? { set: null } : { err: '请选结算：预付或赊销', missing: true };
    if (pt === 'cash') return { set: { payTerm: 'cash', creditTerms: null, termsSource: '' } };
    const ar = await archiveOf(unit, C.ckNorm(customerName));
    if (ar && ar.creditTerms) return { set: { payTerm: 'credit', creditTerms: ar.creditTerms, termsSource: 'archive' } };   // 档案已有：一律用档案，前端传的不认
    const src = e && e.creditTerms != null ? e.creditTerms : prev && prev.creditTerms;
    const c = C.checkTerms(src);
    if (!c.ok) return { err: c.msg };
    return { set: { payTerm: 'credit', creditTerms: c.terms, termsSource: 'first' } };
  }
  // 批准前：算快照（不写库）。首单条件期间别人已落档且不一样 → 拒，驳回重提
  async function planArSnap(plan, me, rows) {
    const unit = s_(plan && plan.stockOwner);
    if (!OU.unitPayTerm(unit)) return { snap: null };
    if (C.PAY_TERMS.indexOf(plan.payTerm) < 0) return OU.unitArLegacy(unit) ? { snap: null } : { err: '这张计划没有付款方式，请驳回重提' };
    let terms = null;
    if (plan.payTerm === 'credit') {
      const c = C.checkTerms(plan.creditTerms);
      if (!c.ok) return { err: '付款条件不全：' + c.msg + '，请驳回重提' };
      terms = c.terms;
      if (plan.termsSource === 'first') {
        const ar = await archiveOf(unit, C.ckNorm(plan.customerName));
        if (ar && ar.creditTerms && !C.sameTerms(ar.creditTerms, terms)) return { err: '这家客户的付款条件档案已有、与本计划不一致，请驳回重提' };
      }
    }
    return { snap: {
      payTerm: plan.payTerm, creditTerms: terms, termsSource: plan.payTerm === 'credit' ? s_(plan.termsSource) : '',
      planCode: s_(plan.schemeCode || plan.code || plan._id), customerKey: C.ckNorm(plan.customerName),
      rows: (rows || []).map(function (r) { return { spec: s_(r.spec), weight: Number(r.weight) || 0, price: Number(r.quotePrice) || 0 }; }),
      at: now(), by: String(me && (me._openid || me.uid) || ''), byName: s_(me && me.name)
    } };
  }
  // 问499 D4：批准后单价走贸易改单再审批，批准通过时只换快照里的货物行（规格、吨数、批准价），付款方式、条件、来源一概不动
  function snapWithRows(snap, rows) {
    return Object.assign({}, snap, { rows: (rows || []).map(function (r) { return { spec: s_(r.spec), weight: Number(r.weight) || 0, price: Number(r.quotePrice) || 0 }; }) });
  }
  // 批准落库后：首单赊销条件写进客户档案（谁、哪张计划、何时）
  async function commitArchive(plan, snap, me) {
    if (!snap || snap.payTerm !== 'credit' || snap.termsSource !== 'first') return { n: 0 };
    const unit = s_(plan && plan.stockOwner) || JC, ck = snap.customerKey, id = termId(unit, ck);
    const old = await docOf(T, id);
    if (old && old.creditTerms) return { n: 0 };
    const h = { kind: 'first', at: now(), by: snap.by, byName: snap.byName, planId: String(plan._id || ''), planCode: snap.planCode, to: snap.creditTerms };
    const set = { creditTerms: snap.creditTerms, days: snap.creditTerms.days, setBy: snap.by, setByName: snap.byName, setPlanId: String(plan._id || ''), setPlanCode: snap.planCode, setAt: now(), history: ((old && old.history) || []).concat([h]).slice(-50) };
    if (old) await db.collection(T).doc(id).update({ data: set });
    else await addOnce(T, Object.assign({ _id: id, ownerUnit: unit, customerKey: ck, customerName: s_(plan.customerName) }, set));
    return { n: 1 };
  }
  // 问499 D7：批准中途回滚到待审批（建单失败、批后核库存超了）时，把这张计划刚落的首单条件档案撤回；档案已被改过（有别的历史）或不是这张计划落的，不动
  async function undoArchive(plan, snap) {
    if (!snap || snap.payTerm !== 'credit' || snap.termsSource !== 'first') return { n: 0 };
    const unit = s_(plan && plan.stockOwner) || JC, id = termId(unit, snap.customerKey);
    const old = await docOf(T, id);
    if (!old || s_(old.setPlanId) !== s_(plan && plan._id) || (old.history || []).length > 1) return { n: 0 };
    await db.collection(T).doc(id).remove();
    return { n: 1 };
  }
  // 审批页：付款方式、条件、客户当前应收与逾期（万元 3 位，只看不拦）
  async function planArView(plan) {
    const unit = s_(plan && plan.stockOwner);
    if (!OU.unitPayTerm(unit)) return null;
    const ck = C.ckNorm(plan.customerName);
    const snap = plan.arSnap || null;
    const pt = snap ? snap.payTerm : plan.payTerm, terms = snap ? snap.creditTerms : plan.creditTerms;
    const rows = ck ? await readAll(E, { ownerUnit: unit, customerKey: ck }) : [];
    const st = C.customerState(rows, today(), await optsOf(unit, rows));
    return { payTerm: C.PAY_TERMS.indexOf(pt) >= 0 ? pt : '', terms: pt === 'credit' ? terms || null : null, termsSource: snap ? snap.termsSource : s_(plan.termsSource), termsText: C.termsText(pt, terms), locked: !!snap,
      balanceWan: wan3(st.balanceFen), overdueWan: wan3(st.overdueFen), interestYuan: C.yuan(st.interestFen) };
  }

  // ---------- 谁能看哪家、哪些客户 ----------
  function leaderLike(me) { return me && (me.role === 'admin' || me.role === 'boss'); }
  function unitsOf(me) {
    if (!me || me.status !== 'active') return [];
    if (me.role === 'admin' || me._realAdmin) return C.AR_UNITS.slice();   // 问1193：运维切账后仍看两家
    if (me.role === 'boss') {
      return C.arSeeUnits(me);   // 问499 复查5：公司领导单位或 bookAll 名单看两家（一次一家，入参点名），其余领导只看本单位；与 export 同一函数
    }
    // 问502：业务经理只看本单位——经理授予的跨单位读库存权限不带到应收（隔离优先）
    if (me.role === 'sales') return C.AR_UNITS.filter(function (u) { return u === s_(me.orgUnit) && (d.granted(me, 'read') || []).indexOf(u) >= 0; });
    return [];
  }
  // 返回 { unit, mineOnly, customers }，或 { err }
  async function scope(me, e) {
    const unit = s_(e && e.ownerUnit);
    if (C.AR_UNITS.indexOf(unit) < 0) return { err: '只能看集采分公司或物资贸易总部的应收' };
    if (unitsOf(me).indexOf(unit) < 0) return { err: '没有权限看这家单位的应收' };
    if (leaderLike(me)) return { unit: unit, mineOnly: false };
    const orders = await readAll('orders', { stockOwner: unit, mode: 'out', salesOpenid: _.in(idsOf(me)) });
    const customers = Array.from(new Set(orders.map(function (o) { return custOf(o).key; }).filter(Boolean)));
    return { unit: unit, mineOnly: true, customers: customers };
  }
  async function entriesOf(sc, customerKey) {
    const where = { ownerUnit: sc.unit };
    if (customerKey) {
      if (sc.mineOnly && sc.customers.indexOf(customerKey) < 0) return null;
      where.customerKey = customerKey;
    }
    const rows = await readAll(E, where);
    return sc.mineOnly && !customerKey ? rows.filter(function (x) { return sc.customers.indexOf(x.customerKey) >= 0; }) : rows;
  }
  // 客户须在本单位真有往来：有应收流水、档案，或有本单位出库单、计划
  async function customerExists(unit, ck, raw) {
    if (!ck) return false;
    if ((await readAll(E, { ownerUnit: unit, customerKey: ck })).length) return true;
    if (await archiveOf(unit, ck)) return true;
    const names = Array.from(new Set([raw, ck].filter(Boolean)));
    for (const nm of names) {
      if ((await db.collection('orders').where({ stockOwner: unit, party: nm }).limit(1).get()).data.length) return true;
      if ((await db.collection('plans').where({ stockOwner: unit, customerName: nm }).limit(1).get()).data.length) return true;
    }
    return false;
  }
  const FAIL = function (m) { return { ok: false, msg: m }; };
  const OK = function (x) { return { ok: true, data: x === undefined ? null : x }; };
  const ckIn = function (e) { return C.ckNorm(e && e.customerKey); };

  // ---------- 接口 ----------
  async function qArList(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    let rows = await entriesOf(sc, '');
    const kw = s_(e.keyword);
    if (kw) rows = rows.filter(function (x) { return String(x.customerKey).indexOf(kw) >= 0 || String(x.customerName || '').indexOf(kw) >= 0 || String(x.projectName || '').indexOf(kw) >= 0; });
    const r = C.summarize(rows, today(), 30, await optsOf(sc.unit, rows));
    // 问502：记回款——领导、运维都能记；业务经理只给自己的客户记，名下没有客户就不给按钮
    return OK({ ownerUnit: sc.unit, summary: r.summary, rows: r.rows, canPay: leaderLike(me) || (sc.mineOnly && sc.customers.length > 0), canAdjust: leaderLike(me) });
  }
  async function qArStatement(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e); if (!ck) return FAIL('请选客户');
    const month = /^\d{4}-\d{2}$/.test(s_(e.month)) ? s_(e.month) : today().slice(0, 7);
    const rows = await entriesOf(sc, ck); if (rows === null) return FAIL('不是你的客户');
    const op = await optsOf(sc.unit, rows);
    const st = C.statement(rows, month, op), cs = C.customerState(rows, today(), op);
    const cf = (await readAll(F, { ownerUnit: sc.unit, customerKey: ck })).filter(function (x) { return x.kind === 'confirm' && x.month === month; }).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).pop();
    const confirm = cf ? { at: C.ymd(cf.at), contact: cf.contact, way: cf.way, closingFen: cf.closingFen, byName: cf.byName, changedSince: cf.closingFen !== st.closingFen } : null;   // 问499 E3：客户确认过的月份，对账单金额之后又变了要标出来
    return OK(Object.assign({ ownerUnit: sc.unit, customerKey: ck, balanceFen: cs.balanceFen, overdueFen: cs.overdueFen, interestNowFen: cs.interestFen, confirm: confirm }, st));
  }
  // 问499 E3：客户确认对账单（记一条，不改账）。谁能记同 addArFollow：领导运维全部、业务经理只给自己的客户
  async function confirmArStatement(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e); if (!ck) return FAIL('请选客户');
    if (sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');
    const month = s_(e.month);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return FAIL('请选对账月份');
    const contact = s_(e.contact).slice(0, 30);
    if (!contact) return FAIL('请填客户方确认人');
    const way = ['电话', '微信', '盖章回执', '当面'].indexOf(s_(e.way)) >= 0 ? s_(e.way) : '电话';
    const rows = await entriesOf({ unit: sc.unit, mineOnly: false }, ck);
    if (!rows.length) return FAIL('这个客户在本单位没有应收记录');
    const st = C.statement(rows, month, await optsOf(sc.unit, rows));
    const id = 'arq_' + sha(sc.unit + '|' + ck + '|' + month + '|' + st.closingFen + '|' + s_(e.reqId));
    const first = await addOnce(F, { _id: id, kind: 'confirm', ownerUnit: sc.unit, customerKey: ck, month: month, closingFen: st.closingFen, contact: contact, way: way, note: s_(e.note).slice(0, 200), at: now(), by: String(me._openid || me.uid || ''), byName: s_(me.name) });
    return OK({ duplicate: !first, month: month, closingFen: st.closingFen });
  }
  // 问499 E3：客户付款条件档案（读）。带客户就回该客户，不带就回本单位全部（业务经理只回自己的客户）
  async function qArTerms(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e);
    if (ck && sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');
    let arcs = ck ? [await archiveOf(sc.unit, ck)].filter(Boolean) : await readAll(T, { ownerUnit: sc.unit });
    if (!ck && sc.mineOnly) arcs = arcs.filter(function (a) { return sc.customers.indexOf(a.customerKey) >= 0; });
    const rows = arcs.map(function (a) { return { customerKey: a.customerKey, customerName: a.customerName || a.customerKey, days: Number(a.days) || 0, creditTerms: a.creditTerms || null, termsText: a.creditTerms ? C.termsText('credit', a.creditTerms) : '', setByName: a.setByName || '', setAt: a.setAt ? C.ymd(a.setAt) : '', setPlanCode: a.setPlanCode || '', setReason: a.setReason || '', history: (a.history || []).map(function (h) { return { kind: h.kind, at: C.ymd(h.at), byName: h.byName || '', reason: h.reason || '', planCode: h.planCode || '', toText: h.to ? C.termsText('credit', h.to) : '', fromText: h.from ? C.termsText('credit', h.from) : '' }; }) }; });
    rows.sort(function (a, b) { return String(a.customerKey).localeCompare(String(b.customerKey)); });
    return OK({ ownerUnit: sc.unit, defaultDays: C.TERM_DEFAULT, canEdit: leaderLike(me), rows: rows });
  }
  // 问499 E3：某客户还没结清的出库项，给记回款「指定冲哪几笔」用（id 就是 addArPay.allocTo 认的流水编号）
  async function qArOpenItems(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e); if (!ck) return FAIL('请选客户');
    const rows = await entriesOf(sc, ck); if (rows === null) return FAIL('不是你的客户');
    const cs = C.customerState(rows, today(), await optsOf(sc.unit, rows));
    const items = cs.open.filter(function (it) { return it.shipId; }).map(function (it) {
      return { allocId: it.shipId, outCode: it.outCode, spec: it.spec, planCode: it.planCode, shipDate: it.date, dueDate: it.dueDate, pending: !!it.pending, amountFen: it.amt, leftFen: it.left, overdueDays: it.dueDate && it.dueDate < today() ? C.daysBetween(it.dueDate, today()) : 0 };
    });
    items.sort(function (a, b) { return String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) || String(a.allocId).localeCompare(String(b.allocId)); });
    return OK({ ownerUnit: sc.unit, customerKey: ck, balanceFen: cs.balanceFen, prepaidFen: cs.prepaidFen, items: items });
  }
  async function qArAging(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const rows = await entriesOf(sc, '');
    const r = C.aging(rows, today(), await optsOf(sc.unit, rows));
    const fol = await readAll(F, { ownerUnit: sc.unit });
    const last = new Map();
    fol.filter(function (x) { return x.kind !== 'confirm'; }).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).forEach(function (x) { last.set(x.customerKey, x); });
    r.overdue.forEach(function (x) { const f = last.get(x.customerKey); x.lastFollowAt = f ? C.ymd(f.at) : ''; x.nextFollowAt = f ? s_(f.nextAt) : ''; x.lastNote = f ? s_(f.note) : ''; x.lastFollowWay = f ? s_(f.way) : ''; });   // 问499 E3：最近一条催收记录的内容
    return OK(Object.assign({ ownerUnit: sc.unit }, r));
  }
  async function addArPay(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e), rid = s_(e.reqId).slice(0, 64), amt = Math.round(Number(e.amountFen));
    if (!ck) return FAIL('请选客户');
    if (!rid) return FAIL('缺提交编号');
    if (!(amt > 0) || amt > 1e12) return FAIL('回款金额不对');
    if (sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');
    if (!(await customerExists(sc.unit, ck, s_(e.customerKey)))) return FAIL('这个客户在本单位没有往来');
    const payDate = C.isDate(s_(e.payDate)) ? s_(e.payDate) : today();
    const way = ['转账', '承兑', '现金', '其他'].indexOf(s_(e.way)) >= 0 ? s_(e.way) : '转账';
    const rows = await entriesOf({ unit: sc.unit, mineOnly: false }, ck);
    const alloc = (Array.isArray(e.allocTo) ? e.allocTo : []).map(String).filter(function (id) { return rows.some(function (x) { return x._id === id && x.kind === 'ship'; }); }).slice(0, 50);
    const id = 'arp_' + sha(sc.unit + '|' + rid);
    const nm = (rows[0] && rows[0].customerName) || s_(e.customerKey);
    const first = await addOnce(E, { _id: id, ownerUnit: sc.unit, customerKey: ck, customerName: nm, kind: 'pay', amountFen: -amt, payDate: payDate, way: way, allocTo: alloc, voucherFileID: s_(e.voucherFileID).slice(0, 300), reqId: rid, at: now(), by: String(me._openid || me.uid || ''), byName: s_(me.name) });
    const after = await entriesOf({ unit: sc.unit, mineOnly: false }, ck);
    const cs = C.customerState(after, today(), await optsOf(sc.unit, after));
    return OK({ duplicate: !first, balanceFen: cs.balanceFen, interestFen: cs.interestFen });
  }
  async function addArFollow(me, e) {
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e); if (!ck) return FAIL('请选客户');
    if (sc.mineOnly && sc.customers.indexOf(ck) < 0) return FAIL('不是你的客户');
    const way = ['电话', '上门', '函件'].indexOf(s_(e.way)) >= 0 ? s_(e.way) : '电话';
    const nextAt = /^\d{4}-\d{2}-\d{2}$/.test(s_(e.nextAt)) ? s_(e.nextAt) : '';
    const pf = Math.round(Number(e.promiseAmountFen)) || 0;
    const id = 'arf_' + sha(sc.unit + '|' + ck + '|' + s_(me._openid) + '|' + s_(e.reqId || now().getTime()));
    await addOnce(F, { _id: id, ownerUnit: sc.unit, customerKey: ck, at: now(), by: String(me._openid || me.uid || ''), byName: s_(me.name), way: way, note: s_(e.note).slice(0, 500), nextAt: nextAt, promiseAmountFen: pf > 0 ? pf : 0 });
    return OK({});
  }
  async function adjustAr(me, e) {   // 只领导、运维；必填原因；原记录不改，追加一条
    if (!leaderLike(me)) return FAIL('只有领导和运维能调整');
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const ck = ckIn(e), reason = s_(e.reason), rid = s_(e.reqId).slice(0, 64), amt = Math.round(Number(e.amountFen));
    if (!ck) return FAIL('请选客户');
    if (reason.length < 2) return FAIL('请写调整原因');
    if (!rid) return FAIL('缺提交编号');
    if (!amt || Math.abs(amt) > 1e12) return FAIL('调整金额不对');
    const rows = await entriesOf(sc, ck);
    if (!rows.length) return FAIL('这个客户在本单位没有应收记录');
    const ok = await addOnce(E, { _id: 'ara_m_' + sha(sc.unit + '|' + rid), ownerUnit: sc.unit, customerKey: ck, customerName: rows[0].customerName || ck, kind: 'adjust', manual: true, amountFen: amt, dueDate: today(), shipDate: today(), reason: reason.slice(0, 200), reqId: rid, at: now(), by: String(me._openid || me.uid || ''), byName: s_(me.name) });
    const after = await entriesOf(sc, ck);
    return OK({ duplicate: !ok, balanceFen: C.customerState(after, today(), await optsOf(sc.unit, after)).balanceFen });
  }
  // 老账期：改账期天数；带付款条件的：改客户付款条件档案（须填完整条件和原因，留痕，只影响以后的新计划）。只领导、运维
  async function setArTerm(me, e) {
    if (!leaderLike(me)) return FAIL('只有领导和运维能改账期');
    const sc = await scope(me, e); if (sc.err) return FAIL(sc.err);
    const raw = s_(e.customerKey), ck = C.ckNorm(raw);
    if (!ck) return FAIL('请选客户');
    if (!(await customerExists(sc.unit, ck, raw))) return FAIL('这个客户在本单位没有往来');
    const id = termId(sc.unit, ck);
    const old = await docOf(T, id);
    const by = String(me._openid || me.uid || '');
    if (OU.unitPayTerm(sc.unit) && (!OU.unitArLegacy(sc.unit) || e.creditTerms != null)) {   // 集采一律走完整条件；本部（老账期单位）给了条件才走，只给天数仍改天数
      const reason = s_(e.reason);
      if (reason.length < 2) return FAIL('改付款条件要写原因');
      const c = C.checkTerms(e.creditTerms);
      if (!c.ok) return FAIL(c.msg);
      const h = { kind: 'change', at: now(), by: by, byName: s_(me.name), reason: reason.slice(0, 200), from: (old && old.creditTerms) || null, to: c.terms };
      const set = { creditTerms: c.terms, days: c.terms.days, setBy: by, setByName: s_(me.name), setAt: now(), setReason: reason.slice(0, 200), history: ((old && old.history) || []).concat([h]).slice(-50) };
      if (old) await db.collection(T).doc(id).update({ data: set });
      else await addOnce(T, Object.assign({ _id: id, ownerUnit: sc.unit, customerKey: ck, customerName: raw }, set));
      return OK({ days: c.terms.days, creditTerms: c.terms, termsText: C.termsText('credit', c.terms) });
    }
    const n = Math.floor(Number(e.days));
    if (!(n >= 0 && n <= 365)) return FAIL('账期天数不对');
    if (old) await db.collection(T).doc(id).update({ data: { days: n, at: now(), by: by } });
    else await addOnce(T, { _id: id, ownerUnit: sc.unit, customerKey: ck, customerName: raw, days: n, at: now(), by: by });
    return OK({ days: n });
  }

  // ---------- 应收核对（领导、运维）：每张集采赊销计划，库房实发吨数×批准价 对 本计划应收流水之和 ----------
  async function reconcile(unit) {
    const plans = (await readAll('plans', { stockOwner: unit, status: _.in(['approved', 'locked']) }));
    const orders = await readAll('orders', { stockOwner: unit, mode: 'out' });
    const entries = (await readAll(E, { ownerUnit: unit })).filter(function (x) { return x.kind !== 'pay'; });
    const arcs = await readAll(T, { ownerUnit: unit });
    const ordBy = new Map(), entBy = new Map(), arcBy = new Map();
    orders.forEach(function (o) { const k = s_(o.planId); if (!k) return; if (!ordBy.has(k)) ordBy.set(k, []); ordBy.get(k).push(o); });
    entries.forEach(function (x) { const k = s_(x.planId); if (!k) return; if (!entBy.has(k)) entBy.set(k, []); entBy.get(k).push(x); });
    arcs.forEach(function (a) { arcBy.set(a.customerKey, a); });
    const mismatch = [], cashWithAr = [], snapDiff = [], noPayTerm = [];
    plans.forEach(function (p) {
      const id = String(p._id), snap = p.arSnap, os = ordBy.get(id) || [], es = entBy.get(id) || [];
      const code = s_(p.schemeCode || p.code || id);
      if (!snap || C.PAY_TERMS.indexOf(snap.payTerm) < 0) { if (os.length) noPayTerm.push({ planId: id, planCode: code }); return; }
      if (snap.payTerm === 'cash') {
        const bad = es.filter(function (x) { return x.kind === 'ship' || x.kind === 'adjust'; });
        if (bad.length) cashWithAr.push({ planId: id, planCode: code, n: bad.length });
        return;
      }
      let want = 0;
      os.forEach(function (o) { if (o.voided === true || !wxDone(o)) return; linesJC(o, snap).forEach(function (l) { want += l.amountFen; }); });
      const got = es.reduce(function (a, x) { return a + (Number(x.amountFen) || 0); }, 0);
      if (want !== got) mismatch.push({ planId: id, planCode: code, wantFen: want, gotFen: got });
      const a = arcBy.get(snap.customerKey || C.ckNorm(p.customerName));
      const vers = a ? [a.creditTerms].concat((a.history || []).map(function (h) { return h.to; })).filter(Boolean) : [];
      if (!vers.some(function (v) { return C.sameTerms(v, snap.creditTerms); })) snapDiff.push({ planId: id, planCode: code });
    });
    const n = mismatch.length + cashWithAr.length + snapDiff.length;
    return { ownerUnit: unit, count: n, line: '应收核对：不符 ' + n + ' 张', mismatch: mismatch, cashWithAr: cashWithAr, snapDiff: snapDiff, noPayTerm: noPayTerm };
  }
  async function qArReconcile(me, e) {
    if (!leaderLike(me)) return FAIL('只有领导和运维能看应收核对');
    const sc = await scope(me, Object.assign({}, e, { ownerUnit: s_(e && e.ownerUnit) || JC })); if (sc.err) return FAIL(sc.err);
    if (!OU.unitPayTerm(sc.unit)) return FAIL('应收核对只对带付款方式的单位');
    return OK(await reconcile(sc.unit));
  }

  return { syncOrder, linesOf, linesJC, scope, unitsOf, planPayTerm, planArSnap, commitArchive, undoArchive, planArView, reconcile, qArList, qArStatement, qArAging, qArTerms, qArOpenItems, confirmArStatement, snapWithRows, addArPay, addArFollow, adjustAr, setArTerm, qArReconcile, _withLock: withLock };
}

module.exports = { create, E, F, T, JC };
