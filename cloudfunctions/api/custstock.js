'use strict';
const { isCoil } = require('./speckey.js');   // 2026-10-25 问139：盘螺不设件数

function cleanRows(input) {
  const by = {};
  (Array.isArray(input) ? input : []).forEach(function (row) {
    const spec = String((row && row.spec) || '').trim();
    const weight = Number(row && row.weight);
    const pieces = isCoil(spec) ? 0 : Math.max(0, Math.round(Number(row && row.pieces) || 0));
    if (!spec || !(weight > 0)) return;
    if (!by[spec]) by[spec] = { spec: spec, pieces: 0, weight: 0 };
    by[spec].pieces += pieces;
    by[spec].weight = Number((by[spec].weight + weight).toFixed(3));
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}

function initialStatus(direction) {
  if (direction === 'in') return 'pending_approval';
  if (direction === 'out') return 'keeper_export';
  throw new Error('未知存货方向');
}

const FLOW = {
  // 2026-09-26 审核 5bq 56 乙案：多车申请没受理的车 applying——整张受理后转初始态；整张撤回（客户 / 运维 / 同编号重核不过）转取消。
  // applying 不许标异常、导出、普通撤单（撤单走整张撤回）
  'in|applying|accept': 'pending_approval',
  'out|applying|accept': 'keeper_export',
  'in|applying|withdraw': 'canceled',
  'out|applying|withdraw': 'canceled',
  'in|pending_approval|approve': 'keeper_export',
  'in|pending_approval|reject': 'rejected',   // 2026-09-24 E1 6.2：驳回也走状态机（不直接写 status）
  'in|keeper_export|export': 'wenxi_pending',
  'in|wenxi_pending|upload': 'keeper_confirm',
  'in|keeper_confirm|confirm': 'completed',
  'out|keeper_export|export': 'wenxi_pending',
  'out|wenxi_pending|upload': 'keeper_confirm',
  'out|keeper_confirm|confirm': 'completed',
  // 2026-09-24 第 1-2 批 D8 1-1：撤单——还没导出给闻喜库的能撤（待审批、待库管导出）；已导出（wenxi_pending）只能申请取消（F5），这里不放
  'in|pending_approval|cancel': 'canceled',
  'in|keeper_export|cancel': 'canceled',
  'out|keeper_export|cancel': 'canceled',
  // D8 标异常：任一非终态 → exception（原状态由调用方记 prevState；解除走 resolve）
  'in|pending_approval|markException': 'exception',
  'in|keeper_export|markException': 'exception',
  'in|wenxi_pending|markException': 'exception',
  'in|keeper_confirm|markException': 'exception',
  'out|keeper_export|markException': 'exception',
  'out|wenxi_pending|markException': 'exception',
  'out|keeper_confirm|markException': 'exception',
  // 2026-09-24 第 3-4 批 4-1（C8 退回补充）：待库管导出退给客户补资料（走驳回重提）；待库管确认退给闻喜库重拍（回到现场核实）
  'in|keeper_export|returnCustomer': 'rejected',
  'out|keeper_export|returnCustomer': 'rejected',
  'in|keeper_confirm|returnWenxi': 'wenxi_pending',
  'out|keeper_confirm|returnWenxi': 'wenxi_pending',
  // 2026-09-24 第 5 批 F5 / F6：已导出的「申请取消」库管同意、第 1 版通知单现场已停用之后才取消（直接撤 wenxi_pending|cancel 仍不许，D8 定）
  'in|wenxi_pending|cancelAgreed': 'canceled',
  'out|wenxi_pending|cancelAgreed': 'canceled'
};
// D8 解除异常：回到调用方传的 prevState（transition 不自己猜）；prevState 必须是这个方向能标异常的那几个状态
function transition(direction, status, action, prevState) {
  if (action === 'resolve') {
    if (status === 'exception' && FLOW[[direction, prevState, 'markException'].join('|')] === 'exception') return prevState;
    throw new Error('当前状态不能执行该操作');
  }
  const next = FLOW[[direction, status, action].join('|')];
  if (!next) throw new Error('当前状态不能执行该操作');
  return next;
}

function balanceFromLedger(list) {
  const out = {};
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const spec = String((x && x.spec) || '').trim();
    // 2026-09-25 审核 5aq 47c：差异处置「维持 / 补发」记的 diffNote 行不动账，跳过（同 batchBalance）——老批次差异的 spec 是「规格 + 批次」，不跳会在客户余额里多出一个带批次号的键（D7：客户不见批次）
    if (!spec || x.direction === 'diffNote') return;
    if (!out[spec]) out[spec] = { weight: 0, pieces: 0 };
    const sign = x.direction === 'out' ? -1 : 1;
    out[spec].weight = Number((out[spec].weight + sign * Number(x.weight || 0)).toFixed(3));
    out[spec].pieces += isCoil(spec) ? 0 : sign * Math.max(0, Math.round(Number(x.pieces) || 0));   // 问139：盘螺不设件数
  });
  return out;
}

