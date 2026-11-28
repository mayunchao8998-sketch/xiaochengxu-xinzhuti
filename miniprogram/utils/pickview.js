// 2026-11-08 问774b（问769＋774＋775 前端）：服务端 qPlanPick／qPlanDoc.pick 的批次数据 → 页面用的行与数格。
// 只排版、不算数：金额取服务端整数分（Fen）、吨取毫吨（Milli），本文件只做千分位与取小数位；
// 不出任何均价（只有逐批采购价、逐批保本线）。字段名照 docs/设计/问774-接口约定-20261108.md。
// 吨 3 位、元 2 位千分位；负数用「−」。
const MINUS = '−';

function isNum(v) { return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)); }
function comma(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// 分 → 元 2 位千分位；算不出回 ''
function m2(fen) {
  if (!isNum(fen)) return '';
  const n = Math.round(Number(fen)), a = Math.abs(n);
  const s = Math.floor(a / 100) + '.' + ('0' + (a % 100)).slice(-2);
  return (n < 0 ? MINUS : '') + comma(s.split('.')[0]) + '.' + s.split('.')[1];
}
// 毫吨 → 吨 3 位
function t3(milli) {
  if (!isNum(milli)) return '';
  const n = Math.round(Number(milli)), a = Math.abs(n);
  return (n < 0 ? MINUS : '') + Math.floor(a / 1000) + '.' + ('00' + (a % 1000)).slice(-3);
}
// 'YYYY-MM-DD' → 'MM-DD'
function md(d) { const m = /^\d{4}-(\d{2}-\d{2})/.exec(String(d || '')); return m ? m[1] : String(d || ''); }
// 分/吨/天 → 元/吨/天 2 位（45 → 0.45）
function rate2(fen) { return isNum(fen) ? (Number(fen) / 100).toFixed(2) : ''; }
// 净盈亏分 → 档：盈利／保本（整数分恰为 0）／亏损
function toneOf(net) { const n = Number(net); return n > 0 ? 'profit' : (n < 0 ? 'loss' : 'even'); }
const TONE_TEXT = { profit: '盈利', even: '保本', loss: '亏损' };

function allocsOf(plan) { return plan && Array.isArray(plan.allocs) ? plan.allocs : []; }
function hasPlan(plan) { return !!plan && allocsOf(plan).length > 0 && isNum(plan.netFen); }

// 规格显示名：names 是 { 行规格: 全名 }；服务端 spec 可能是简写（Φ18），按前缀补
function specName(spec, names) {
  const k = String(spec || '');
  if (names && names[k]) return names[k];
  const hit = names ? Object.keys(names).filter(function (x) { return x.indexOf(k) === 0; })[0] : '';
  return hit ? names[hit] : k;
}

function rowOf(a) {
  const tone = toneOf(a.netFen);
  return { code: String(a.code || ''), date: md(a.inDate), price: m2(a.unitFen), qty: t3(a.milli), net: m2(a.netFen), tone: tone, toneText: TONE_TEXT[tone], neg: tone === 'loss' };
}
function sumOf(specs, key, field) {
  let s = 0, any = false;
  specs.forEach(function (x) { const p = x[key]; if (p && isNum(p[field])) { s += Number(p[field]); any = true; } });
  return any ? s : null;
}
function tri(p) {
  return [
    { l: '本单毛利（元）', v: m2(p.grossFen), neg: Number(p.grossFen) < 0 },
    { l: '压库利息（元）', v: m2(p.interestFen), neg: false },
    { l: '净盈亏（元）', v: m2(p.netFen), neg: Number(p.netFen) < 0, tone: toneOf(p.netFen) }
  ];
}
const PLAN_NAME = { profit: '盈利方案', breakeven: '保本方案', fifo: '先进先出' };

// 审批页「盈亏对照」块（先进先出逐批）＋两个半屏的逐批算式 ＋「出库批次方案」块
//   pick：服务端 { specs, totals, rateFen, … }；decision：{ chosen }；names：规格全名表
function buildBoard(pick, decision, names) {
  const specs = pick && Array.isArray(pick.specs) ? pick.specs.filter(function (x) { return x && hasPlan(x.fifo); }) : [];
  const out = { ok: false, cells: [], specs: [], sheets: {}, plans: [], chosen: '' };
  const chosen = decision && PLAN_NAME[decision.chosen] ? decision.chosen : '';
  out.chosen = chosen;
  const rate = isNum(pick && pick.rateFen) ? Number(pick.rateFen) : 45;
  // 1 盈亏对照
  if (specs.length) {
    const g = sumOf(specs, 'fifo', 'grossFen'), it = sumOf(specs, 'fifo', 'interestFen'), net = sumOf(specs, 'fifo', 'netFen');
    out.ok = true;
    out.cells = [
      { k: 'gross', l: '本单毛利', u: '（元）', v: m2(g), neg: g < 0, tap: true },
      { k: 'fund', l: '压库利息', u: '（元）', v: m2(it), neg: false, tap: true },
      { k: 'after', l: '扣运费利息后', u: '（元）', v: m2(net), neg: net < 0, tap: false }
    ];
    const gRows = [], fRows = [];
    specs.forEach(function (x, i) {
      const rows = allocsOf(x.fifo).map(rowOf);
      out.specs.push({ i: i, spec: x.spec, name: specName(x.spec, names), qty: t3(x.qtyMilli), open: true, rows: rows });
      allocsOf(x.fifo).forEach(function (a) {
        const gf = a.grossFormula || {}, itf = a.interestFormula || {};
        gRows.push({ code: String(a.code || ''), v: m2(a.grossFen), neg: Number(a.grossFen) < 0,
          f: t3(gf.milli !== undefined ? gf.milli : a.milli) + ' 吨 × （' + m2(gf.priceFen !== undefined ? gf.priceFen : x.priceFen) + ' ' + MINUS + ' ' + m2(gf.unitFen !== undefined ? gf.unitFen : a.unitFen) + '）' });
        fRows.push({ code: String(a.code || ''), v: m2(a.interestFen), neg: false,
          f: t3(itf.milli !== undefined ? itf.milli : a.milli) + ' 吨 × ' + (itf.days !== undefined ? itf.days : a.days) + ' 天 × ' + rate2(itf.rateFen !== undefined ? itf.rateFen : rate) + ' 元/吨/天' });
      });
    });
    out.sheets.gross = { title: '本单毛利　逐批', total: m2(g), neg: g < 0, rows: gRows };
    out.sheets.fund = { title: '压库利息　逐批', total: m2(it), neg: false, rows: fRows };
  }
  // 2 出库批次方案（每个规格一块）
  (pick && Array.isArray(pick.specs) ? pick.specs : []).forEach(function (x, i) {
    if (!x) return;
    const p = x.profit, b = x.breakeven;
    const blk = { i: i, spec: x.spec, name: specName(x.spec, names), qty: t3(x.qtyMilli), mode: 'wait', cards: [], rows: [], banner: null, kou: [] };
    if (x.verdict === 'bothLoss' && hasPlan(p)) {
      blk.mode = 'loss';
      blk.banner = { pn: m2(p.netFen), bn: hasPlan(b) ? m2(b.netFen) : m2(p.netFen) };
      blk.rows = allocsOf(p).map(rowOf);
    } else if (x.verdict === 'ok' && (hasPlan(p) || hasPlan(b))) {
      blk.mode = 'cards';
      const mk = function (key, pl, label) {
        const tone = toneOf(pl.netFen);
        return { k: key, t: label, net: m2(pl.netFen), tone: tone, rows: allocsOf(pl).map(function (a) { return { code: String(a.code || ''), qty: t3(a.milli) }; }), on: false };
      };
      if (x.same || !hasPlan(b)) { const c = mk('profit', hasPlan(p) ? p : b, '盈利方案'); c.same = true; blk.cards = [c]; }
      else if (!hasPlan(p)) blk.cards = [mk('breakeven', b, '保本方案')];
      else blk.cards = [mk('profit', p, '盈利方案'), mk('breakeven', b, '保本方案')];
      blk.cards.forEach(function (c) { c.on = (chosen || 'profit') === c.k || (c.same && !chosen); c.same = !!c.same; });
    }
    // 两个口径：决策方案 ＋ 先进先出（财务账）
    const dk = chosen === 'breakeven' ? 'breakeven' : (chosen === 'fifo' ? 'fifo' : 'profit');
    const dp = dk === 'breakeven' ? b : (dk === 'fifo' ? x.fifo : p);
    if (hasPlan(dp)) blk.kou.push({ t: '决策方案（' + PLAN_NAME[dk] + '）', cells: tri(dp) });
    if (dk !== 'fifo' && hasPlan(x.fifo)) blk.kou.push({ t: '先进先出（财务账）', cells: tri(x.fifo) });
    if (blk.mode !== 'wait' || blk.kou.length) out.plans.push(blk);
  });
  return out;
}

// 问775 提计划页：每个规格带出该先出的那批。pick 是 draft 取回的 { specs, rateFen }；view：{ 规格: 'profit'|'breakeven' } 用户换的方案
function buildDraftCards(pick, view, names) {
  const rate = isNum(pick && pick.rateFen) ? Number(pick.rateFen) : 45;
  const out = [];
  (pick && Array.isArray(pick.specs) ? pick.specs : []).forEach(function (x) {
    if (!x || (x.verdict !== 'ok' && x.verdict !== 'bothLoss')) return;
    const p = x.profit, b = x.breakeven;
    if (!hasPlan(p) && !hasPlan(b)) return;
    const both = x.verdict === 'bothLoss';
    const canSwap = !both && !x.same && hasPlan(p) && hasPlan(b);
    let k = view && view[x.spec] ? view[x.spec] : 'breakeven';   // 定稿预览：默认带保本方案，可换盈利方案
    if (k === 'breakeven' && !hasPlan(b)) k = 'profit';
    if (k === 'profit' && !hasPlan(p)) k = 'breakeven';
    if (!canSwap && hasPlan(b) && !both) k = x.same ? 'breakeven' : k;
    const pl = k === 'profit' ? p : b;
    const fb = x.firstBatch && x.firstBatch.code ? x.firstBatch.code : '';
    const lead = allocsOf(pl).filter(function (a) { return a.code === fb; })[0] || allocsOf(pl)[0];
    let hint = '';
    if (lead && !both) {
      const mg = Number(lead.marginFen);
      const nd = isNum(pick && pick.nearDays) ? Number(pick.nearDays) : 7;   // 约定 §5：g30_nearDays 默认 7，「该出了」只在距保本≤7 天时出
      const raw = mg > 0 && rate > 0 ? mg / rate : null, dd = raw === null ? null : Math.round(raw * 10) / 10;
      if (lead.tier === 'near' && raw !== null && raw <= nd) hint = lead.code + ' 距保本 ' + dd.toFixed(1) + ' 天，该出了';
      else if (lead.tier === 'at') hint = lead.code + ' 已到保本线，该出了';
      else if (lead.tier === 'below') hint = lead.code + ' 已低于保本线，该出了';
    }
    out.push({ key: x.spec, name: specName(x.spec, names), qty: t3(x.qtyMilli), plan: k, planText: both ? '两案都亏损' : PLAN_NAME[k], both: both, canSwap: canSwap,
      swapText: k === 'breakeven' ? '换盈利方案' : '换保本方案', hint: hint,
      rows: allocsOf(pl).map(function (a) { return { code: String(a.code || ''), date: md(a.inDate), qty: t3(a.milli) }; }) });
  });
  return out;
}

module.exports = { m2: m2, t3: t3, md: md, rate2: rate2, toneOf: toneOf, buildBoard: buildBoard, buildDraftCards: buildDraftCards, PLAN_NAME: PLAN_NAME, MINUS: MINUS };
