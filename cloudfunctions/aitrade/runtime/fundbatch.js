// 生成文件，禁止手改：正本 miniprogram/utils/fundbatch.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 328a95f3508a2c6e7d508c793b34f8e6a3b558ba90bf1cfa61b55f6f358cdd8a
// 预付额度按批次冲抵（马超 2026-09-13）：
//   「第一批额度 100 万，还剩 3 万，第二批 50 万，还剩多少」「都要在看板显示」
//   「只在领导和库管、物采、运维可以看见」
//
// 规矩：
//   · 每批打款一条（日期由领导/运维自己填），按打款先后排队；
//   · 从建龙提的货（入库 + 直发）按单据日期先后，依次冲抵：先把第一批扣光，不够的部分接着扣第二批
//     （马超 09-13：「第一批就剩 3 万，第二批进的货 3 万不够」→ 同一车拆着扣）；
//   · 一批被扣光那天＝这批的「用完日」，周转天数 = 用完日 − 打款日；
//   · 全部批次扣光还不够 = 超额，单独给一个数，页面红字提示。
// 已用金额口径走 price.js 的 lineCost（跟看板、库存、经营报告同一份），这里只管怎么分摊。
const { lineCost, r2 } = require('./price.js');

const n2 = r2;   // 2026-09-24 定价技术修正（Y03）：金额舍入用正本 r2

// 两个日期差几天（按北京口径的日历天，不看时分秒）
function daysBetween(a, b) {
  if (!a || !b) return 0;
  const t1 = Date.parse(String(a).slice(0, 10) + 'T00:00:00+08:00');
  const t2 = Date.parse(String(b).slice(0, 10) + 'T00:00:00+08:00');
  if (!t1 || !t2) return 0;
  return Math.round((t2 - t1) / 86400000);
}

// orders：全部单据（函数内部只取未作废的入库/直发）；prices：指导价表
// batches：[{ id, date, amount, note, byName }]，date 为打款日
// 2026-10-04 R6 F1/F2（审核按缺陷修）：看板（stock/index.js 冻结，页面一字不动）调的这个函数改成 allocFundEvents 的投影——
//   原来没分类的负数「先从总盘子里扣、不带日期」，总数、剩余和额度页（待核不算）对不上；现在同额度页：
//   待核负数不算进总数、不参与分摊，冲回、退款、重分类按事件记。输出字段照旧（看板只读这些），negative 恒为 0（没有「先扣的冲销」了）。
function allocFundBatches(batches, orders, prices, book) {
  const e = allocFundEvents(batches, orders, prices, book);
  const pos = e.batches.map(function (b) {
    return { id: b.id, date: b.date, amount: b.amount, note: b.note, byName: b.byName,
             used: b.used, remain: b.remain, doneDate: b.doneDate, turnDays: b.turnDays };
  });
  return { batches: pos, negative: 0, total: e.total, used: e.used, remain: e.remain, over: e.over, pct: e.pct };
}