// 2026-09-24 同步线 S5 1-1（规格-S5S7 §八）：可用 = 账面 − 待执行占用 − 已导出在途 − 冻结差异，三个桶互斥——
// 出库 keeper_export 算占用；wenxi_pending / keeper_confirm 算在途；异常按标之前那一步（prevState）归桶；作废 / 取消 / 驳回 / 已完成不算；入库在办不进可用。
// 差异冻结（open 的 frozen；2026-10-04 C21 删复核，旧 review 按已结案）如果落在一张还在占用 / 在途的出库单上，从那张单的桶里挪进冻结（不两边都扣）。
// 回按规格 { book, reserved, inTransit, frozen, avail（吨）, weight / pieces = 可用（老前端、hasEnough 读这两个） }。页面、提交校验、每日导出同一个函数。
// 2026-09-27 第 57b 条（规格-57b §2）：第 4 个参数 hold = holdOf 的结果；未核清的规格（hold.all 时每格）带 held: true，可用那几项按 0
function availOf(ledgerRows, jobs, diffCases, hold) {
  const r3 = function (x) { return Number(Number(x || 0).toFixed(3)); };
  const pc = function (x) { return Math.max(0, Math.round(Number(x) || 0)); };
  const book = balanceFromLedger(ledgerRows);
  const out = {};
  const cell = function (spec) {
    if (!out[spec]) out[spec] = { book: 0, bookPieces: 0, reserved: 0, reservedPieces: 0, inTransit: 0, inTransitPieces: 0, frozen: 0, frozenPieces: 0 };
    return out[spec];
  };
  Object.keys(book).forEach(function (spec) { const c = cell(spec); c.book = r3(book[spec].weight); c.bookPieces = book[spec].pieces; });
  const BUCKET = { keeper_export: 'reserved', wenxi_pending: 'inTransit', keeper_confirm: 'inTransit' };
  const held = {};   // jobId|spec → { bucket, weight, pieces }（冻结挪桶用）
  (Array.isArray(jobs) ? jobs : []).forEach(function (j) {
    if (!j || j.direction !== 'out') return;
    const bucket = BUCKET[j.status === 'exception' ? String(j.prevState || '') : String(j.status || '')];
    if (!bucket) return;
    cleanRows(j.actualRows && j.actualRows.length ? j.actualRows : j.rows).forEach(function (x) {
      const c = cell(x.spec);
      c[bucket] = r3(c[bucket] + x.weight); c[bucket + 'Pieces'] += x.pieces;
      const k = String(j._id || '') + '|' + x.spec;
      if (!held[k]) held[k] = { bucket: bucket, weight: 0, pieces: 0 };
      held[k].weight = r3(held[k].weight + x.weight); held[k].pieces += x.pieces;
    });
  });
  (Array.isArray(diffCases) ? diffCases : []).forEach(function (d) {
    const f = d && d.frozen;
    if (!f || !f.spec || ['open'].indexOf(String(d.status || '')) < 0) return;
    const c = cell(String(f.spec));
    const w = r3(f.weight), n = pc(f.pieces);
    const h = held[String(d.bizId || '') + '|' + String(f.spec)];
    if (h) {   // 挪桶：从那张单的桶里拿出（最多拿它算进去的那么多）
      const mw = Math.min(w, h.weight), mn = Math.min(n, h.pieces);
      c[h.bucket] = r3(c[h.bucket] - mw); c[h.bucket + 'Pieces'] -= mn;
      h.weight = r3(h.weight - mw); h.pieces -= mn;
    }
    c.frozen = r3(c.frozen + w); c.frozenPieces += n;
  });
  Object.keys(out).forEach(function (spec) {
    const c = out[spec];
    c.avail = r3(c.book - c.reserved - c.inTransit - c.frozen);
    c.availPieces = c.bookPieces - c.reservedPieces - c.inTransitPieces - c.frozenPieces;
    c.weight = c.avail; c.pieces = c.availPieces;
    if (hold && (hold.all || (hold.specs && hold.specs[spec]))) { c.held = true; c.avail = 0; c.availPieces = 0; c.weight = 0; c.pieces = 0; }
    if (isCoil(spec)) { c.bookPieces = null; c.reservedPieces = null; c.inTransitPieces = null; c.frozenPieces = null; c.availPieces = null; c.pieces = null; }   // 2026-10-25 问139：盘螺没有件数这一格
  });
  return out;
}

