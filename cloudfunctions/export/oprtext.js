// 生成文件，禁止手改：正本 shared/oprtext.js，由 tools/gen_shared.py 生成。正本 sha256 0bfd83ed57d4989898dfab44d29c8b7211633cd33f56fc61e7b234e7fb17285d
// -*- coding: utf-8 -*-
// 2026-10-31 问205-03～10：运营报告文字三段（总体情况、存在的问题、下步工作安排）的事实、程序句、提示词、核对。
//   数字一律是 {{slot:k}} 占位，由本文件按事实填；模型只许改写措辞，不许碰数字。核不过就整段回落程序句。
//   单位领导版、模型不可用时也走程序句，aiUsed=false。纯函数，不读库、不调模型。
//   正本在 shared/，ai 与 export 各发一份副本（tools/gen_shared.py），不手改副本。
'use strict';
const TEMPLATE_VERSION = 'v1';
const LIM = { overall: 120, problem: 40, step: 40, maxProblems: 5 };
const wan = fen => fen / 1000000;   // 分 → 万元
const t3 = milli => (Math.abs(milli) / 1000).toFixed(3);
const w3 = fen => (Math.abs(fen) / 1000000).toFixed(3);
// 问894续H1：带符号版（U+2212，与 fmt.money 一致）；t3/w3/y2 仍取绝对值，调用处自己补符号的（增减幅、亏损额）继续用它们
const s3 = milli => (milli < 0 ? '\u2212' : '') + t3(milli);
const sw3 = fen => (fen < 0 ? '\u2212' : '') + w3(fen);
const sy2 = fen => (fen < 0 ? '\u2212' : '') + y2(fen);
const sg = (f, v) => (v < 0 ? '-' : '') + f(v);   // 带符号：f 本身取绝对值，符号这里补回
const y2 = fen => { const a = Math.abs(fen), y = Math.floor(a / 100), c = String(a % 100).padStart(2, '0'); return String(y).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + c; };

