'use strict';
// 2026-10-19 问088 L406 盯审批／L423 缺货信号：站内主动提醒的纯规则（不读库、不外推，外发通知不开）。
// 每人每天主动提醒最多 3 条（L406、L423 共数）、北京时间 22 点到次日 7 点不出，与 G10～G14「今天先办」同一口径。
// 只提醒、不拦任何动作（事后只能记）。
const CAP = 3, H = 3600e3;
function bjHour(now) { return new Date(Number(now) + 8 * H).getUTCHours(); }
function bjDay(now) { return new Date(Number(now) + 8 * H).toISOString().slice(0, 10); }
function dayStartMs(now) { return Date.parse(bjDay(now) + 'T00:00:00+08:00'); }
function quiet(hour) { return hour >= 22 || hour < 7; }
// 今天还能发几条：已发 sent 条（站内主动提醒行）
function room(sent) { const n = CAP - (Number(sent) || 0); return n > 0 ? n : 0; }

// ── L406 盯审批：计划停在「待审批」超过 N 小时（自然小时）就提醒审批人，每满 N 小时再提醒一轮，直到批准（离开待审批）为止 ──
const APW_HOURS = 24;
function apwHours(v) { return Number.isInteger(v) && v >= 1 && v <= 168 ? v : APW_HOURS; }
// p：计划；enteredMs：进入待审批的时刻（毫秒）。返回 null 或 { waitH, round }
function apwDue(p, enteredMs, now, hours) {
  if (!p || p.voided === true || p.status !== 'pending') return null;
  const t = Number(enteredMs);
  if (!(t > 0) || !(now > t)) return null;
  const N = apwHours(hours), waitH = Math.floor((now - t) / H);
  if (waitH < N) return null;
  return { waitH: waitH, round: Math.floor(waitH / N) };
}
function apwTitle(code) { return ('计划 ' + String(code || '') + ' 审批超时').slice(0, 40); }
function apwSub(waitH) { return '已等待 ' + waitH + ' 小时　待你审批'; }