// 2026-09-24 第 6 批 D1（规格-客户存货 §一，审核 #249）：按「规格 × 批次 × 货位」算余额，批次按入库先后排。
// 批次 = 入库那一车的按车单号（确认入库时写进台账）；D1 上线前的老台账没有批次，一律归「期初」（排最前，不拿老出库倒推实物批次）；
// 「批次不明」出库单独一格（不冲任何批次，等补认）。回 { spec: [{ batch, slot, weight, pieces, first }] }，只列余额 > 0 的
const OPENING = '期初', UNKNOWN_BATCH = '批次不明';
function batchBalance(list) {
  const by = {};
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const spec = String((x && x.spec) || '').trim();
    if (!spec || x.direction === 'diffNote') return;
    const batch = String(x.batch || '') || OPENING;
    if (batch === UNKNOWN_BATCH) return;
    const slot = String(x.slot || x.zone || '');
    const k = spec + '|' + batch + '|' + slot;
    if (!by[k]) by[k] = { spec: spec, batch: batch, slot: slot, weight: 0, pieces: 0, first: batch === OPENING ? '' : '9999' };
    const sign = x.direction === 'out' ? -1 : 1;
    by[k].weight = Number((by[k].weight + sign * Number(x.weight || 0)).toFixed(3));
    by[k].pieces += isCoil(spec) ? 0 : sign * Math.max(0, Math.round(Number(x.pieces) || 0));   // 问139：盘螺不设件数
    if (sign > 0 && batch !== OPENING) { const at = String(x.date || (x.confirmTime && new Date(x.confirmTime).toISOString && new Date(x.confirmTime).toISOString()) || ''); if (at && at < by[k].first) by[k].first = at; }
  });
  const out = {};
  Object.keys(by).forEach(function (k) {
    const b = by[k];
    if (b.weight <= 0.0005) return;
    (out[b.spec] = out[b.spec] || []).push(b);
  });
  Object.keys(out).forEach(function (sp) { out[sp].sort(function (a, b) { return a.first < b.first ? -1 : (a.first > b.first ? 1 : (a.batch < b.batch ? -1 : 1)); }); });
  return out;
}
// 先进先出：只在传进来的这份台账（本货主）里分；按吨分，件数按该批次件重折算；分不完的记在最后一个批次上（超账面照实记，另开差异）
function fifoAlloc(list, spec, weight, pieces) {
  const bs = (batchBalance(list)[String(spec || '')] || []);
  let rw = Number(Number(weight || 0).toFixed(3)), rp = Math.max(0, Math.round(Number(pieces) || 0));
  const out = [];
  for (const b of bs) {
    if (rw <= 0.0005) break;
    const w = Number(Math.min(rw, b.weight).toFixed(3));
    const p = b === bs[bs.length - 1] || w >= rw - 0.0005 ? rp : Math.min(rp, b.pieces > 0 ? Math.round(w * b.pieces / b.weight) : 0);
    out.push({ spec: String(spec), batch: b.batch, slot: b.slot, weight: w, pieces: p });
    rw = Number((rw - w).toFixed(3)); rp -= p;
  }
  if (rw > 0.0005) {
    if (out.length) { const l = out[out.length - 1]; l.weight = Number((l.weight + rw).toFixed(3)); l.pieces += rp; }
    else out.push({ spec: String(spec), batch: bs.length ? bs[0].batch : OPENING, slot: bs.length ? bs[0].slot : '', weight: rw, pieces: rp });
  }
  return out;
}