// 事实：doc 为周报快照（含 summary、comparison、inventory、lossOrders），ext 为 reportExt 输出；取不到的项为 null
function facts(doc, ext) {
  if (!doc || !doc.ready || !doc.summary) return null;
  const cur = doc.summary, prev = doc.comparison || null, inv = doc.inventory || {};
  if (!Number.isSafeInteger(cur.grossFen) || !Number.isSafeInteger(cur.saleFen) || !Number.isSafeInteger(cur.quantityMilli)) return null;
  const slots = {
    qty: sg(t3, cur.quantityMilli), sale: sg(w3, cur.saleFen), gross: sg(w3, cur.grossFen),   // 问894-7：负数（负毛利、负运费冲回）保留负号，不取绝对值丢掉
    rate: cur.saleFen > 0 ? (cur.grossFen / cur.saleFen * 100).toFixed(2) : '0.00'
  };
  let dir = null;
  if (prev && Number.isSafeInteger(prev.grossFen)) {
    const d = (doc.comparisonCurrent || cur).grossFen - prev.grossFen;   // 问841②：止日是今天时，比较的本期只含过完的整天
    dir = d < 0 ? '减少' : d > 0 ? '增加' : '持平';   // 问894续L11：增减为 0 写「持平」，不写「增加0.000万元」
    if (d !== 0) slots.diff = w3(d);
  }
  const cand = [];
  const add = (id, t, s, extra) => cand.push(Object.assign({ id, t, step: s }, extra || {}));
  if (dir === '减少') add('gross', '毛利较比较期减少{{slot:diff}}万元。', '复盘价差与成本，按指导价重新测算报价。');
  const lossN = doc.lossOrders ? Number(doc.lossOrders.count) || 0 : 0;
  if (lossN > 0) {
    slots.lossN = String(lossN);
    const lf = doc.lossOrders.totalFen !== undefined ? Number(doc.lossOrders.totalFen) : (doc.lossOrders.lossFen !== undefined ? Number(doc.lossOrders.lossFen) : null);
    if (Number.isSafeInteger(lf)) slots.lossFen = y2(lf);
    add('loss', Number.isSafeInteger(lf) ? '逐单核算有{{slot:lossN}}单亏损，合计亏损{{slot:lossFen}}元。' : '逐单核算有{{slot:lossN}}单亏损。', '对亏损单逐单复盘，核对规格、客户与让价幅度。');
  }
  if (Number.isSafeInteger(inv.aged30Milli) && inv.aged30Milli > 0) { slots.aged = t3(inv.aged30Milli); add('aged', '库龄超过30天的在库货{{slot:aged}}吨。', '库龄长的规格优先安排出库。'); }
  const old = ext && ext.stock && ext.stock.age ? ext.stock.age.filter(a => a.status === 'slow') : [];
  if (old.length) { slots.slowN = String(old.length); add('slow', '有{{slot:slowN}}个规格库龄超过60天，需加快消化。', '超龄规格纳入每周盯库清单，必要时让价出库。'); }
  if (cur.pendingMilli > 0) { slots.pend = t3(cur.pendingMilli); add('pend', '有{{slot:pend}}吨缺进价或售价，未计入毛利。', '逐单补齐进价或售价，补齐后计入。'); }
  if (Number.isFinite(inv.fundOccupancyPct) && inv.fundOccupancyPct >= 80) { slots.fundPct = inv.fundOccupancyPct.toFixed(1); add('fund', '资金占用率已达{{slot:fundPct}}%。', '控制采购节奏，优先回笼货款。'); }
  if (ext && ext.stock && ext.stock.tieBad) { slots.tieDiff = t3(ext.stock.tieDiffMilli); add('tie', '收发存与期末库存相差{{slot:tieDiff}}吨。', '逐规格核对出入库单据与盘点。'); }
  if (ext && ext.inbound && ext.inbound.unpriced > 0) { slots.unpriced = String(ext.inbound.unpriced); add('unpriced', '有{{slot:unpriced}}车入库未取到采购价。', '补录当日指导价后重新核算。'); }
  const overall = '本期销量{{slot:qty}}吨，销售额{{slot:sale}}万元，毛利{{slot:gross}}万元，毛利率{{slot:rate}}%' + (dir === '持平' ? '，毛利较比较期持平。' : dir ? '，毛利较比较期' + dir + '{{slot:diff}}万元。' : '。');
  return { ok: true, slots, dir, overall, cands: cand.slice(0, LIM.maxProblems), sourceHash: doc.sourceHash || '' };
}
const PH = /\{\{slot:([a-zA-Z0-9]+)\}\}/g;
const phOf = s => { const r = []; String(s).replace(PH, (m, k) => { r.push(k); return m; }); return r; };
const fill = (t, slots) => String(t).replace(PH, (m, k) => (slots[k] === undefined ? m : slots[k]));
// 程序句：全文按事实填好
function program(f) {
  const o = { overall: f.overall, problems: [], steps: [] };
  f.cands.forEach(c => { o.problems.push({ id: c.id, t: c.t }); o.steps.push({ id: c.id, t: c.step }); });
  if (!o.problems.length) { o.problems.push({ id: 'none', t: '本期未见需要单列的问题。' }); o.steps.push({ id: 'none', t: '继续按每日对账和先款后货执行。' }); }
  return o;
}
function filled(p, f) { return { overall: fill(p.overall, f.slots), problems: p.problems.map(x => fill(x.t, f.slots)), steps: p.steps.map(x => fill(x.t, f.slots)) }; }
// 单段核对：占位集合与程序句相同且各出现一次；占位以外不许有阿拉伯数字；方向词与程序一致；填后长度不超
function checkOne(text, tmplText, f, lim) {
  const t = String(text || '').trim();
  if (!t) return false;
  const want = phOf(tmplText).sort().join(','), got = phOf(t).sort().join(',');
  if (want !== got) return false;
  if (/\d/.test(t.replace(PH, ''))) return false;
  if (f.dir && /较比较期/.test(tmplText)) { const opp = f.dir === '增加' ? '减少' : f.dir === '减少' ? '增加' : '增加|减少'; if (f.dir === '持平' ? /增加|减少/.test(t) : false) return false; if (t.indexOf(f.dir) < 0 || t.indexOf(opp) >= 0) return false; }
  return fill(t, f.slots).length <= lim && !/\{\{/.test(fill(t, f.slots));
}
// 核模型返回 → 每段独立：通过用模型句（仍带占位），不过用程序句。返回 { overall, problems, steps, ok:{overall,problems,steps} }
function merge(raw, f) {
  const p = program(f), out = { overall: p.overall, problems: p.problems, steps: p.steps, ok: { overall: false, problems: false, steps: false } };
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.overall === 'string' && checkOne(raw.overall, p.overall, f, LIM.overall)) { out.overall = raw.overall.trim(); out.ok.overall = true; }
  const byId = {}; f.cands.forEach(c => { byId[c.id] = c; });
  const rp = Array.isArray(raw.problems) ? raw.problems : null, rs = Array.isArray(raw.steps) ? raw.steps : null;
  if (rp && rp.length && rp.length <= LIM.maxProblems && f.cands.length) {
    const ids = rp.map(x => x && x.id), uniq = new Set(ids).size === ids.length;
    if (uniq && rp.every(x => x && byId[x.id] && typeof x.text === 'string' && checkOne(x.text, byId[x.id].t, f, LIM.problem))) {
      out.problems = rp.map(x => ({ id: x.id, t: x.text.trim() })); out.ok.problems = true;
      const sm = {}; (rs || []).forEach(x => { if (x && typeof x.text === 'string') sm[x.id] = x.text; });
      const stepsOk = rs && rs.length === rp.length && ids.every(id => sm[id] !== undefined && checkOne(sm[id], byId[id].step, f, LIM.step));
      out.steps = stepsOk ? ids.map(id => ({ id, t: sm[id].trim() })) : ids.map(id => ({ id, t: byId[id].step }));
      out.ok.steps = !!stepsOk;
    }
  }
  return out;
}
function prompt(f) {
  const p = program(f);
  return '把下面运营报告的三段程序句改写得更通顺。只改措辞，数字位置的 {{slot:xxx}} 占位必须原样保留、每个只出现一次，不得写任何阿拉伯数字，不得新增原因、客户、事实，不要免责话。\n' +
    '总体情况（不超过' + LIM.overall + '字）：' + p.overall + '\n' +
    '存在的问题（每条不超过' + LIM.problem + '字，可删减，至多' + LIM.maxProblems + '条，id 取自给出的）：\n' + p.problems.map(x => x.id + '｜' + x.t).join('\n') + '\n' +
    '下步工作（与问题一一对应，每条不超过' + LIM.step + '字）：\n' + p.steps.map(x => x.id + '｜' + x.t).join('\n') + '\n' +
    '只返回 JSON：{"overall":"…","problems":[{"id":"…","text":"…"}],"steps":[{"id":"…","text":"…"}]}';
}
function parse(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}
const cacheKey = (scopeKey, period, sourceHash, ver) => 'oprai_' + require('crypto').createHash('sha1').update([scopeKey, JSON.stringify(period), sourceHash, ver || TEMPLATE_VERSION].join('|')).digest('hex');
module.exports = { TEMPLATE_VERSION, LIM, facts, program, filled, fill, phOf, checkOne, merge, prompt, parse, cacheKey, t3, w3, y2, s3, sw3, sy2 };