// ── L423 缺货信号：同规格、同一北京日、两家及以上客户的询价（待审批的客户计划／业务计划，口径同 G20 的 inquiry）聚合成一条 ──
const OOS_MIN = 2;
const OOS_STATUS = { customer_submitted: 1, pending: 1 };
function msOf(v) { if (v instanceof Date) return v.getTime(); if (typeof v === 'number') return v; const t = Date.parse(String(v || '')); return isFinite(t) ? t : 0; }
function custOf(p) { return String(p.customerName || p.company || p.party || '').trim(); }
// plans：计划；day：北京日；keyOf：规格键函数（stockagg.key）。返回 [{ key, spec, milli, custs:[{ name, milli, at, sales, code }] }]，按规格键排序
function oosGroups(plans, day, keyOf) {
  const g = {};
  for (const p of plans || []) {
    if (!p || p.voided === true || p.stockOwner || p.mode === 'direct' || !OOS_STATUS[p.status]) continue;
    const at = msOf(p.createTime || p.createdAt);
    if (!at || bjDay(at) !== day) continue;
    const name = custOf(p); if (!name) continue;
    for (const r of Array.isArray(p.rows) ? p.rows : []) {
      const m = Math.round(Number(r && r.weight) * 1000);
      if (!(m > 0)) continue;
      const k = keyOf(r.spec), x = g[k] || (g[k] = { key: k, spec: String(r.spec || ''), milli: 0, by: {} });
      const c = x.by[name] || (x.by[name] = { name: name, milli: 0, at: at, sales: '', code: '', pid: '', parts: {} });
      c.milli += m; x.milli += m;
      if (at <= c.at) { c.at = at; c.code = String(p.schemeCode || ''); c.pid = String(p._id || ''); }
      if (p.salesOpenid && !c.sales) c.sales = String(p.salesOpenid);
      // 2026-10-28 隔离审查：按归属拆开（parts[业务经理 openid]），业务经理视图只认本人名下那部分的吨数和计划号；领导视图仍用上面的合计
      const o = String(p.salesOpenid || '');
      if (o) {
        const q = c.parts[o] || (c.parts[o] = { milli: 0, at: at, code: '', pid: '' });
        q.milli += m;
        if (at <= q.at) { q.at = at; q.code = String(p.schemeCode || ''); q.pid = String(p._id || ''); }
      }
    }
  }
  return Object.keys(g).sort().map(k => {
    const x = g[k], custs = Object.keys(x.by).map(n => x.by[n]).sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : 1));
    return { key: k, spec: x.spec, milli: x.milli, custs: custs };
  }).filter(x => x.custs.length >= OOS_MIN);
}
// 本人名下的那部分：ids 是 ownsSales 认的全部 openid（本人、oldOpenid、retiredOpenids；index.js ownSalesIds），也接受单个字符串。返回 { milli, at, code, pid } 或 null
function minePart(c, ids) {
  const list = (Array.isArray(ids) ? ids : [ids]).map(x => String(x || '')).filter(Boolean);
  let r = null;
  list.forEach(id => { const q = c.parts && c.parts[id]; if (!q) return; if (!r) r = { milli: 0, at: q.at, code: q.code, pid: q.pid }; r.milli += q.milli; if (q.at < r.at) { r.at = q.at; r.code = q.code; r.pid = q.pid; } });
  return r;
}
// 半屏：物采、公司领导、运维看全部客户；业务经理只看自己名下的客户。availMilli 由调用方按实时结存−占用算好
function oosView(grp, role, openid, availMilli) {
  if (!grp) return null;
  const mine = role === 'sales';
  // 业务经理：每个客户只取本人名下的吨数、时间、计划号（别的业务经理同客户的部分不进来）
  const rows = mine ? grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean) : grp.custs.slice();
  if (!rows.length) return null;
  const milli = rows.reduce((a, c) => a + c.milli, 0);
  const t3 = m => (m / 1000).toFixed(3), hm = ms => new Date(ms + 8 * H).toISOString().slice(11, 16);
  return { spec: grp.spec, nLabel: mine ? '我的客户（家）' : '询价客户（家）', n: rows.length, tons: t3(milli),
    avail: availMilli === null || availMilli === undefined ? '' : t3(Math.max(0, availMilli)),
    rows: rows.map(c => ({ name: c.name, tons: t3(c.milli), at: hm(c.at), code: c.code })) };
}
function oosTitle(spec) { return ('缺货信号：' + String(spec || '')).slice(0, 40); }
const OOS_SUB = '同日多家客户询价';
function oosRef(day, key) { return String(day) + '|' + String(key); }

// ── 2026-10-25 问088补 L402 缺货解除提醒：此前发过「缺货信号」且当时确有缺口，现在在库可用（结存−占用）够到这批询价合计，就给提过询价的业务经理写一条站内提醒 ──
// 每个信号每人至多一条（通知键含事件名＋北京日）；只给业务经理自己名下的客户，不给物采、领导；仅站内
function offTitle(spec) { return (String(spec || '') + ' 已到货').slice(0, 40); }
const OFF_SUB = '询价过的客户可以回复了';
function offDue(grp, availMilli) { return !!grp && Number.isFinite(availMilli) && availMilli >= grp.milli; }
function offCells(arriveMilli, availMilli, n) {
  const t3 = m => (Math.max(0, Number(m)) / 1000).toFixed(3);
  return [{ k: '到货（吨）', v: t3(arriveMilli) }, { k: '在库可用（吨）', v: t3(availMilli) }, { k: '询价客户（家）', v: String(n) }];
}
// 半屏：只给本人名下客户；到货吨取发提醒那一刻存下的，在库可用现算
function offView(grp, openid, availMilli, arriveMilli) {
  if (!grp) return null;
  const rows = grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean);
  if (!rows.length) return null;
  const t3 = m => (Math.max(0, Number(m)) / 1000).toFixed(3);
  return { spec: grp.spec, arrive: t3(arriveMilli), avail: availMilli === null || availMilli === undefined ? '' : t3(availMilli), n: rows.length,
    rows: rows.map(c => ({ name: c.name, tons: t3(c.milli), pid: c.pid, code: c.code })) };
}