// ===== 2026-10-03 V1-1 A2-3（审核「V1-1剩余」、Codex 任务书 C4/C9）：预付负数按事件记 =====
// 负数不再「先从总盘子里扣、不带日期」，分三类，各带日期、关联、原因：
//   · reverse 录错冲回：of＝原打款批 id，必须有原因；在原批的日子、原批上减（不装成一笔新打款），减到 0 为止，超了进待核
//   · refund  退款：日期＝实际退款日，refNo＝退款凭证，必须有原因；在退款那天按批次队列从还没用的里退（记 refunded，不算「用掉」）
//   · reclass 重分类：同一 pairId 的一负一正，各自 of 指向一笔打款批，净额为 0，把额度从一批挪到另一批
//   · 没分类的老负数、缺字段的：进「待核」——不参与分摊、不推用完日、不丢（pending 里列着，带 why）
// 事件流按北京日：同一天先打款、再重分类、再退款、最后提货；同类再按不可变编号（批次 id、单号、_id）排，输入顺序打乱结果不变。
// 同一天既有退款又有提货、或者同一天提货有正有负，先后会影响分到哪一批——标进 unsureDays（「同日先后不明」）。
// 2026-10-04 R6 F1/F2：看板（stock/index.js，冻结不动）调的 allocFundBatches 改成这里的投影；额度页、qUnitCost fb 直接用这里。
// 额度总数一律走 fundTotal（见下）：云函数 fundSum、AI fundLimitOf、周报 fundLimitFen、allocFundEvents.total 同一个函数。
const FUND_KINDS = { reverse: '更正', refund: '退款', reclass: '调批次' };   // 10-04 用户定方案一：显示叫法更正、退款、调批次
function fs(v) { return String(v === undefined || v === null ? '' : v); }
function cmpKey(a, b) {
  for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; }
  return 0;
}
function fundRow(b) {
  return { id: fs(b.id), date: fs(b.date).slice(0, 10), amount: n2(b.amount), kind: fs(b.kind),
           of: fs(b.of), pairId: fs(b.pairId), reason: fs(b.reason).trim(), refNo: fs(b.refNo).trim(),
           note: b.note || '', byName: b.byName || '' };
}
// 只做分类和静态调整（冲回、重分类改原批额度），不碰提货；服务端记一笔前也用它判新行能不能用
function classifyFund(batches) {
  const rows = (batches || []).map(fundRow).filter(function (r) { return r.date && r.amount; });
  const pending = [], reverses = [], refunds = [], pays = [], groups = {};
  function hold(r, why) { r.why = why; pending.push(r); }
  rows.forEach(function (r) {
    if (r.amount > 0 && (r.kind === '' || r.kind === 'pay')) pays.push(r);
    else if (r.kind === 'reverse') { if (r.amount < 0 && r.of && r.reason) reverses.push(r); else hold(r, '冲回缺原批或原因'); }
    else if (r.kind === 'refund') { if (r.amount < 0 && r.refNo && r.reason) refunds.push(r); else hold(r, '退款缺凭证或原因'); }
    else if (r.kind === 'reclass') { if (r.pairId && r.of && r.reason) (groups[r.pairId] = groups[r.pairId] || []).push(r); else hold(r, '重分类缺配对、原批或原因'); }
    else hold(r, r.amount < 0 ? '冲销未分类' : '类型不明');
  });
  pays.sort(function (x, y) { return cmpKey([x.date, x.id], [y.date, y.id]); });
  const byId = {}, dupId = {};
  pays.forEach(function (p) {
    p.origAmount = p.amount; p.reversed = 0; p.moved = 0;
    if (byId[p.id]) dupId[p.id] = true; else byId[p.id] = p;
  });
  function payOf(id) { return (id && byId[id] && !dupId[id]) ? byId[id] : null; }
  const applied = [];
  reverses.sort(function (x, y) { return cmpKey([x.of, x.id], [y.of, y.id]); }).forEach(function (r) {
    const p = payOf(r.of);
    if (!p) return hold(r, '冲回找不到原批');
    if (n2(p.amount + r.amount) < -0.004) return hold(r, '冲回超过原批');
    p.amount = n2(p.amount + r.amount); p.reversed = n2(p.reversed - r.amount);
    r.at = p.date; applied.push(r);
  });
  Object.keys(groups).sort().forEach(function (k) {
    const g = groups[k].slice().sort(function (x, y) { return cmpKey([fs(x.amount < 0 ? 0 : 1), x.id], [fs(y.amount < 0 ? 0 : 1), y.id]); });
    const neg = g[0], pos = g[1];
    const pn = neg && payOf(neg.of), pp = pos && payOf(pos.of);
    if (g.length !== 2 || !(neg.amount < 0) || !(pos.amount > 0) || Math.round((neg.amount + pos.amount) * 100) !== 0
        || !pn || !pp || pn === pp || n2(pn.amount + neg.amount) < -0.004) {
      g.forEach(function (r) { hold(r, '重分类不成对'); });
      return;
    }
    pn.amount = n2(pn.amount + neg.amount); pn.moved = n2(pn.moved + neg.amount);
    pp.amount = n2(pp.amount + pos.amount); pp.moved = n2(pp.moved + pos.amount);
    neg.at = neg.date; pos.at = pos.date; applied.push(neg, pos);
  });
  refunds.sort(function (x, y) { return cmpKey([x.date, x.id], [y.date, y.id]); });
  pending.sort(function (x, y) { return cmpKey([x.date, x.id], [y.date, y.id]); });
  return { pays: pays, applied: applied, refunds: refunds, pending: pending };
}
// 2026-10-04 R6 F1/F2：额度总数＝打款（冲回、重分类后的各批额度）− 退款；待核（没分类的负数、缺字段的）不算进总数，分类后才算
//   （录入口 FUND_HOLD_MSG 已经挡住新的待核行，这里只管老数据）。四处（看板、云函数 getConfig fundSum、周报 fundLimitFen、额度页）都调它
function fundTotalOf(c) {
  const gross = n2(c.pays.reduce(function (a, p) { return a + p.amount; }, 0));
  const refundAmt = n2(c.refunds.reduce(function (a, r) { return a - r.amount; }, 0));
  return n2(gross - refundAmt);
}
function fundTotal(batches) { return fundTotalOf(classifyFund(batches)); }
// 2026-10-16 额度总数（AI 与智能体共用，原 ai/data.js fundLimitOf 逐字搬来）：cfg＝millstock/CONFIG 文档；读失败标记 fundDown 或字段坏值 → null（不拿期初顶）
function fundLimitOf(cfg) {
  if (cfg && cfg.fundDown) return null;
  cfg = cfg || {};
  // 2026-10-16：同 api fundRecordBad——批次记录有坏行（不是对象、日期不实、金额非数或 0）不静默滤掉后报个偏小的总额，额度当作暂不可用
  if (cfg.fundBatches !== undefined) {
    if (!Array.isArray(cfg.fundBatches)) return null;
    const realYmd = function (v) { const t = String(v || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false; const d = new Date(t + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === t; };
    if (cfg.fundBatches.some(function (x) { return !x || typeof x !== 'object' || !realYmd(x.date) || !Number.isFinite(Number(x.amount)) || Number(x.amount) === 0; })) return null;
    if (classifyFund(cfg.fundBatches.map(function (x) { return { id: x.id, date: String(x.date).slice(0, 10), amount: Number(x.amount), kind: x.kind, of: x.of, pairId: x.pairId, reason: x.reason, refNo: x.refNo }; })).pending.some(function (x) { return x.amount > 0; })) return null;
  }
  const b = Array.isArray(cfg.fundBatches) ? cfg.fundBatches.filter(x => x && x.date && Number(x.amount)) : [];
  if (b.length) return fundTotal(b);   // 2026-10-04 R6 F1/F2：同 getConfig fundSum（待核负数不算）
  // 2026-09-26 审核 5en ⑤ 76e：额度数值的判定三处同一句（api getConfig、ai fundLimitOf、brief）——数字，或能转成有限数的非空字符串；别的当没配
  function fundNum(v) { if (typeof v === 'number') return isFinite(v) ? v : null; if (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v); return null; }
  if (cfg.fundLimit !== undefined && fundNum(cfg.fundLimit) === null) return null;   // 2026-09-27 71（76e 挪入）：字段在却是坏值——额度暂不可用，不走期初
  return fundNum(cfg.fundLimit) !== null ? fundNum(cfg.fundLimit) : 4800000;   // 2026-09-26 审核 5ej ③ 76d：数字（含 0）照实，没这个字段才期初 480 万
}
// 提货事件（入库＋直发，口径同 fundUsed）：同日按单号、_id 排
function fundUses(orders, prices, book) {
  const bk = String(book || '');   // 问1203-01：账本显式（自营＝空；集采、本部＝各自名），不再「货主非空就跳过」
  return (orders || []).filter(function (o) {
    return o && o.voided !== true && String(o.stockOwner || '') === bk && (o.mode === 'in' || o.mode === 'direct');   // 问1203-01：按账取单，同 price.js fundUsed(orders, prices, book)
  }).map(function (o) {
    let amt = 0;
    (o.items || []).forEach(function (it) { amt += Number(lineCost(it, o.date, prices).amount || 0); });
    return { date: fs(o.date).slice(0, 10), amount: n2(amt), code: fs(o.code), oid: fs(o._id),
             mode: o.mode, party: fs(o.party).trim() };
  }).filter(function (x) { return x.amount !== 0; })
    .sort(function (x, y) { return cmpKey([x.date, x.code, x.oid], [y.date, y.code, y.oid]); });
}
function unsureDaysOf(refunds, uses) {
  const ref = {}, pos = {}, neg = {}, out = {};
  refunds.forEach(function (r) { ref[r.date] = true; });
  uses.forEach(function (u) { if (u.amount > 0) pos[u.date] = true; else neg[u.date] = true; });
  uses.forEach(function (u) { if (ref[u.date] || (pos[u.date] && neg[u.date])) out[u.date] = true; });
  return Object.keys(out).sort();
}

function allocFundEvents(batches, orders, prices, book) {
  const c = classifyFund(batches);
  const pos = c.pays;
  pos.forEach(function (b) { b.used = 0; b.refunded = 0; b.remain = 0; b.doneDate = ''; b.turnDays = 0; });
  const uses = fundUses(orders, prices, book);
  const evs = c.refunds.map(function (r) { return { date: r.date, p: 2, k: [r.id, ''], amount: -r.amount, refund: true }; })
    .concat(uses.map(function (u) { return { date: u.date, p: 3, k: [u.code, u.oid], amount: u.amount }; }))
    .sort(function (x, y) { return cmpKey([x.date, fs(x.p), x.k[0], x.k[1]], [y.date, fs(y.p), y.k[0], y.k[1]]); });

  let over = 0, refundOver = 0, bi = 0, owed = 0;   // owed：负订正排在原单前、此刻没得退的余额，后到的提货先抵它（问894-20）
  function full(b) { return n2(b.used + b.refunded) >= b.amount - 0.004; }
  function eat(amount, date, field) {
    let left = amount;
    if (field === 'used' && owed > 0.004) { const t = Math.min(owed, left); owed = n2(owed - t); left = n2(left - t); }
    while (left > 0.004) {
      if (bi >= pos.length) { if (field === 'used') over = n2(over + left); else refundOver = n2(refundOver + left); return; }
      const b = pos[bi];
      const room = n2(b.amount - b.used - b.refunded);
      if (room <= 0.004) { if (!b.doneDate && b.amount > 0.004) b.doneDate = date < b.date ? b.date : date; bi++; continue; }
      const take = Math.min(room, left);
      b[field] = n2(b[field] + take);
      left = n2(left - take);
      if (full(b)) { b.doneDate = date < b.date ? b.date : date; bi++; }
    }
  }
  // 负数订正单：先冲掉超额，再从最近在扣的那批往前退回已占用的（同 allocFundBatches 的 spit，只退 used，不退 refunded）
  function spit(amount) {
    let left = amount;
    if (over > 0.004) { const t = Math.min(over, left); over = n2(over - t); left = n2(left - t); }
    let k = Math.min(bi, pos.length - 1);
    while (left > 0.004 && k >= 0) {
      const b = pos[k];
      const t = Math.min(b.used, left);
      b.used = n2(b.used - t); left = n2(left - t);
      if (!full(b)) { b.doneDate = ''; if (k < bi) bi = k; }
      if (left > 0.004) k--;
    }
    if (left > 0.004) owed = n2(owed + left);
  }
  evs.forEach(function (e) {
    if (e.refund) eat(e.amount, e.date, 'refunded');
    else if (e.amount > 0) eat(e.amount, e.date, 'used');
    else spit(-e.amount);
  });

  const out = pos.map(function (b) {
    const remain = n2(b.amount - b.used - b.refunded);
    const done = b.amount > 0.004 && remain <= 0.004;
    return { id: b.id, date: b.date, amount: b.amount, origAmount: b.origAmount, reversed: b.reversed, moved: b.moved,
             note: b.note, byName: b.byName, used: b.used, refunded: b.refunded,
             remain: remain > 0.004 ? remain : 0,
             doneDate: done ? b.doneDate : '', turnDays: done && b.doneDate ? daysBetween(b.date, b.doneDate) : 0 };
  });
  const refundAmt = n2(c.refunds.reduce(function (a, r) { return a - r.amount; }, 0));
  const total = fundTotalOf(c);   // 2026-10-04 R6 F1/F2：同 fundTotal
  const used = n2(out.reduce(function (a, b) { return a + b.used; }, 0));
  const remain = n2(out.reduce(function (a, b) { return a + b.remain; }, 0));
  const res = {
    batches: out, total: total, used: used, remain: remain, over: n2(over),
    refunded: n2(refundAmt - refundOver), refundOver: n2(refundOver),
    pending: c.pending.map(function (r) { return { id: r.id, date: r.date, amount: r.amount, kind: r.kind, why: r.why }; }),
    pendingAmt: n2(c.pending.reduce(function (a, r) { return a + r.amount; }, 0)),
    unsureDays: unsureDaysOf(c.refunds, uses),
    pct: total > 0 ? Math.round((used / total) * 1000) / 10 : 0
  };
  if (owed > 0.004) res.owed = n2(owed);   // 问894-20：只有真有没退完的余额才多这一格，其余输出一字不变
  return res;
}

// 预付额度流水账本（马超 2026-09-16：「额度使用记录、增加记录都弄明白，几月几号增加了多少、
// 原来的余额多少、那批钱用了多少」）。每条带**发生前余额 → 发生后余额**。
// 2026-10-03 A2-3：改按事件记——打款「预付打款」、冲回「录错冲回」（记在原批那天、紧跟原批）、退款「退款」（退款当天）、
// 重分类两条「重分类」（一减一加，净 0）、提货「入库提货/直发提货/提货订正」；没分类的负数「冲销待核」照列，不进余额（前后余额相同）。
// 同一天：打款与冲回 → 重分类 → 退款 → 提货 → 待核；同类按批次 id / 单号 / _id 排，输入顺序不影响。
// type 只用 add / offset / use 三种（页面图标），kind 另标事件类别。
function fundLedger(batches, orders, prices, book) {
  const c = classifyFund(batches);
  const events = [];
  c.pays.forEach(function (p) {
    events.push({ date: p.date, type: 'add', kind: 'pay', amount: p.origAmount, label: '预付打款',
                  note: p.note, byName: p.byName, sk: [p.date, '0', p.id, '0', ''] });
  });
  c.applied.forEach(function (r) {
    if (r.kind === 'reverse') {
      events.push({ date: r.at, type: 'offset', kind: 'reverse', amount: r.amount, label: FUND_KINDS.reverse,
                    note: r.reason, byName: r.byName, of: r.of, refNo: r.refNo, sk: [r.at, '0', r.of, '1', r.id] });
    } else {
      events.push({ date: r.date, type: r.amount > 0 ? 'add' : 'offset', kind: 'reclass', amount: r.amount, label: FUND_KINDS.reclass,
                    note: r.reason, byName: r.byName, of: r.of, pairId: r.pairId, sk: [r.date, '1', r.pairId, r.amount < 0 ? '0' : '1', r.id] });
    }
  });
  c.refunds.forEach(function (r) {
    events.push({ date: r.date, type: 'offset', kind: 'refund', amount: r.amount, label: FUND_KINDS.refund,
                  note: r.reason, byName: r.byName, refNo: r.refNo, sk: [r.date, '2', r.id, '', ''] });   // 2026-10-04 A27 续（21 号规格 §2）：流水带凭证、批次、配对，额度页画胶囊和连线
  });
  fundUses(orders, prices, book).forEach(function (u) {
    events.push({ date: u.date, type: 'use', kind: 'use', amount: -u.amount,
                  label: u.amount < 0 ? '提货订正' : (u.mode === 'direct' ? '直发提货' : '入库提货'),
                  note: u.party, code: u.code, sk: [u.date, '3', u.code, u.oid, ''] });
  });
  c.pending.forEach(function (r) {
    events.push({ date: r.date, type: 'offset', kind: 'pending', amount: r.amount, label: '冲销未归类', pending: true,
                  note: r.note, byName: r.byName, why: r.why, sk: [r.date, '4', r.id, '', ''] });
  });
  events.sort(function (x, y) { return cmpKey(x.sk, y.sk); });
  let bal = 0;
  events.forEach(function (e) {
    e.before = n2(bal);
    if (!e.pending) bal = n2(bal + e.amount);
    e.after = bal;
    delete e.sk;
  });
  return { events: events, balance: bal };
}

module.exports = { allocFundBatches: allocFundBatches, allocFundEvents: allocFundEvents, classifyFund: classifyFund, fundTotal: fundTotal, fundLimitOf: fundLimitOf, fundLedger: fundLedger, daysBetween: daysBetween, FUND_KINDS: FUND_KINDS };
