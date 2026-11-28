'use strict';
// 外部单位寄存货（2026-10-17，方案见 docs/寄存货/外部单位寄存-接口方案-20261017.md）
// 名册 ext_consignors、仓储费账单 ext_fee_bills；授权判据 extGranted、外部账号四个只读接口、管理接口、仓储费算法都在这一个文件。
// 与 settle/index.js 的 extGrantedLocal 同一条规则（settle 不能 require api 的文件，改这里要同步改那边）；
// 只有 settle 入库导入另放对接单位的物采（导入本是物采的活），读与管理仍按这里。
// 依赖（db、判权限、日志）由 index.js 注入，本文件不读环境、不连线上。
const crypto = require('crypto');
const OU = require('./orgunits.js');
const US = require('./unitstock.js');
const SA = require('./stockagg.js');
const { ymdOk } = require('./bjday.js');

const COL = 'ext_consignors', BILL = 'ext_fee_bills', USERS_COL = 'users';   // 字面量常量：集合清单演练 d420 按常量名认集合
const NAME_MAX = 40, SHORT_MAX = 20, RATE_MAX_SEGS = 60, RATE_MAX_FEN = 100000;   // 单价上限 1000 元/吨·天，防手抖
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const YUAN_RE = /^\d{1,6}(\.\d{1,2})?$/;
const EXT_ROLES = ['sales', 'boss'], EXT_ROLE_TXT = { sales: '业务经理', boss: '领导' };   // 外部账号岗位：sales 提计划、boss 审批本货主的计划

// ── 纯函数 ──────────────────────────────────────────────
function monthOk(m) { return typeof m === 'string' && MONTH_RE.test(m); }
function daysOfMonth(m) {
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
  const n = new Date(Date.UTC(y, mo, 0)).getUTCDate(), out = [];
  for (let i = 1; i <= n; i++) out.push(m + '-' + (i < 10 ? '0' : '') + i);
  return out;
}
function nextMonthFirst(m) {
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
  const ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1;
  return ny + '-' + (nm < 10 ? '0' : '') + nm + '-01';
}
// 全称规矩：不空、≤40 字、不含 # 与控制字符、不与内部单位历来名字重名
function nameMsg(name) {
  const s = String(name === undefined || name === null ? '' : name);
  if (!s.trim()) return '请填外部单位全称';
  if (s !== s.trim()) return '全称前后不要带空格';
  if (s.length > NAME_MAX) return '全称最长 ' + NAME_MAX + ' 个字';
  if (s.indexOf('#') >= 0) return '全称不能带 # 号';
  if (/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\uFEFF]/.test(s)) return '全称里有看不见的字符';
  if ((OU.ORG_EVER || OU.ORG_UNITS).indexOf(s) >= 0 || OU.ORG_UNITS.indexOf(s) >= 0 || s === OU.INTERNAL_COMPANY) return '全称不能和内部单位重名';
  return '';
}
// yuan（字符串或数）→ fen 整数；最多两位小数，不接受科学计数法、负数
function yuanToFen(v) {
  const s = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : String(v === undefined || v === null ? '' : v).trim();
  if (!YUAN_RE.test(s)) return null;
  const p = s.split('.');
  const fen = Number(p[0]) * 100 + Number(((p[1] || '') + '00').slice(0, 2));
  return fen <= RATE_MAX_FEN ? fen : null;
}
function rateAt(rates, day) {
  let fen = null;
  (rates || []).forEach(function (r) { if (r && String(r.from) <= day) fen = Number(r.fen) || 0; });   // rates 按 from 升序存，取最后一个 from<=day
  return fen;
}
function orderKg(o) { return (o.items || []).reduce(function (s, it) { return s + Math.round(Number((it && it.weight) || 0) * 1000); }, 0); }
// 某月仓储费：orders＝该货主未作废的入库、出库单（任意日期）；rates＝费率段；upTo＝最后算到哪天（含），不给则算整月
// 只算已生效的订单（入库单、出库单；计划不算），吨数按订单 items 实际吨数换成整千克；日期须是真实存在的北京业务日，格式不对的单挂进 badOrders（不静默当 0）
// 日终在库千克＝截至当天（含）入库千克 − 出库千克；今天之后的单不算；任一日日终为负记进 negDays，并把那几天的出库单号列进 negCodes（调用方须拒出账）
function calcMonth(orders, rates, month, today, upTo) {
  const lim = upTo && upTo < today ? upTo : today;
  const ins = [], outs = [], bad = [];
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true || (o.mode !== 'in' && o.mode !== 'out')) return;
    const d = o.date ? String(o.date) : '';
    if (!ymdOk(d)) { bad.push(String(o.code || o._id || '')); return; }
    if (d > today) return;
    (o.mode === 'in' ? ins : outs).push({ d: d, kg: orderKg(o), code: String(o.code || o._id || '') });
  });
  const rows = (rates || []).slice().sort(function (a, b) { return String(a.from) < String(b.from) ? -1 : 1; });
  const days = [], negDays = []; let sumKg = 0, sumKgFen = 0, noRate = 0;
  daysOfMonth(month).forEach(function (day) {
    if (day > lim) return;
    let kg = 0;
    ins.forEach(function (x) { if (x.d <= day) kg += x.kg; });
    outs.forEach(function (x) { if (x.d <= day) kg -= x.kg; });
    if (kg < 0) { negDays.push(day); }
    const fen = rateAt(rows, day);
    if (fen === null) noRate++;
    days.push({ d: day, kg: kg, fen: fen === null ? 0 : fen });
    if (kg > 0) { sumKg += kg; sumKgFen += kg * (fen === null ? 0 : fen); }
  });
  const negCodes = [];
  outs.forEach(function (x) { if (negDays.indexOf(x.d) >= 0 && negCodes.indexOf(x.code) < 0) negCodes.push(x.code); });
  return { days: days, tonDays: Number((sumKg / 1000).toFixed(3)), amountFen: Math.round(sumKgFen / 1000), noRateDays: noRate, negDays: negDays, negCodes: negCodes, badOrders: bad };
}
function fenText(f) {
  const n = Math.round(Number(f) || 0), neg = n < 0, a = Math.abs(n);
  const y = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + y + '.' + ('0' + (a % 100)).slice(-2);
}
function billId(consignorId, month, v) { return 'efb_' + consignorId + '_' + month.replace('-', '') + '_v' + (v || 1); }
function verOf(b) { const m = /_v(\d+)$/.exec(String((b && b._id) || '')); return m ? Number(m[1]) : 1; }