// ── J05 压库超过天数：每个规格在库最老一批的库龄（今天北京日序 − 该批入库日序）超过 60 天才推；严格大于，60 天整不推 ──
// 层取自看板同一套先进先出（PRICE.stockLayers 的 specs[k].layers：只含剩余 > 0 的层、未来单不进池、出库按领导审批后建单才扣）。
// 层上没有入库日（dayNo 不是有限数）的不算库龄，不凭空补日期。
const AGED_DAYS = 60;
function agedSpecs(pool, todayNo, names) {
  const out = [], sp = (pool && pool.specs) || {};
  Object.keys(sp).forEach(function (k) {
    let old = null;
    ((sp[k] && sp[k].layers) || []).forEach(function (L) {
      const n = Number(L && L.dayNo);
      if (!L || !(Number(L.leftMilli) > 0) || !isFinite(n) || L.date === '' || L.date == null) return;
      if (old === null || n < old) old = n;
    });
    if (old === null) return;
    const days = Number(todayNo) - old;
    if (days > AGED_DAYS) {
      // 问108-28：整规格剩余层的 FIFO 货值（只算有价层，分）与资金成本（0.45 元/吨/天 × 各层库龄 × 层剩余吨，分）；有价层都没有则 fen 为 null
      let fen = null, cost = 0;
      ((sp[k] && sp[k].layers) || []).forEach(function (L) {
        const n = Number(L && L.dayNo);
        if (!L || !(Number(L.leftMilli) > 0) || !isFinite(n)) return;
        if (L.leftFen !== null && L.leftFen !== undefined && Number.isSafeInteger(L.leftFen)) fen = (fen || 0) + L.leftFen;
        cost += Number(L.leftMilli) * Math.max(0, Number(todayNo) - n) * 45;
      });
      out.push({ key: k, spec: (names && names[k]) || k, days: days, fen: fen, costFen: Math.round(cost / 1000) });
    }
  });
  return out.sort(function (a, b) { return b.days - a.days || (a.key < b.key ? -1 : 1); });
}
function agedTitle(spec) { return ('压库：' + String(spec || '')).slice(0, 40); }
function agedSub(days) { return '最老一批在库 ' + days + ' 天'; }
// 问108-28：数格（标签在上、数字在下）；万元 3 位、元 2 位加千分位。金额只给公司领导与运维（调用方按收件岗位决定 money）
function yuan2(fen) { const n = Math.round(Number(fen)), a = Math.abs(n), s = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, ','); return (n < 0 ? '-' : '') + s + '.' + String(a % 100).padStart(2, '0'); }
function wan3(fen) { return (Number(fen) / 1e6).toFixed(3); }
function agedCells(g, money) {
  if (!money || !g) return [];
  const c = [];
  if (g.fen !== null && g.fen !== undefined) c.push({ k: '在库货值（万元）', v: wan3(g.fen) });
  if (Number.isFinite(g.costFen)) c.push({ k: '资金成本（元）', v: yuan2(g.costFen) });
  return c;
}
// 缺货信号：缺口＝询价合计吨 − 可售吨（>0 才有）；金额＝缺口吨 × 最近一次售价（元/吨），没有售价就只给吨
function oosCells(gapMilli, price) {
  if (!(gapMilli > 0)) return [];
  const c = [{ k: '缺口（吨）', v: (gapMilli / 1000).toFixed(3) }];
  if (price > 0) c.push({ k: '缺口金额（万元）', v: (gapMilli * price * 100 / 1000 / 1e6).toFixed(3) });
  return c;
}
// 去看库存：与问 AI「查库存」快捷钮同一页（pages/inventory/index），带 hl=规格（该页已有的高亮参数，页面本身不动）
function agedPage(spec) { return 'pages/inventory/index?hl=' + encodeURIComponent(String(spec || '')); }
function agedRef(key) { return 'aged|' + AGED_DAYS + '|' + String(key); }   // 规格＋档（60 天），配合 round＝北京日，同规格同档每天至多一条

module.exports = { CAP, APW_HOURS, OOS_MIN, AGED_DAYS, bjHour, bjDay, dayStartMs, quiet, room, apwHours, apwDue, apwTitle, apwSub, oosGroups, minePart, oosView, oosTitle, OOS_SUB, oosRef, agedSpecs, agedTitle, agedSub, agedRef, agedPage, agedCells, oosCells, offTitle, OFF_SUB, offDue, offCells, offView, yuan2, wan3 };