function hasEnough(balance, rows) {
  return cleanRows(rows).every(function (r) {
    const b = balance[r.spec] || { weight: 0, pieces: 0 };
    return Number(b.weight || 0) + 0.0004 >= r.weight && (!r.pieces || isCoil(r.spec) || Number(b.pieces || 0) >= r.pieces);
  });
}

// 2026-09-26 审核 5y / 5bt / 5cb 第 57 条（规格-57-补账逐行核齐 §1、§2）：补账的稳定业务键和逐行核齐。补账、冲回、详情页逐行表、只读核对脚本共用这一份。
// 原始行 = 确认入账时本该写进台账的那几行：入库按 actualRows（行身份 = 规格）；出库按 batchAlloc（规格 + 批次 + 货位），没有 batchAlloc 的老单按 actualRows（批次空）。
// 业务键 repairKey = 'repair_' + 原单 _id + '_' + lineKey；lineKey = 'L' + sha1(方向|规格|批次|货位) 前 16 位（入库批次、货位写空串——库区能事后改，不进键）。
// 键里不许有第几次、请求编号、差异号、补账人、时间、数组下标
function lineKeyOf(dir, spec, batch, slot) {
  return 'L' + require('crypto').createHash('sha1').update([dir, spec, batch, slot].join('|')).digest('hex').slice(0, 16);
}
function repairLines(j) {
  if (!j) return [];
  const dir = j.direction === 'out' ? 'out' : 'in';
  const alloc = dir === 'out' && Array.isArray(j.batchAlloc) && j.batchAlloc.length > 0;
  const src = alloc
    ? j.batchAlloc.map(function (x) { x = x || {}; return { spec: String(x.spec || ''), batch: String(x.batch || ''), slot: String(x.slot || ''), pieces: Math.max(0, Math.round(Number(x.pieces) || 0)), weight: Number(Number(x.weight || 0).toFixed(3)) }; })
    : cleanRows(j.actualRows).map(function (x) { return { spec: x.spec, batch: '', slot: '', pieces: x.pieces, weight: x.weight }; });
  const by = {}, out = [];
  src.forEach(function (x) {
    if (!x.spec) return;
    const b = alloc ? x.batch : '', s = alloc ? x.slot : '';
    const k = lineKeyOf(dir, x.spec, b, s);
    if (!by[k]) { by[k] = { spec: x.spec, batch: b, slot: s, pieces: 0, weight: 0, lineKey: k, repairKey: 'repair_' + j._id + '_' + k }; out.push(by[k]); }
    by[k].pieces += x.pieces; by[k].weight = Number((by[k].weight + x.weight).toFixed(3));
  });
  return out;
}
// 逐行核齐（规格 §2）：每个原始行的台账净额（按原单方向记正）= 原确认流水 + 补账 − 冲回；事后调整流水不计。
// 状态字只四个：齐 / 少 / 多 / 冲销不配对（冲回找不到它冲的那条补账、或同一条补账被冲两次以上）。台账有、原单没有的行单列一行，标「多」（extra）
const LEDGER_ADJ = ['zoneFix', 'diffCase', 'diffCaseRev', 'batchFix', 'diffNote'];
function lineCheck(j, ledgerRows) {
  const dir = j && j.direction === 'out' ? 'out' : 'in';
  const alloc = dir === 'out' && Array.isArray(j.batchAlloc) && j.batchAlloc.length > 0;
  const rows = (Array.isArray(ledgerRows) ? ledgerRows : []).filter(function (x) { return x && String(x.jobId || '') === String(j._id) && LEDGER_ADJ.indexOf(x.kind) < 0 && (x.direction === 'in' || x.direction === 'out'); });
  const list = repairLines(j).map(function (l) { return Object.assign({}, l, { want: { pieces: l.pieces, weight: l.weight }, have: { pieces: 0, weight: 0 }, orig: 0, reps: 0, paired: 0, unpaired: false, extra: false }); });
  const byKey = {}; list.forEach(function (l) { byKey[l.repairKey] = l; });
  const reps = {}, revN = {};
  rows.forEach(function (x) { if (x.kind === 'repair') reps[String(x._id)] = x; if (x.kind === 'repairRev') { const b = String(x._id).replace(/_rev$/, ''); revN[b] = (revN[b] || 0) + 1; } });
  const extra = {};
  rows.forEach(function (x) {
    const base = x.kind === 'repairRev' ? String(x._id).replace(/_rev$/, '') : '';
    const unp = x.kind === 'repairRev' && (!reps[base] || revN[base] > 1);
    let l = null;
    if (x.kind === 'repair' || x.kind === 'repairRev') l = byKey[String(x.repairKey || '')] || null;
    else if (!x.kind) l = list.filter(function (y) { return y.spec === String(x.spec || '') && (!alloc || (y.batch === String(x.batch || '') && y.slot === String(x.zone || x.slot || ''))); })[0] || null;
    if (!l && unp) l = list.filter(function (y) { return y.spec === String(x.spec || ''); })[0] || null;   // 冲销不配对的按规格归到那一行
    if (!l) {
      const ek = String(x.spec || '') + '|' + String(x.batch || '') + '|' + String(x.zone || x.slot || '');
      l = extra[ek] = extra[ek] || { spec: String(x.spec || ''), batch: String(x.batch || ''), slot: String(x.zone || x.slot || ''), want: { pieces: 0, weight: 0 }, have: { pieces: 0, weight: 0 }, orig: 0, reps: 0, paired: 0, unpaired: false, extra: true };
    }
    const sg = x.direction === dir ? 1 : -1;
    l.have.pieces += sg * Math.max(0, Math.round(Number(x.pieces) || 0));
    l.have.weight = Number((l.have.weight + sg * Number(x.weight || 0)).toFixed(3));
    if (!x.kind) l.orig++;
    if (x.kind === 'repair') { l.reps++; if (revN[String(x._id)]) l.paired++; }
    if (unp) l.unpaired = true;
  });
  const all = list.concat(Object.keys(extra).map(function (k) { return extra[k]; }));
  all.forEach(function (l) {
    const dp = l.have.pieces - l.want.pieces, dw = Number((l.have.weight - l.want.weight).toFixed(3));
    l.state = l.unpaired ? '冲销不配对' : l.extra ? '多' : (dp === 0 && Math.abs(dw) <= 0.0005) ? '齐' : (dp > 0 || dw > 0.0005) ? '多' : '少';
  });
  return all;
}
// 补账前分三种（规格 §3 第 4 步）：done 全部齐｜repair 可补（每行要么齐且只由补账构成、要么净 0 且没有原确认流水）｜dirty 其余（含出库批次不明 / 已补认）
function repairPlan(j, list) {
  if (list.every(function (l) { return l.state === '齐'; })) return 'done';
  if (j && j.direction === 'out' && (j.batchUnknown === true || !!j.batchFixed)) return 'dirty';
  const ok = list.every(function (l) { return !l.extra && !l.unpaired && l.orig === 0 && (l.state === '齐' || (l.have.pieces === 0 && Math.abs(l.have.weight) <= 0.0005)); });
  return ok ? 'repair' : 'dirty';
}
// 给人看的那份（差异上存的、下发的）：只规格、批次、货位、原单、台账、状态字
function lineCheckView(list) {
  return (list || []).map(function (l) { return { spec: l.spec, batch: l.batch, slot: l.slot, want: { pieces: l.want.pieces, weight: l.want.weight }, have: { pieces: l.have.pieces, weight: l.have.weight }, state: l.state }; });
}