// ── 工厂 ────────────────────────────────────────────────
// 2026-10-30 用户令「外部寄存货先关闭」：总开关，环境变量 EXT_CONSIGN_OPEN＝'1' 才开，没设＝关。
//   关着时名册一律当空（下拉不出外部货主、外部账号认不出货主），外部寄存接口一律回「不存在」同一句；内部单位寄存不受影响。settle 导入同一个开关。
function extOpen() { return process.env.EXT_CONSIGN_OPEN === '1'; }

function create(d) {
  const db = d.db, _ = d.db.command, fail = d.fail, done = d.done, NOPE = d.nope;
  const nope = function () { return fail(NOPE); };

  async function roster(ctx) {
    if (!extOpen()) return [];
    if (ctx && ctx.extRoster) return ctx.extRoster;
    let r;
    try { r = await db.collection(COL).limit(1000).get(); }
    catch (err) { if (err && (Number(err.errCode) === -502005 || /not exist|不存在/.test(String(err.message || '')))) r = { data: [] }; else throw err; }   // 集合还没建＝名册为空
    const rows = (r && r.data) || [];
    if (rows.length >= 1000) { const e = new Error('外部单位名册超过 1000 条没读全'); e.tooMany = true; e.readDown = true; throw e; }
    if (ctx) ctx.extRoster = rows;
    return rows;
  }
  function forget(ctx) { if (ctx) delete ctx.extRoster; }
  const topBoss = function (me) { return !!me && me.role === 'boss' && require('./orgdoc.js').bookCanUser(me); };   // 2026-11-03 问499 修补四 3：与 docScopeOf 同源，空单位／贸易无 bookAll 不得名册账单
  const hostBoss = function (me, host) { return !!me && me.role === 'boss' && require('./orgdoc.js').docScopeOf(me) === String(host); };   // 2026-11-03 问499 修补四 3
  const hostSales = function (me, host) { return !!me && me.role === 'sales' && String(me.orgUnit || '') === String(host); };
  const isAdmin = function (me) { return !!me && me.role === 'admin'; };
  const act = function (me) { return !!d.isActive(me); };

  // 能看到哪些外部货主（全称）：submit＝只含 active；read＝active＋closed
  async function extGranted(me, purpose, ctx) {
    if (!act(me)) return [];
    const rows = await roster(ctx);
    const field = purpose === 'submit' ? 'unitStockSubmitUnits' : 'unitStockReadUnits';
    const named = Array.isArray(me[field]) ? me[field].map(String) : [];
    const staff = ['sales', 'keeper', 'boss'].indexOf(me.role) >= 0;
    const top = topBoss(me) || isAdmin(me);   // 10-29 用户令：运维与公司级领导同拿全部名册（status 条件照旧）；settle 的同名规则同步
    const out = [];
    rows.forEach(function (r) {
      if (r.status !== 'active' && !(purpose !== 'submit' && r.status === 'closed')) return;
      const ok = top || (staff && String(me.orgUnit || '') === String(r.hostUnit)) || named.indexOf(r.name) >= 0;
      if (ok && out.indexOf(r.name) < 0) out.push(r.name);
    });
    return out;
  }
  async function infoByName(name, ctx) {
    const n = String(name || '');
    if (!n) return null;
    return (await roster(ctx)).filter(function (r) { return r.name === n; })[0] || null;
  }
  // 客户账号 submitPlan 带 consign 时：服务端认货主
  async function consignOwner(me, ctx) {
    const id = String((me && me.extConsignor) || '');
    if (!id) return { err: NOPE };
    const r = (await roster(ctx)).filter(function (x) { return x._id === id; })[0];
    if (!r) return { err: NOPE };
    if (r.status !== 'active') return { err: '该寄存单位已停用，不能再提出库计划' };
    return { owner: r.name, host: r.hostUnit, extRole: String(me.extRole || '') };
  }

  async function ordersOf(name) {
    const w = { stockOwner: name, voided: _.neq(true), mode: _.in(['in', 'out']) };
    return (await d.readAll('orders', w, { field: { date: true, mode: true, items: true, voided: true, code: true, truck: true } })).data || [];
  }
  async function billsWhere(w) {
    try { return (await d.readAll(BILL, w)).data || []; }
    catch (err) { if (err && (Number(err.errCode) === -502005 || /not exist|不存在/.test(String(err.message || '')))) return []; throw err; }
  }
  const lastBillMonth = function (bills) {   // 已出（issued/paid）账单里最晚的一个月
    let m = '';
    bills.forEach(function (b) { if ((b.status === 'issued' || b.status === 'paid' || b.status === 'void') && b.month > m) m = b.month; });
    return m;
  };
  const seeOk = function (me, host) { return isAdmin(me) || topBoss(me) || hostBoss(me, host) || hostSales(me, host); };

  // ── 名册 ──
  async function qExtConsignors(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!d.isInternal(me)) return nope();
    const all = await roster(ctx);
    let list;
    if (isAdmin(me) || topBoss(me)) list = all;
    else { const names = await extGranted(me, 'read', ctx); list = all.filter(function (r) { return names.indexOf(r.name) >= 0; }); }
    const money = isAdmin(me) || me.role === 'boss';
    return done({ list: list.map(function (r) {
      const o = { id: r._id, name: r.name, short: r.short || '', hostUnit: r.hostUnit, status: r.status, rev: r.rev || 0 };
      if (money) o.rates = (r.rates || []).map(function (x) { return { from: x.from, fen: x.fen, yuan: fenText(x.fen) }; });
      return o;
    }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }) });
  }
  async function saveExtConsignor(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!(isAdmin(me) || topBoss(me))) return nope();
    const host = String((e && e.hostUnit) || '').trim();
    if (US.US_UNITS.indexOf(host) < 0) return fail('请选对接单位（须是内部单位）');
    const short = String((e && e.short) || '').trim();
    if (short.length > SHORT_MAX) return fail('简称最长 ' + SHORT_MAX + ' 个字');
    const status = e && e.status !== undefined && e.status !== '' ? String(e.status) : 'active';
    if (status !== 'active' && status !== 'closed') return fail('状态只能是启用或停用');
    const id = String((e && e.id) || '').trim();
    forget(ctx);
    const all = await roster(ctx);
    if (!id) {
      const bad = nameMsg(e && e.name);
      if (bad) return fail(bad);
      if (all.some(function (r) { return r.name === e.name; })) return fail('已有同名的外部单位');
      if (status !== 'active') return fail('新建时状态须为启用');
      const doc = { _id: 'ext_' + crypto.randomBytes(6).toString('hex'), name: e.name, short: short, hostUnit: host, status: 'active', rates: [],
        rev: 1, logs: [d.logOf(me, '新建外部单位', e.name + ' · 对接 ' + host)], createdBy: String(me.name || ''), createdAt: new Date() };
      try { await db.collection(COL).add({ data: doc }); } catch (err) { forget(ctx); throw err; }
      forget(ctx);
      await d.oplog(me, '新建外部单位', doc._id + ' ' + doc.name);
      return done({ id: doc._id, rev: 1 });
    }
    const cur = all.filter(function (r) { return r._id === id; })[0];
    if (!cur) return nope();
    if (e.name !== undefined && String(e.name) !== cur.name) return fail('全称建好后不能改；要换名请停用这个、另建一个');
    if (e.rev === undefined || e.rev === null || Number(e.rev) !== Number(cur.rev || 0)) return fail('这条刚被改过，请刷新后再改');
    const note = (cur.hostUnit !== host ? '对接 ' + cur.hostUnit + '→' + host + ' ' : '') + (cur.status !== status ? '状态 ' + cur.status + '→' + status + ' ' : '') + (cur.short !== short ? '简称改' : '');
    const u = await db.collection(COL).where({ _id: id, rev: cur.rev }).update({ data: { short: short, hostUnit: host, status: status, rev: _.inc(1), logs: _.push([d.logOf(me, '修改外部单位', note.trim() || '无变化')]) } });
    forget(ctx);
    if (!(u && u.stats && u.stats.updated >= 1)) return fail('这条刚被改过，请刷新后再改');
    await d.oplog(me, '修改外部单位', id + ' ' + note.trim());
    return done(Object.assign({ id: id, rev: Number(cur.rev || 0) + 1 }, cur.hostUnit !== host ? { onlyNewDocs: true } : {}));
  }
  async function setExtFeeRate(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!(isAdmin(me) || topBoss(me))) return nope();
    forget(ctx);
    const cur = (await roster(ctx)).filter(function (r) { return r._id === String((e && e.id) || ''); })[0];
    if (!cur) return nope();
    const from = String((e && e.from) || '');
    if (!ymdOk(from)) return fail('起始日期不对');
    const fen = yuanToFen(e.yuan);
    if (fen === null) return fail('费率只能是 0 到 1000 元，最多两位小数');
    if (e.rev === undefined || e.rev === null || Number(e.rev) !== Number(cur.rev || 0)) return fail('这条刚被改过，请刷新后再改');
    const bills = await billsWhere({ consignorId: cur._id });
    const lm = lastBillMonth(bills);
    if (lm && from < nextMonthFirst(lm)) return fail('已经出过 ' + lm + ' 的账单，新费率不能早于 ' + nextMonthFirst(lm));
    const rates = (cur.rates || []).map(function (x) { return { from: x.from, fen: x.fen }; });
    const last = rates.length ? rates[rates.length - 1].from : '';
    if (rates.length && from <= last) return fail('费率只能往后加，新一段起始日须晚于已有最后一段（' + last + '）');
    rates.push({ from: from, fen: fen });
    if (rates.length > RATE_MAX_SEGS) return fail('费率段太多了');
    const u = await db.collection(COL).where({ _id: cur._id, rev: cur.rev }).update({ data: { rates: rates, rev: _.inc(1), logs: _.push([d.logOf(me, '加费率', from + ' 起 ' + fenText(fen) + ' 元/吨·天')]) } });
    forget(ctx);
    if (!(u && u.stats && u.stats.updated >= 1)) return fail('这条刚被改过，请刷新后再改');
    await d.oplog(me, '加费率', cur._id + ' ' + from + ' ' + fenText(fen));
    return done({ id: cur._id, rev: Number(cur.rev || 0) + 1 });
  }
  async function bindExtUser(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!(isAdmin(me) || topBoss(me))) return nope();
    const uid = String((e && e.userId) || '').trim();
    if (!uid) return nope();
    const cid = String((e && e.consignorId) || '').trim();
    const target = cid ? (await roster(ctx)).filter(function (r) { return r._id === cid; })[0] : null;
    if (cid && !target) return nope();
    if (target && target.status !== 'active') return fail('该外部单位已停用，不能再绑账号');
    const g = await db.collection(USERS_COL).where({ _id: uid }).limit(1).get();
    const u = ((g && g.data) || [])[0];
    if (!u || u.role !== 'guest') return fail('只有客户账号能绑定外部单位');
    if (cid && !act(u)) return fail('这个账号未启用，不能绑定');
    const old = String(u.extConsignor || ''), oldRole = String(u.extRole || '');
    // 2026-10-25 W08v2：绑定时必须选岗位（'sales' 提计划｜'boss' 审批），一个账号一个岗位；解绑（consignorId 空）不收岗位，并清掉
    const role = String((e && e.extRole) || '');
    if (cid && EXT_ROLES.indexOf(role) < 0) return fail('请选岗位：业务经理或领导');
    if (old === cid && (!cid || oldRole === role)) return done({ userId: uid, consignorId: cid, extRole: cid ? role : '', unchanged: true });
    // 一个账号只绑一家（字段单值）；换绑、改岗、解绑都写进账号日志和操作日志
    const act0 = !cid ? '解绑外部单位' : (old === cid ? '改外部岗位' : (old ? '换绑外部单位' : '绑定外部单位'));
    const txt = old === cid ? (EXT_ROLE_TXT[oldRole] || '无') + ' → ' + EXT_ROLE_TXT[role] : (old || '无') + ' → ' + (cid || '无') + (cid ? '（' + EXT_ROLE_TXT[role] + '）' : '');
    await db.collection(USERS_COL).where({ _id: uid }).update({ data: { extConsignor: cid, extRole: cid ? role : '', extBoundBy: String(me.name || ''), extBoundAt: new Date(), logs: _.push([d.logOf(me, act0, txt)]) } });
    await d.oplog(me, act0, uid + ' ' + txt);
    return done({ userId: uid, consignorId: cid, extRole: cid ? role : '' });
  }

  // W08 绑账号半屏的两个只读口（2026-10-17）：只运维、公司领导；字段只给 id、姓名、公司、手机号末四位——不下发整号、openid、岗位以外的任何东西
  const bindView = function (u) { return { id: u._id, name: String(u.name || ''), company: String(u.company || ''), phoneTail: String(u.phone || '').slice(-4) }; };
  const boundView = function (u) { return Object.assign(bindView(u), { extRole: String(u.extRole || '') }); };   // 已绑列表多一个岗位（W08v2 的岗位胶囊），待绑候选仍不带
  const BIND_FIELD = { name: true, company: true, phone: true, extConsignor: true, extRole: true };
  async function qExtBindable(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!(isAdmin(me) || topBoss(me))) return nope();
    const rows = (await d.readAll(USERS_COL, { role: 'guest', status: 'active' }, { field: BIND_FIELD })).data || [];
    return done({ list: rows.filter(function (u) { return !u.extConsignor; }).map(bindView).sort(function (a, b) { return a.name < b.name ? -1 : 1; }) });
  }
  async function qExtBound(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!(isAdmin(me) || topBoss(me))) return nope();
    const cid = String((e && e.id) || '').trim();
    if (!cid || !(await roster(ctx)).some(function (r) { return r._id === cid; })) return nope();
    const rows = (await d.readAll(USERS_COL, { role: 'guest', extConsignor: cid }, { field: BIND_FIELD })).data || [];
    return done({ list: rows.map(boundView).sort(function (a, b) { return a.name < b.name ? -1 : 1; }) });
  }

  // ── 账单 ──
  function billView(b, withDays) {
    const o = { id: b._id, consignorId: b.consignorId, name: b.name, hostUnit: b.hostUnit, month: b.month, status: b.status, tonDays: b.tonDays,
      amountFen: b.amountFen, amountText: fenText(b.amountFen), noRateDays: b.noRateDays, rev: b.rev || 0, issuedAt: b.issuedAt || null, paidAt: b.paidAt || null,
      replaces: b.replaces || '', replacedBy: b.replacedBy || '' };
    if (b.status === 'void') { o.voidReason = b.voidReason || ''; o.voidBy = b.voidBy || ''; o.voidAt = b.voidAt || null; }
    if (withDays) { o.days = b.days || []; o.rates = (b.rates || []).map(function (x) { return { from: x.from, fen: x.fen }; }); }
    return o;
  }
  async function genExtFeeBill(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    const cur = (await roster(ctx)).filter(function (r) { return r._id === String((e && e.consignorId) || ''); })[0];
    if (!cur) return nope();
    if (!(isAdmin(me) || topBoss(me) || hostBoss(me, cur.hostUnit))) return nope();
    const month = String((e && e.month) || '');
    if (!monthOk(month)) return fail('月份格式不对');
    const today = d.today();
    if (month >= today.slice(0, 7)) return fail('这个月还没过完，月底之后再出账单');
    const all = (await billsWhere({ consignorId: cur._id, month: month })).sort(function (x, y) { return verOf(x) - verOf(y); });
    const ex = all.length ? all[all.length - 1] : null;
    if (ex && (ex.status === 'issued' || ex.status === 'paid')) return fail('这个月的账单已经出了（' + (ex.status === 'paid' ? '已到账' : '已出') + '），要改请先作废');
    const calc = calcMonth(await ordersOf(cur.name), cur.rates, month, today);
    if (calc.badOrders.length) return fail('有单据日期不对，先核再出账：' + calc.badOrders.slice(0, 20).join('、'));
    if (calc.negDays.length) return fail('有 ' + calc.negDays.length + ' 天日终在库为负（出库多于入库），先核这些单再出账：' + (calc.negCodes.slice(0, 20).join('、') || '（入库缺单）') + (calc.noRateDays ? '；另有 ' + calc.noRateDays + ' 天没配费率' : ''));
    const reuse = ex && ex.status === 'draft';
    const id = reuse ? ex._id : billId(cur._id, month, ex ? verOf(ex) + 1 : 1);
    const snap = { consignorId: cur._id, name: cur.name, hostUnit: cur.hostUnit, month: month, days: calc.days, tonDays: calc.tonDays, amountFen: calc.amountFen,
      noRateDays: calc.noRateDays, rates: (cur.rates || []).map(function (x) { return { from: x.from, fen: x.fen }; }), status: 'draft', genAt: new Date(), genBy: String(me.name || '') };
    const lg = d.logOf(me, reuse ? '重算账单' : '生成账单', month + ' 合计 ' + fenText(calc.amountFen) + ' 元' + (calc.noRateDays ? '（' + calc.noRateDays + ' 天无费率）' : ''));
    if (!reuse) {
      const extra = ex ? { replaces: ex._id } : {};
      try { await db.collection(BILL).add({ data: Object.assign({ _id: id, rev: 1, logs: [lg] }, snap, extra) }); }
      catch (err) { if (err && Number(err.errCode) === -502001) return fail('刚有人在出这张账单，请刷新'); throw err; }
      if (ex) await db.collection(BILL).where({ _id: ex._id, status: 'void' }).update({ data: { replacedBy: id } });   // 旧版只补指向新版，其余永不改
      await d.oplog(me, '生成仓储费账单', id);
      return done({ id: id, rev: 1, bill: billView(Object.assign({ _id: id, rev: 1 }, snap), true), noRateDays: calc.noRateDays });
    }
    const u = await db.collection(BILL).where({ _id: id, rev: ex.rev, status: 'draft' }).update({ data: Object.assign({ rev: _.inc(1), logs: _.push([lg]) }, snap) });
    if (!(u && u.stats && u.stats.updated >= 1)) return fail('刚有人在改这张账单，请刷新');
    await d.oplog(me, '重算仓储费账单', id);
    return done({ id: id, rev: Number(ex.rev || 0) + 1, bill: billView(Object.assign({ _id: id, rev: Number(ex.rev || 0) + 1 }, snap), true), noRateDays: calc.noRateDays });
  }
  async function billStep(me, e, ctx, cfg) {   // 公共：按 id 取单、验角色、验状态、带 rev 改
    if (!act(me)) return fail('账号未启用');
    const id = String((e && e.id) || '');
    const b = id ? (await billsWhere({ _id: id }))[0] : null;
    if (!b) return nope();
    if (!cfg.who(me, b)) return nope();
    if (e.rev === undefined || e.rev === null || Number(e.rev) !== Number(b.rev || 0)) return fail('这张账单刚被改过，请刷新后再试');
    if (b.status !== cfg.from) return fail('这张账单现在是「' + ({ draft: '草稿', issued: '已出', paid: '已到账', void: '已作废' }[b.status] || b.status) + '」，不能' + cfg.verb);
    const pre = cfg.pre ? cfg.pre(e) : '';
    if (pre) return fail(pre);
    const upd = Object.assign({ status: cfg.to, rev: _.inc(1), logs: _.push([d.logOf(me, cfg.verb, cfg.note ? cfg.note(e, b) : '')]) }, cfg.set ? cfg.set(e, me) : {});
    const u = await db.collection(BILL).where({ _id: id, rev: b.rev, status: cfg.from }).update({ data: upd });
    if (!(u && u.stats && u.stats.updated >= 1)) return fail('这张账单刚被改过，请刷新后再试');
    await d.oplog(me, cfg.verb + '仓储费账单', id);
    return done({ id: id, status: cfg.to, rev: Number(b.rev || 0) + 1 });
  }
  const issueExtFeeBill = function (me, e, ctx) { return billStep(me, e, ctx, { from: 'draft', to: 'issued', verb: '出账', who: function (m, b) { return topBoss(m) || hostBoss(m, b.hostUnit) || isAdmin(m); },
    set: function (x, m) { return { issuedAt: new Date(), issuedBy: String(m.name || '') }; }, note: function (x, b) { return b.month + ' ' + fenText(b.amountFen) + ' 元'; } }); };
  const markExtFeePaid = function (me, e, ctx) { return billStep(me, e, ctx, { from: 'issued', to: 'paid', verb: '登记到账', who: function (m) { return topBoss(m) || isAdmin(m); },
    pre: function (x) { const p = String(x.paidAt || ''); if (!ymdOk(p) || p > d.today()) return '到账日期不对'; if (String(x.note || '').length > 60) return '备注最长 60 字'; return ''; },
    set: function (x) { return { paidAt: String(x.paidAt), paidNote: String(x.note || '').trim().slice(0, 60) }; }, note: function (x) { return String(x.paidAt) + ' ' + String(x.note || '').trim().slice(0, 60); } }); };
  const voidExtFeeBill = function (me, e, ctx) { return billStep(me, e, ctx, { from: 'issued', to: 'void', verb: '作废', who: function (m) { return topBoss(m) || isAdmin(m); },
    pre: function (x) { const r = String(x.reason || '').trim(); return r.length < 2 ? '请写作废原因（至少两个字）' : (r.length > 60 ? '原因最长 60 字' : ''); },
    set: function (x, m) { return { voidReason: String(x.reason).trim().slice(0, 60), voidAt: new Date(), voidBy: String(m.name || '') }; }, note: function (x) { return String(x.reason).trim().slice(0, 60); } }); };

  async function qExtFeeBills(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!d.isInternal(me)) return nope();
    const w = {};
    if (e && e.month !== undefined && e.month !== '') { if (!monthOk(String(e.month))) return fail('月份格式不对'); w.month = String(e.month); }
    if (e && e.consignorId) w.consignorId = String(e.consignorId);
    const list = (await billsWhere(w)).filter(function (b) { return seeOk(me, b.hostUnit); });
    return done({ list: list.map(function (b) { return billView(b, false); }).sort(function (a, b) { return a.month < b.month ? 1 : a.month > b.month ? -1 : (a.name < b.name ? -1 : 1); }) });
  }
  async function qExtFeeBill(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!d.isInternal(me)) return nope();
    const b = (await billsWhere({ _id: String((e && e.id) || '') }))[0];
    if (!b || !seeOk(me, b.hostUnit)) return nope();
    const bv = billView(b, true);
    if (b.status === 'issued' || b.status === 'paid') {   // 只读：按现单据重算，不动账单
      const c2 = calcMonth(await ordersOf(b.name), b.rates, b.month, d.today());
      bv.recalc = { amountFen: c2.amountFen, amountText: fenText(c2.amountFen), diffFen: c2.amountFen - b.amountFen, diffText: fenText(c2.amountFen - b.amountFen), negDays: c2.negDays.length, badOrders: c2.badOrders.length };
    }
    return done({ bill: bv, logs: (b.logs || []).map(function (l) { return { t: l.t, by: l.by, act: l.act, note: l.note }; }) });
  }
  async function qExtFeePreview(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!d.isInternal(me)) return nope();
    const cur = (await roster(ctx)).filter(function (r) { return r._id === String((e && e.consignorId) || ''); })[0];
    if (!cur || !seeOk(me, cur.hostUnit)) return nope();
    const today = d.today(), month = e && e.month ? String(e.month) : today.slice(0, 7);
    if (!monthOk(month)) return fail('月份格式不对');
    if (month > today.slice(0, 7)) return fail('还没到这个月');
    const calc = calcMonth(await ordersOf(cur.name), cur.rates, month, today, today);
    return done({ preview: { consignorId: cur._id, name: cur.name, month: month, upTo: calc.days.length ? calc.days[calc.days.length - 1].d : '', days: calc.days, tonDays: calc.tonDays, amountFen: calc.amountFen, amountText: fenText(calc.amountFen), noRateDays: calc.noRateDays } });
  }

  // 欠出账的月份：各货主自首笔入库月起到上月止，没有 issued/paid 账单的月
  async function qExtFeeDue(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    if (!d.isInternal(me)) return nope();
    const today = d.today(), last = (function () { const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)); const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return py + '-' + (pm < 10 ? '0' : '') + pm; })();
    const out = [];
    for (const r of await roster(ctx)) {
      if (r.status !== 'active' && r.status !== 'closed') continue;
      if (!seeOk(me, r.hostUnit) || !(isAdmin(me) || topBoss(me) || me.role === 'boss' || me.role === 'sales')) continue;
      const ins = (await ordersOf(r.name)).filter(function (o) { return o.mode === 'in' && ymdOk(String(o.date || '')); }).map(function (o) { return String(o.date).slice(0, 7); }).sort();
      if (!ins.length) continue;
      const bills = await billsWhere({ consignorId: r._id });
      const got = {}; bills.forEach(function (b) { if (b.status === 'issued' || b.status === 'paid') got[b.month] = 1; });
      const miss = []; let m = ins[0];
      while (m <= last) { if (!got[m]) miss.push(m); m = nextMonthFirst(m).slice(0, 7); }
      if (miss.length) out.push({ consignorId: r._id, name: r.name, hostUnit: r.hostUnit, status: r.status, months: miss });
    }
    return done({ list: out.sort(function (a, b) { return a.name < b.name ? -1 : 1; }) });
  }

  // ── 外部账号（客户账号 + users.extConsignor）只读 ──
  async function mineOf(me, ctx) {
    if (!act(me) || me.role !== 'guest') return null;
    const id = String(me.extConsignor || '');
    return id ? ((await roster(ctx)).filter(function (r) { return r._id === id; })[0] || null) : null;
  }
  async function qExtMine(me, e, ctx) {
    const c = await mineOf(me, ctx);
    if (!c) return nope();
    const stock = await SA.stockBySpec(db, undefined, c.name);
    const reserved = await SA.reservedBySpec(db, null, c.name);
    const specs = stock.map(function (r) {
      const k = r.key || SA.key(r._id), rv = reserved[k] || { w: 0, p: 0 };
      const have = Number(((r.inW || 0) - (r.outW || 0)).toFixed(3));
      return { spec: String(r._id || ''), stockTons: have, reservedTons: Number(Number(rv.w || 0).toFixed(3)), availTons: Number((have - Number(rv.w || 0)).toFixed(3)),
        stockPieces: Math.max(0, (r.inP || 0) - (r.outP || 0)), availPieces: Math.max(0, ((r.inP || 0) - (r.outP || 0)) - Math.round(Number(rv.p || 0))) };
    }).filter(function (s) { return s.stockTons > 0.0005 || s.reservedTons > 0.0005; });
    return done({ name: c.name, short: c.short || '', status: c.status, extRole: String((me && me.extRole) || ''), specs: specs,
      totalTons: Number(specs.reduce(function (s, x) { return s + x.stockTons; }, 0).toFixed(3)), availTons: Number(specs.reduce(function (s, x) { return s + Math.max(0, x.availTons); }, 0).toFixed(3)) });
  }
  async function qExtFlows(me, e, ctx) {
    const c = await mineOf(me, ctx);
    if (!c) return nope();
    const today = d.today();
    const mon = e && e.month ? String(e.month) : '';
    if (mon && !monthOk(mon)) return fail('月份格式不对');
    const rows = [];
    (await ordersOf(c.name)).forEach(function (o) {
      const dt = String(o.date || '');
      if (dt > today || (mon && dt.slice(0, 7) !== mon)) return;
      (o.items || []).forEach(function (it) {
        rows.push({ date: dt, kind: o.mode === 'in' ? 'in' : 'out', code: String(o.code || ''), spec: String((it && it.spec) || ''), pieces: Math.round(Number((it && it.pieces) || 0)),
          tons: Number(Number((it && it.weight) || 0).toFixed(3)), truck: String(o.truck || '') });
      });
    });
    rows.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.code < b.code ? 1 : -1); });
    return done({ name: c.name, list: rows.slice(0, 500), more: rows.length > 500 });
  }
  async function qExtBills(me, e, ctx) {
    const c = await mineOf(me, ctx);
    if (!c) return nope();
    const list = (await billsWhere({ consignorId: c._id, status: _.in(['issued', 'paid']) })).map(function (b) { return billView(b, false); });
    list.forEach(function (o) { delete o.hostUnit; delete o.rev; delete o.consignorId; });
    return done({ list: list.sort(function (a, b) { return a.month < b.month ? 1 : -1; }) });
  }
  async function qExtBill(me, e, ctx) {
    const c = await mineOf(me, ctx);
    if (!c) return nope();
    const b = (await billsWhere({ _id: String((e && e.id) || '') }))[0];
    if (!b || b.consignorId !== c._id || (b.status !== 'issued' && b.status !== 'paid')) return nope();
    const o = billView(b, true);
    delete o.hostUnit; delete o.rev; delete o.consignorId;
    return done({ bill: o });
  }

  // ── 2026-10-25 W14：外部计划（外部业务经理提、外部领导审批本货主的计划；我方业务经理确认、我方领导审批两步取消）──
  // 过滤与权限全在服务端：货主只认本账号绑定的名册行（前端不传货主）；岗位不符、未绑定、别家货主的计划一律与「不存在」同一句话
  const PLANS_COL = 'plans', ORDERS_COL = 'orders';
  const bjText = function (t) {   // 北京时间 MM-DD HH:mm；缺了给空串
    if (!t) return '';
    const ms = new Date(t).getTime();
    return Number.isFinite(ms) ? new Date(ms + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ') : '';
  };
  const planRowView = function (r) { return { spec: String((r && r.spec) || ''), pieces: Math.round(Number((r && r.pieces) || 0)), tons: Number(Number((r && r.weight) || 0).toFixed(3)) }; };   // 不带单价、行级项目与地址以外的任何东西
  function planView(p, ordersOfPlan, withChain) {
    const trucks = (Array.isArray(p.trucks) ? p.trucks : []).map(function (t) { return { truckNo: String((t && t.truckNo) || ''), driver: String((t && t.driver) || ''), rows: ((t && t.rows) || []).map(planRowView) }; });
    const o = { planId: String(p._id), rev: Number(p.rev || 0), code: String(p.schemeCode || ''), status: String(p.status || ''), tons: Number(Number(p.totalWeight || 0).toFixed(3)),
      byName: String(p.byName || ''), submittedAt: bjText(p.createTime), projectName: String(p.projectName || ''), address: String(p.address || ''),
      rows: (Array.isArray(p.rows) ? p.rows : []).map(planRowView), trucks: trucks };
    if (p.status === 'rejected') { o.reviewNote = String(p.reviewNote || ''); o.reviewBy = String(p.reviewBy || ''); o.reviewAt = bjText(p.reviewTime); }
    if (p.status === 'approved' || p.status === 'locked') { o.reviewBy = String(p.reviewBy || ''); o.reviewAt = bjText(p.reviewTime); }
    if (withChain) {
      const os = ordersOfPlan || [];
      const all = function (f) { return os.length > 0 && os.every(f); };
      const lastAt = function (k) { let m = ''; os.forEach(function (x) { const v = bjText(x[k]); if (v > m) m = v; }); return m; };
      const apr = p.status === 'approved' || p.status === 'locked' || os.length > 0;
      const exp = all(function (x) { return x.exported === true; });
      const wx = all(function (x) { return x.wxStatus === 'kconfirm' || x.wxStatus === 'done' || x.wbConfirmed === true; });
      const cf = all(function (x) { return x.wbConfirmed === true || x.wxStatus === 'done'; });
      o.chain = [{ k: '已提', done: true, at: o.submittedAt }, { k: '已批', done: apr, at: apr ? bjText(p.reviewTime) : '' },
        { k: '已导出', done: exp, at: exp ? lastAt('exportTime') : '' }, { k: '闻喜库已拍', done: wx, at: '' }, { k: '库管已确认', done: cf, at: cf ? lastAt('wbConfirmTime') : '' }];
      o.stage = p.status === 'rejected' ? '已驳回' : p.status === 'customer_submitted' ? '待审批' : cf ? '已完成' : (exp || wx) ? '待库管确认' : apr ? '已通过' : '审批中';
    }
    return o;
  }
  async function planOrders(ids) {
    const out = {};
    for (let i = 0; i < ids.length; i += 100) {
      const rows = (await d.readAll(ORDERS_COL, { planId: _.in(ids.slice(i, i + 100)), voided: _.neq(true) }, { field: { planId: true, exported: true, exportTime: true, wxStatus: true, wbConfirmed: true, wbConfirmTime: true } })).data || [];
      rows.forEach(function (x) { const k = String(x.planId || ''); (out[k] = out[k] || []).push(x); });
    }
    return out;
  }
  async function plansOfOwner(name) {
    const rows = (await d.readAll(PLANS_COL, { stockOwner: name }, { field: { schemeCode: true, status: true, totalWeight: true, byName: true, createTime: true, projectName: true, address: true, rows: true, trucks: true, rev: true,
      reviewNote: true, reviewBy: true, reviewTime: true, stockOwner: true } })).data || [];
    return rows.filter(function (p) { return p.status !== 'canceled'; }).sort(function (a, b) { return new Date(b.createTime || 0).getTime() - new Date(a.createTime || 0).getTime(); }).slice(0, 200);
  }
  // 外部账号的岗位：绑定了、名册里在、岗位是 sales 或 boss；返回 { c, role }，不符返回 null
  async function extSeat(me, ctx) {
    const c = await mineOf(me, ctx);
    const role = String((me && me.extRole) || '');
    return c && EXT_ROLES.indexOf(role) >= 0 ? { c: c, role: role } : null;
  }
  async function qExtPlans(me, e, ctx) {
    if (!act(me)) return fail('账号未启用');
    const seg = String((e && e.seg) || '');
    if (['todo', 'done', 'mine'].indexOf(seg) < 0) return fail('分段不对');
    let c = null;
    if (me.role === 'guest') {
      const st = await extSeat(me, ctx);
      if (!st || (seg === 'mine' ? st.role !== 'sales' : st.role !== 'boss')) return nope();
      c = st.c;
    } else if (isAdmin(me) || topBoss(me)) {   // 公司领导、运维只读：带名册 id
      c = (await roster(ctx)).filter(function (r) { return r._id === String((e && e.consignorId) || ''); })[0];
      if (!c) return nope();
    } else return nope();
    const all = await plansOfOwner(c.name);
    const pick = all.filter(function (p) { return seg === 'todo' ? p.status === 'customer_submitted' : seg === 'done' ? p.status !== 'customer_submitted' : true; });
    const os = seg === 'mine' ? await planOrders(pick.map(function (p) { return String(p._id); })) : {};
    return done({ name: c.name, seg: seg, todoCount: all.filter(function (p) { return p.status === 'customer_submitted'; }).length,
      list: pick.map(function (p) { return planView(p, os[String(p._id)], seg === 'mine'); }) });
  }
  // 外部领导批准、驳回前的共同关卡（index.js 的 extApprovePlan／extRejectPlan 先过这里）：岗位 boss、计划属于本货主、待审批、不是自己提的、所见版本对得上
  async function planGate(me, e, ctx) {
    if (!act(me)) return { res: fail('账号未启用') };
    const adm = me.role === 'admin';   // 问349：运维全功能——可代外部货主领导受理，不限本人决定、不限自批；留痕「运维代办」，只记不拦
    const st = me.role === 'guest' ? await extSeat(me, ctx) : null;
    if (!adm && (!st || st.role !== 'boss')) return { res: nope() };
    const id = String((e && e.planId) || '');
    if (!id) return { res: nope() };
    let p;
    try { p = ((await db.collection(PLANS_COL).doc(id).get()) || {}).data; } catch (err) { p = null; }
    if (!p) return { res: nope() };
    if (adm ? !String(p.stockOwner || '').trim() : String(p.stockOwner || '') !== st.c.name) return { res: nope() };
    if (p.status !== 'customer_submitted') return { res: fail('该计划已处理，请下拉刷新') };
    if (!adm && String(p._openid || '') === String(me._openid || '')) return { res: fail('不能审批自己提交的计划') };
    if (e.rev === undefined || e.rev === null || Number(e.rev) !== Number(p.rev || 0)) return { res: fail('这张计划刚被改过，请刷新后再审') };
    return { plan: p, owner: adm ? { name: String(p.stockOwner) } : st.c, proxy: adm };
  }

  const api = { roster: roster, forget: forget, extGranted: extGranted, infoByName: infoByName, consignOwner: consignOwner,
    qExtConsignors: qExtConsignors, saveExtConsignor: saveExtConsignor, setExtFeeRate: setExtFeeRate, bindExtUser: bindExtUser, qExtBindable: qExtBindable, qExtBound: qExtBound,
    genExtFeeBill: genExtFeeBill, issueExtFeeBill: issueExtFeeBill, markExtFeePaid: markExtFeePaid, voidExtFeeBill: voidExtFeeBill,
    qExtFeeBills: qExtFeeBills, qExtFeeDue: qExtFeeDue, qExtFeeBill: qExtFeeBill, qExtFeePreview: qExtFeePreview,
    qExtMine: qExtMine, qExtFlows: qExtFlows, qExtBills: qExtBills, qExtBill: qExtBill, qExtPlans: qExtPlans, planGate: planGate };
  // 关着时：页面接口回 nope；planGate 按它的返回形状给 { res }，免得审批照走
  Object.keys(api).forEach(function (k) {
    if (['roster', 'forget', 'extGranted', 'infoByName', 'consignOwner'].indexOf(k) >= 0) return;
    const fn = api[k];
    api[k] = k === 'planGate'
      ? async function () { return extOpen() ? fn.apply(null, arguments) : { res: nope() }; }
      : async function () { return extOpen() ? fn.apply(null, arguments) : nope(); };
  });
  return api;
}

module.exports = { create: create, extOpen: extOpen, COL: COL, BILL: BILL, calcMonth: calcMonth, yuanToFen: yuanToFen, nameMsg: nameMsg, monthOk: monthOk, billId: billId, fenText: fenText, rateAt: rateAt, nextMonthFirst: nextMonthFirst };