// 2026-09-27 第 57b 条（规格-57b-上线前隔离 §1，审核 5ew / 5gb）：未核清判定——闸口、定时扫、只读脚本共用这一份；lineCheck 不动（5dj）。
// 要判的单 = 已完成的单 + 未关「状态与台账不一致」差异指着的单。每张单：旧键补账（repairKey 不是 repair_<单 _id>_L<16 位十六进制>）按键算净额，
// 净额 0 的算「旧键已配对」，这些行不进 lineCheck；逐行 少 / 多 / 冲销不配对 → 该规格；旧键净额不为 0 → 该规格；
// 旧批次差异流水（diffCase 的 spec 带 KH-RK- / KH-CK- 批次号）没冲回 → 真实规格 × 拆出的批次。
// 批次：入库 = 那张单单号，出库 = 行上批次，空 = 整个规格。粒度客户 × 规格（传进来的就是一家的）。回 { specs: { 规格: [{ batch, why }] }, all: false }；读失败由调用方置 all
const BATCH_IN_SPEC = /\s(KH-(RK|CK)-\d{8}-\d{3})\s*$/;
function splitSpec(spec) { const s = String(spec || ''), m = BATCH_IN_SPEC.exec(s); return m ? { real: s.slice(0, m.index).trim(), batch: m[1] } : { real: s.trim(), batch: '' }; }
function isNewRepairKey(j, k) { return new RegExp('^repair_' + String(j._id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '_L[0-9a-f]{16}$').test(String(k || '')); }
// 旧键分组：{ groups: { 键: { rows, p, w, paired } }, pairedIds: { 行 _id: 1 } }，净额按原单方向记正
function oldKeyGroups(j, rows) {
  const dir = j && j.direction === 'out' ? 'out' : 'in';
  const groups = {}, pairedIds = {};
  (Array.isArray(rows) ? rows : []).filter(function (x) { return x && (x.kind === 'repair' || x.kind === 'repairRev') && !isNewRepairKey(j, x.repairKey); }).forEach(function (x) {
    const k = String(x.repairKey || '（空键）'), g = groups[k] = groups[k] || { rows: [], p: 0, w: 0, paired: false };
    const sg = x.direction === dir ? 1 : -1;
    g.rows.push(x); g.p += sg * Math.max(0, Math.round(Number(x.pieces) || 0)); g.w = Number((g.w + sg * Number(x.weight || 0)).toFixed(3));
  });
  Object.keys(groups).forEach(function (k) {
    const g = groups[k];
    g.paired = g.p === 0 && Math.abs(g.w) <= 0.0005;
    if (g.paired) g.rows.forEach(function (x) { pairedIds[String(x._id)] = 1; });
  });
  return { groups: groups, pairedIds: pairedIds };
}
function holdOf(jobs, ledgerRows, diffs) {
  const specs = {}, held = {};
  const add = function (spec, batch, why, jid) {
    const sp = splitSpec(spec).real;
    if (!sp) return;
    if (jid !== undefined && jid !== null && jid !== '') held[String(jid)] = 1;   // 定时扫按单开差异用
    const a = specs[sp] = specs[sp] || [];
    const b = String(batch || '');
    if (!a.some(function (h) { return h.batch === b && h.why === why; })) a.push({ batch: b, why: why });
  };
  const byId = {}, want = {};
  (Array.isArray(jobs) ? jobs : []).forEach(function (j) { if (j && j._id !== undefined) { byId[String(j._id)] = j; if (j.status === 'completed') want[String(j._id)] = j; } });
  let all = false;
  const gapJobs = {};
  (Array.isArray(diffs) ? diffs : []).forEach(function (d) {
    if (!(d && d.kind === '状态与台账不一致' && ['open'].indexOf(String(d.status || '')) >= 0)) return;
    const bid = String(d.bizId || '');
    if (byId[bid]) { want[bid] = byId[bid]; gapJobs[bid] = 1; } else all = true;   // 2026-09-27 T1：差异指着的单找不到（缺失 / 不是这家的）——整家按未核清
  });
  const rows = (Array.isArray(ledgerRows) ? ledgerRows : []).filter(Boolean);
  const byJob = {}, ids = {};
  rows.forEach(function (x) { ids[String(x._id)] = 1; if (x.jobId !== undefined && x.jobId !== null) (byJob[String(x.jobId)] = byJob[String(x.jobId)] || []).push(x); });
  // 2026-09-27 T1（Codex 第十轮 §二.2）：差异没关——这张单涉及的规格都按未核清，行齐了也不放，结案才放（C21 删复核，旧 review 按已结案）；一单多件差异要全关
  Object.keys(gapJobs).forEach(function (id) {
    const j = byId[id], sp = cleanRows([].concat(j.actualRows && j.actualRows.length ? j.actualRows : [], j.rows || [])).map(function (x) { return x.spec; })
      .concat((byJob[id] || []).map(function (x) { return x.spec; })).filter(function (x) { return !!splitSpec(x).real; });
    if (!sp.length) all = true;
    sp.forEach(function (x) { add(x, '', '差异未关', id); });
  });
  // 2026-09-27 T1：台账行指着的单不在（查不到 / 键对不上别家的 / 没完成）且净额不为 0——这个规格按未核清；净额不为 0 的行规格空 = 归属不明，整家按未核清
  const orphan = {};
  rows.forEach(function (x) {
    if (x.jobId === undefined || x.jobId === null || x.jobId === '' || want[String(x.jobId)]) return;   // 单在但没完成（台账动了、单没到完成）同样按不明
    const k = splitSpec(x.spec).real, sg = x.direction === 'out' ? -1 : (x.direction === 'diffNote' ? 0 : 1);   // 同 balanceFromLedger 的记号
    const o = orphan[k] = orphan[k] || { w: 0 };
    o.w += sg * Number(x.weight || 0);
  });
  Object.keys(orphan).forEach(function (k) { if (Math.abs(orphan[k].w) > 0.0005) { if (k) add(k, '', '单据缺失'); else all = true; } });
  Object.keys(want).forEach(function (id) {
    const j = want[id], rs = byJob[id] || [], out = j.direction === 'out';
    const og = oldKeyGroups(j, rs);
    Object.keys(og.groups).forEach(function (k) { const g = og.groups[k]; if (!g.paired) g.rows.forEach(function (x) { add(x.spec, out ? x.batch : j.code, '旧键净额不为 0', id); }); });
    lineCheck(j, rs.filter(function (x) { return !og.pairedIds[String(x._id)]; })).forEach(function (l) { if (l.state !== '齐') add(l.spec, out ? l.batch : j.code, l.state, id); });
  });
  rows.forEach(function (x) {
    if (x.kind !== 'diffCase' || !BATCH_IN_SPEC.test(String(x.spec || '')) || ids[String(x._id) + '_rev']) return;
    const sp = splitSpec(x.spec);
    add(sp.real, sp.batch, '旧批次差异没冲回', x.jobId);
  });
  return { specs: specs, all: all, jobIds: Object.keys(held) };
}
// 2026-09-27 T1 返修 ③（审核 5gf）：公司键、openid 都空的「状态与台账不一致」差异（归属不明）——每家都按它涉及的规格未核清；
// 规格从差异自己带的、它指着的单（jobs 里按 _id 找）取；都取不到 → 每家整家未核清
function orphanDiffHold(hold, diffs, jobs) {
  const h = hold || { specs: {}, all: false, jobIds: [] };
  h.specs = h.specs || {};
  const byId = {};
  (Array.isArray(jobs) ? jobs : []).forEach(function (j) { if (j && j._id !== undefined) byId[String(j._id)] = j; });
  (Array.isArray(diffs) ? diffs : []).forEach(function (d) {
    if (!(d && d.kind === '状态与台账不一致' && ['open'].indexOf(String(d.status || '')) >= 0)) return;
    if (String(d.companyKey || '') || String(d.customerOpenid || '')) return;
    const j = byId[String(d.bizId || '')];
    const sp = [d.realSpec, d.spec].concat(j ? cleanRows([].concat(j.actualRows || [], j.rows || [])).map(function (x) { return x.spec; }) : [])
      .map(function (x) { return splitSpec(x || '').real; }).filter(Boolean);
    if (!sp.length) { h.all = true; return; }
    sp.forEach(function (x) { const a = h.specs[x] = h.specs[x] || []; if (!a.some(function (y) { return y.why === '差异归属不明'; })) a.push({ batch: '', why: '差异归属不明' }); });
  });
  return h;
}

// 2026-09-27 第 84 条（规格-84 §5）：从 api/index.js 挪来的三个纯函数——多车逐车完整性、通知单版本表、当前版；云函数和 tools/halfdone_check.js 共用
// 逐车完整性（规格-56 §1.2）：库里这辆车和主记录对得上才算
// csCarDiff 回对不上的那几项（空数组＝对得上），扫描脚本列「哪一项」用；csCarOk 就是它为空
function csCarDiff(m, c, j, rid) {
  if (!j) return ['查不到车'];
  const bad = [];
  if (String(j._id) !== String(c.jobId)) bad.push('jobId');
  if (j.applyId !== m._id) bad.push('applyId');
  if (j.applyCode !== m.applyCode) bad.push('applyCode');
  if (j.code !== m.applyCode + '-' + c.seq) bad.push('code');
  if (Number(j.carSeq) !== Number(c.seq)) bad.push('carSeq');
  if (Number(j.carTotal) !== Number(m.carTotal)) bad.push('carTotal');
  if (j.vehicleId !== c.vehicleId) bad.push('vehicleId');
  if (j.truck !== c.truck) bad.push('truck');
  if (!(Array.isArray(j.rows) && j.rows.length > 0 && j.rows.every(function (x) { return x && x.lineId; }))) bad.push('rows[].lineId');
  if (j.reqId !== rid) bad.push('reqId');
  return bad;
}
function csCarOk(m, c, j, rid) { return csCarDiff(m, c, j, rid).length === 0; }
function csNoticesOf(j) {
  if (Array.isArray(j.notices) && j.notices.length) return j.notices.map(function (n) { return Object.assign({}, n); });
  return j.exported === true || j.noticeGenerated === true ? [{ ver: 1, status: 'active', fileID: String(j.noticeFileID || ''), at: j.exportTime || j.noticeGeneratedAt || null }] : [];
}
function csCurNotice(ns) { const a = ns.filter(function (n) { return n && n.status !== 'draft'; }); return a.length ? a[a.length - 1] : null; }

module.exports = { csCarOk: csCarOk, csCarDiff: csCarDiff, csNoticesOf: csNoticesOf, csCurNotice: csCurNotice, cleanRows: cleanRows, initialStatus: initialStatus, transition: transition,
  balanceFromLedger: balanceFromLedger, availOf: availOf, hasEnough: hasEnough,
  batchBalance: batchBalance, fifoAlloc: fifoAlloc, OPENING: OPENING, UNKNOWN_BATCH: UNKNOWN_BATCH,
  repairLines: repairLines, lineCheck: lineCheck, repairPlan: repairPlan, lineCheckView: lineCheckView, lineKeyOf: lineKeyOf,
  holdOf: holdOf, orphanDiffHold: orphanDiffHold, oldKeyGroups: oldKeyGroups, splitSpec: splitSpec, isNewRepairKey: isNewRepairKey, BATCH_IN_SPEC: BATCH_IN_SPEC };   // 2026-09-26 57；78 确认入账台账行固定 _id 用 lineKeyOf
