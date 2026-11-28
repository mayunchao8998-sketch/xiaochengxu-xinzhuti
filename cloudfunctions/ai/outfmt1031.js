// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问232-⑨／问234-⑥／问232-⑦：回答出口统一收口（只改下发给前端的那一份，不动工具、不动核数）。
//  ① 占位：回答正文和数格里缺项整项不出，不写「—」「未取到」（照问232-①「不下发占位」）；只有表格单元格缺值统一写「—」。
//  ② 金额格式：元＝2 位小数＋千分位；吨、万元＝3 位小数。正文、数格、表格、半屏（文稿 brief 分节、晨会 morning）一起过。
//  ③ 四处一致：数格、结论（正文第一句）、出处（单号）、行数，同一类回答里对不上就判错——audit() 给问题清单，sweep() 把 verified 置假、撤「已核对」。
const F = require('./fmt239.js');

const MISSING = /^(?:—|-|--|—+|未取到|没取到|暂无|无|N\/A|null|undefined|NaN)?$/;
// 审核裁定-3：「未提及」「暂无数据源」同「—」「未取到」一样是占位，不下发；数格值里带这两个词的整项不出
const PH_WORD = /未提及|暂无数据源/;
const isMissing = v => v === null || v === undefined || MISSING.test(String(v).trim()) || PH_WORD.test(String(v));

// ---------- ② 正文金额 ----------
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function fmtBy(unit, num) {
  const n = Number(String(num).replace(/,/g, ''));
  if (!isFinite(n)) return String(num);
  if (unit === '吨' || unit === '万元') { const q = Math.abs(n).toFixed(3).split('.'); return (n < 0 ? '-' : '') + grp(q[0]) + '.' + q[1]; }   // 落地A二 N3：3 位也加千分位
  const p = Math.abs(n).toFixed(2).split('.');
  return (n < 0 ? '-' : '') + grp(p[0]) + '.' + p[1];
}
const UNIT = '(万元|元\\/吨|吨|元)';
const NUMR = '(\\d[\\d,]*(?:\\.\\d+)?)';
// 区间「3300-3400 元/吨」两端一起格式化；单个数「3320 元」；前面不能贴字母数字、小数点、Φ、×（规格、单号里的数不动）
const RANGE_RE = new RegExp('(?<![\\w.,Φ×])' + NUMR + '(\\s*[-~～至到]\\s*)' + NUMR + '(\\s*)' + UNIT + '(?![\\w])', 'g');
const ONE_RE = new RegExp('(?<![\\w.,Φ×])([-−+]?)' + NUMR + '(\\s*)' + UNIT + '(?![\\u4e00-\\u9fa5]{0,0}[A-Za-z0-9])', 'g');
const un = u => (u === '元/吨' ? '元' : u);
// 问261-7：行情句＝有行情词、没有本公司数写法（x.xxx 吨／万元）；讲的是外部行情，金额写法、售价改回都不动它
const isMarketSent = x => /行情|市场|太原|唐山|期货|铁矿|焦炭|焦煤|废钢|这是我的了解|我的了解/.test(x) && !require('./nocall.js').COMPANY_NUM.test(x);
function moneyText(text) {
  let t = String(text == null ? '' : text);
  if (!t) return t;
  return t.split(/(?<=[。！？\n])/).map(x => (isMarketSent(x) ? x : moneyText1(x))).join('');
}
function moneyText1(text) {
  let t = String(text == null ? '' : text);
  t = t.replace(RANGE_RE, (m, a, mid, b, sp, u) => fmtBy(un(u), a) + mid + fmtBy(un(u), b) + sp + u);
  t = t.replace(ONE_RE, (m, sg, a, sp, u) => {
    const s = sg === '−' ? '-' : (sg === '+' ? '+' : sg);
    const f = fmtBy(un(u), s === '-' ? '-' + a : a);
    return (s === '+' ? '+' : '') + f + sp + u;
  });
  return t;
}
// 断言用：正文里还有没格式化的金额／吨数，返回清单
function auditText(text) {
  const bad = []; const t = String(text || '');
  const chk = (a, u) => { if (fmtBy(un(u), a) !== String(a)) bad.push(a + ' ' + u); };
  t.replace(RANGE_RE, (m, a, mid, b, sp, u) => { chk(a, u); chk(b, u); return m; });
  const t2 = t.replace(RANGE_RE, ' ');
  t2.replace(ONE_RE, (m, sg, a, sp, u) => { const s = sg === '−' ? '-' : sg; if (s !== '+') { if (fmtBy(un(u), s === '-' ? '-' + a : a) !== (s === '-' ? '-' + a : a)) bad.push(sg + a + ' ' + u); } else chk(a, u); return m; });
  return bad;
}

// ---------- ① 正文占位 ----------
// 单个「—」（不是「——」破折号，也不夹在数字之间）＝占位；「未取到」同
const DASH_RE = /(?<![—\d\-])—(?![—\d\-])|未取到|未提及|暂无数据源/;
function dropDash(text) {
  const t = String(text == null ? '' : text);
  if (!DASH_RE.test(t)) return t;
  const sens = t.match(/[^。！？!?\n]+[。！？!?]?|\n/g) || [t];
  const out = [];
  sens.forEach(s => {
    if (!DASH_RE.test(s)) { out.push(s); return; }
    const m = s.match(/^([\s\S]*?)([。！？!?]?)$/), body = m[1], end = m[2];
    const bits = body.split(/([，、；;,])/);
    const keep = [];
    for (let i = 0; i < bits.length; i += 2) {
      if (DASH_RE.test(bits[i])) continue;      // 整个小句不要
      keep.push({ c: bits[i], sep: bits[i + 1] || '' });
    }
    if (!keep.length || !keep.some(k => k.c.trim())) return;   // 整句只剩占位：整句不要
    let r = keep.map((k, i) => k.c + (i < keep.length - 1 ? (k.sep || '，') : '')).join('');
    r = r.replace(/^[，、；;,\s]+/, '').replace(/[，、；;,\s]+$/, '');
    if (r.trim()) out.push(r + end + (s.endsWith('\n') ? '\n' : ''));
  });
  const r = out.join('').replace(/\n{2,}/g, '\n').trim();
  return r || t;   // 一句都不剩时不给空回答（审核裁：此时原样放出，演练单列）
}
function placeholderIn(text) { return DASH_RE.test(String(text || '')); }

// ---------- 数格 ----------
// 标签括号里的单位定类；没括号再按标签字眼
function kindOfLabel(k) {
  const m = String(k || '').match(/[（(]([^（）()]+)[）)]\s*$/);
  if (m) {
    const u = m[1].trim();
    if (u === '万元') return 'wan';
    if (u === '吨') return 'ton';
    if (u === '元' || u === '元/吨') return 'yuan';
    if (/^(车|天|%|单|张|件|次|条|行|批|笔|个|套|趟|人)$/.test(u)) return '';
  }
  return F.kindOf(k);
}
function cellVal(v, kind) {
  const s = String(v == null ? '' : v).trim();
  if (/^-?\d+(?:\.\d+)?$/.test(s.replace(/,/g, ''))) {
    if (kind === 'yuan') return F.yuan(s.replace(/,/g, ''));
    if (kind === 'wan' || kind === 'ton') return F.fix3(s.replace(/,/g, ''));
    return String(v);
  }
  return moneyText(String(v == null ? '' : v));
}
// 数格：缺项整项不出；有值的按标签单位格式化；同标签同值的重复格去重
function cellsFix(cells) {
  if (!Array.isArray(cells)) return cells;
  const seen = new Set(), out = [];
  cells.forEach(c => {
    if (!c) return;
    const kk = c.k !== undefined ? 'k' : (c.label !== undefined ? 'label' : null), vk = kk === 'k' ? 'v' : 'value';
    if (!kk) { out.push(c); return; }
    if (isMissing(c[vk])) return;
    const n = Object.assign({}, c); n[vk] = cellVal(c[vk], kindOfLabel(c[kk]));
    const sig = String(n[kk]) + '\u0001' + String(n[vk]);
    if (seen.has(sig)) return; seen.add(sig);
    out.push(n);
  });
  return out;
}
function auditCells(cells, where) {
  const bad = [];
  (cells || []).forEach((c, i) => {
    if (!c) return;
    const kk = c.k !== undefined ? 'k' : (c.label !== undefined ? 'label' : null); if (!kk) return;
    const vk = kk === 'k' ? 'v' : 'value';
    if (isMissing(c[vk])) { bad.push(where + '#' + i + ' 缺项占位 ' + c[kk]); return; }
    const want = cellVal(c[vk], kindOfLabel(c[kk]));
    if (want !== String(c[vk])) bad.push(where + '#' + i + ' 格式 ' + c[kk] + '=' + c[vk]);
  });
  return bad;
}

// ---------- 表格：缺值统一「—」，金额吨数格式（fmt239）----------
// 审核裁定-1：空串（含全空白）与缺值同等，统一写「—」
const T_MISS = /^(?:|-|--|未取到|没取到|暂无|N\/A|null|undefined|NaN)$/;
function tableFix(rows) {
  if (!Array.isArray(rows)) return 0;
  let n = F.fixTable(rows);
  rows.forEach(r => { if (r && typeof r === 'object') Object.keys(r).forEach(k => {
    const v = r[k];
    if (v === null || v === undefined || (typeof v === 'string' && (T_MISS.test(v.trim()) || PH_WORD.test(v)))) { r[k] = '—'; n++; }
    else if (typeof v === 'number' && !isFinite(v)) { r[k] = '—'; n++; }
  }); });
  return n;
}
function auditTable(rows) {
  const bad = F.audit(rows).map(x => '表格 ' + x);
  (rows || []).forEach((r, i) => { if (r && typeof r === 'object') Object.keys(r).forEach(k => {
    const v = r[k];
    if (v === null || v === undefined || (typeof v === 'string' && (T_MISS.test(v.trim()) || PH_WORD.test(v)))) bad.push('表格 ' + i + ':' + k + ' 缺值未写「—」');
  }); });
  return bad;
}

// ---------- ④ 待核不逐项挂（审核裁定-3，问260 校准）----------
// 核准项正常说，未核准项只在第一句点名一次，「已核对」随之不出；正文小句、数格、表格单元格里逐项挂的「待核」都收走。
// 记账口径里的「待核」（几吨待核、待核入库、成本待核、未计入毛利）是业务名词，不是逐项挂，不动。
const PEND_RE = /待核/;
const PEND_BIZ = /\d[\d,.]*\s*[吨万元项批行张单笔车]\S{0,6}待核|待核\s*\d|待核(?:吨|单|行|批|收入|入库|交易|项|数据)|成本待核|未计入/;
const pendHead = cl => {
  const h = String(cl).replace(/[（(][^）)]*[）)]/g, '').replace(/(?:这一项)?待核[\s\S]*$/, '').replace(/^[\s，、；:：]+|[\s，、；:：]+$/g, '').slice(-12);
  return h && !/^(相关结论|结论|该项|此项)$/.test(h) ? h : '';
};
const labelOf = k => String(k || '').replace(/[（(][^）)]*[）)]\s*$/, '').trim();
function pendText(text, names) {
  const t = String(text == null ? '' : text);
  if (!PEND_RE.test(t)) return t;
  const sens = t.match(/[^。！？!?\n]+[。！？!?]?|\n/g) || [t];
  const out = [];
  sens.forEach(sn => {
    if (!PEND_RE.test(sn)) { out.push(sn); return; }
    const m = sn.match(/^([\s\S]*?)([。！？!?]?)$/), body = m[1], end = m[2];
    const bits = body.split(/([，、；;,])/), keep = [];
    for (let i = 0; i < bits.length; i += 2) {
      const c = bits[i];
      if (PEND_RE.test(c) && !PEND_BIZ.test(c)) { const h = pendHead(c); if (h) names.push(h); continue; }
      keep.push({ c, sep: bits[i + 1] || '' });
    }
    if (!keep.some(k => k.c.trim())) return;
    const r = keep.map((k, i) => k.c + (i < keep.length - 1 ? (k.sep || '，') : '')).join('').replace(/^[，、；;,\s]+/, '').replace(/[，、；;,\s]+$/, '');
    if (r.trim()) out.push(r + end);
  });
  return out.join('').replace(/\n{2,}/g, '\n').trim();
}
function pendCount(d) {
  let n = 0; const add = v => { if (typeof v === 'string' && PEND_RE.test(v) && !PEND_BIZ.test(v)) n++; };
  add(d.text);
  (d.cells || []).forEach(c => c && add(c.v));
  (d.table || []).forEach(r => r && Object.keys(r).forEach(k => add(r[k])));
  if (d.brief) { (d.brief.pts || []).forEach(add); ((d.brief.secs) || []).forEach(sc => { (sc.cells || []).forEach(c => c && add(c.v)); if (sc.tbl) (sc.tbl.rows || []).forEach(r => (r.cells || []).forEach(c => c && add(c.t))); }); }
  return n;
}
function pendFix(d, lr) {
  if (!d || pendCount(d) === 0) return [];
  // 全回答只有一处、且就在第一句里＝已经是「首句点名一次」，不动
  const s1 = firstSentence(d.text);
  if (pendCount(d) === 1 && PEND_RE.test(s1) && !PEND_BIZ.test(s1)) { d.verified = false; if (d.chk) delete d.chk; return []; }   // 已经是首句点名一次：文字不动，但有没核上的，已核对不出
  const names = [];
  if (typeof d.text === 'string') d.text = pendText(d.text, names);
  if (Array.isArray(d.cells)) d.cells = d.cells.filter(c => { if (c && typeof c.v === 'string' && PEND_RE.test(c.v) && !PEND_BIZ.test(c.v)) { names.push(labelOf(c.k)); return false; } return true; });
  if (Array.isArray(d.table)) d.table.forEach(r => { if (r && typeof r === 'object') Object.keys(r).forEach(k => { const v = r[k]; if (typeof v === 'string' && PEND_RE.test(v) && !PEND_BIZ.test(v)) { const k0 = Object.keys(r)[0], v0 = r[k0]; names.push(k0 !== k && typeof v0 === 'string' && v0.trim() && !/^[\d.,\-—]+$/.test(v0.trim()) && !PEND_RE.test(v0) ? String(v0).trim() : labelOf(k)); r[k] = '—'; } }); });
  if (d.brief) {
    if (Array.isArray(d.brief.pts)) d.brief.pts = d.brief.pts.map(x => pendText(x, names)).filter(Boolean);
    (d.brief.secs || []).forEach(sc => {
      if (Array.isArray(sc.cells)) sc.cells = sc.cells.filter(c => { if (c && typeof c.v === 'string' && PEND_RE.test(c.v) && !PEND_BIZ.test(c.v)) { names.push(labelOf(c.k)); return false; } return true; });
      if (sc.tbl && Array.isArray(sc.tbl.rows)) sc.tbl.rows.forEach(r => (r.cells || []).forEach((c, j) => { if (c && typeof c.t === 'string' && PEND_RE.test(c.t) && !PEND_BIZ.test(c.t)) { names.push(labelOf((sc.tbl.head[j] || {}).t) || sc.h); c.t = '—'; } }));
    });
    if (typeof d.brief.lead === 'string') d.brief.lead = pendText(d.brief.lead, names);
  }
  const uniq = names.filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  const lead = uniq.length ? (uniq.length === 1 ? uniq[0] + '这一项没核上。' : uniq.join('、') + '这几项没核上。') : '';
  if (lead) {
    if (typeof d.text === 'string' && d.text) {
      const hd = /^(按常看的 [^\n]*?算：|按近 7 天（[^）\n]*）[^\n]{0,4}?[：:，,])/.exec(d.text);   // 问197：首句口径是硬要求，「没核上」说明不能把它挤到第二句；口径句留最前，说明跟在后面
      d.text = hd ? hd[0] + lead + d.text.slice(hd[0].length) : lead + d.text;
    }
    else if (d.brief && typeof d.brief.lead === 'string') d.brief.lead = lead + d.brief.lead;
    else d.text = lead;
  }
  d.verified = false; if (d.chk) delete d.chk;   // 有没核上的，「已核对」不出
  return uniq;
}

// ---------- ③ 四处一致 ----------
const num = s => Number(String(s).replace(/,/g, ''));
const firstSentence = t => (String(t || '').split(/[。！？!?\n]/).map(s => s.trim()).filter(Boolean)[0]) || '';
const TON_COLS = ['吨', '入库吨', '在库吨', '到货吨', '出库吨', '销售吨', '发货吨'];
function tonCol(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const ks = Object.keys(rows[0] || {});
  return TON_COLS.filter(c => ks.indexOf(c) >= 0)[0] || null;
}
const sumCol = (rows, c) => rows.reduce((s, r) => s + (isFinite(num(r[c])) ? num(r[c]) : 0), 0);
const CELL_TON = /^(发货|出库|到货|入库|在库|库存|销售|合计|共计)（吨）$/;
const CELL_CAR = /^(发货|出库|到货|入库|合计|共计)（车）$/;
// 吨数两边都是 3 位小数：逐字相同才算对上，不留相对容差（审核 10-31）
const near = (a, b) => isFinite(a) && isFinite(b) && a.toFixed(3) === b.toFixed(3);
// 返回问题清单。d＝下发的 data；more＝工具给的截断信息 {total, shown}；
function audit(d, more, gaps) {
  const bad = [];
  if (!d) return bad;
  const rows = Array.isArray(d.table) ? d.table : [];
  const cells = Array.isArray(d.cells) ? d.cells : [];
  const s1 = firstSentence(d.text);
  const hasId = rows.length && rows[0] && (rows[0].单号 !== undefined);
  const capped = !!(more && more.total > rows.length);
  const total = capped ? more.total : rows.length;
  // 行数 ↔ 结论里的「N 车」
  const mc = s1.match(/(?:共|合计|一共|发货|到货|出库|入库)?\s*(\d+)\s*车/);
  if (mc && hasId && rows.length) { const N = Number(mc[1]); if (N !== total) bad.push('行数 ' + total + ' 与结论 ' + N + ' 车不一致'); }
  // 行数 ↔ 结论里的「N 批」（入库批次类）
  const mb = s1.match(/(\d+)\s*批/);
  if (mb && hasId && rows.length && rows[0].剩余吨 !== undefined) { const N = Number(mb[1]); if (N !== total) bad.push('行数 ' + total + ' 与结论 ' + N + ' 批不一致'); }
  // 吨数 ↔ 表格吨列合计 ↔ 数格 ↔ 出处
  const tc = tonCol(rows);
  const mt = s1.match(/(?:共|合计|一共|发货|到货|出库|入库|在库)\s*(-?\d[\d,]*(?:\.\d+)?)\s*吨/) || s1.match(/(-?\d[\d,]*(?:\.\d+)?)\s*吨/);
  const tonRows = tc && !capped ? sumCol(rows, tc) : null;
  if (mt && tonRows !== null && hasId && !near(num(mt[1]), tonRows)) bad.push('结论 ' + mt[1] + ' 吨与表格吨列合计 ' + tonRows.toFixed(3) + ' 不一致');
  // 审核裁定-2：库存类结论句里点了规格又报了吨数，吨数对表格里该规格的行；表格里没有这个规格的行＝不一致（不亮已核对）
  if (rows.length && rows[0] && rows[0].规格 !== undefined && tc && !hasId) {
    const normSp = x => String(x || '').replace(/\s+/g, '').replace(/[φФ]/g, 'Φ').replace(/[xX*]/g, '×');
    const SP_RE = /[ΦφФ]\s*\d+(?:\.\d+)?(?:\s*[×xX*]\s*\d+)?|\d+(?:\.\d+)?\s*[×xX*]\s*\d+/g;
    String(d.text || '').split(/[。！？!?\n]/).forEach(sent => {
      sent.split(/[，；;]/).forEach(cl => {
        const sp = (cl.match(SP_RE) || [])[0]; if (!sp) return;
        const tm = cl.replace(SP_RE, ' ').match(/(-?\d[\d,]*(?:\.\d+)?)\s*吨/); if (!tm) return;
        // 研判建议句「建议：请物采补／采购／调 X 吨」说的是要补的量，不是在库量：只有 X 与 judgex 本轮算出的该规格缺口数格逐字相同才放行，对不上照拦
        if (/^\s*建议[：:]/.test(sent) && /(?:补|采购|调)\s*(?:[ΦφФ]|\d)/.test(cl)) {
          const kn = normSp(sp);
          const gap = cells.find(c => c && /缺口/.test(String(c.k)) && normSp(c.k).indexOf(kn) >= 0) || (gaps || []).map(g => ({ k: g.spec, v: g.gap })).find(g => normSp(g.k) === kn);
          if (gap && near(num(tm[1]), num(gap.v))) return;
        }
        const key = normSp(sp);
        const hit = rows.filter(r => r && normSp(r.规格).indexOf(key) >= 0);
        if (!hit.length) { bad.push('结论提到规格 ' + sp + ' ' + tm[1] + ' 吨，表格里没有这个规格的行'); return; }
        if (!capped) { const sm = hit.reduce((a, r) => a + (isFinite(num(r[tc])) ? num(r[tc]) : 0), 0); if (!near(num(tm[1]), sm)) bad.push('结论 ' + sp + ' ' + tm[1] + ' 吨与表格该规格行合计 ' + sm.toFixed(3) + ' 不一致'); }
      });
    });
  }
  cells.forEach(c => {
    if (!c || c.k === undefined) return;
    const k = String(c.k), v = num(c.v);
    if (CELL_TON.test(k) && isFinite(v)) {
      const stockCell = /^(在库|库存)/.test(k);   // 库存类：数格对表格吨列合计；结论句里的吨数常是某一规格，不拿来比
      if ((hasId || stockCell) && tonRows !== null && !near(v, tonRows)) bad.push('数格 ' + k + '=' + c.v + ' 与表格吨列合计 ' + tonRows.toFixed(3) + ' 不一致');
      if (hasId && mt && !near(num(mt[1]), v) && (tonRows === null || !near(num(mt[1]), tonRows))) bad.push('数格 ' + k + '=' + c.v + ' 与结论 ' + mt[1] + ' 吨不一致');
      const src = d.csrc && d.csrc[k];
      if (hasId && Array.isArray(src) && src.length) {
        const ts = src.map(x => x && Number(x.t)).filter(x => isFinite(x));
        if (ts.length === src.length) { const sm = ts.reduce((a, b) => a + b, 0); if (!near(sm, v)) bad.push('出处 ' + k + ' 的单据合计 ' + sm.toFixed(3) + ' 与数格 ' + c.v + ' 不一致'); }
        if (hasId && tonRows !== null && !capped) {
          const idsT = new Set(rows.map(r => String(r.单号))); const miss = src.filter(x => x && x.code && !idsT.has(String(x.code)) && !idsT.has(String(x.id)));
          if (miss.length && src.every(x => x && x.kind === 'order') && rows.every(r => r.单号 !== undefined) && /发货|出库|到货|入库/.test(k)) bad.push('出处 ' + k + ' 有 ' + miss.length + ' 张单不在表格里');
          if (/发货|出库|到货|入库/.test(k) && src.length !== rows.length) bad.push('出处 ' + k + ' 单据数 ' + src.length + ' 与行数 ' + rows.length + ' 不一致');
        }
      }
    }
    if (CELL_CAR.test(k) && isFinite(v) && hasId && v !== total) bad.push('数格 ' + k + '=' + c.v + ' 与行数 ' + total + ' 不一致');
    if (CELL_CAR.test(k) && isFinite(v) && mc && v !== Number(mc[1])) bad.push('数格 ' + k + '=' + c.v + ' 与结论 ' + mc[1] + ' 车不一致');
  });
  return bad;
}

// ---------- 出口 ----------
function sweep(d, last) {
  if (!d || typeof d !== 'object') return d;
  const lead = d._lead, gaps = d._gap; delete d._lead; delete d._gap;
  try {
    if (lead && typeof d.text === 'string' && d.text.indexOf(lead) !== 0) d.text = lead + d.text.replace(/^按[^，。：:\n]{1,6}算[：:]/, '');   // 问276 L039：首句写明口径
    if (typeof d.text === 'string') d.text = dropDash(moneyText(d.text));
    if (d.fm && d.fm.sec) { ['concl', 'lim'].forEach(k => { if (typeof d.fm.sec[k] === 'string' && d.fm.sec[k]) d.fm.sec[k] = dropDash(moneyText(d.fm.sec[k])) || ''; }); }
    if (Array.isArray(d.cells)) d.cells = cellsFix(d.cells);
    if (Array.isArray(d.table)) tableFix(d.table);
    if (d.brief && Array.isArray(d.brief.secs)) d.brief.secs.forEach(s => { if (s && Array.isArray(s.cells)) s.cells = cellsFix(s.cells); });
    if (d.morning && Array.isArray(d.morning.items)) d.morning.items.forEach(it => {
      if (!it) return; if (typeof it.text === 'string') it.text = dropDash(moneyText(it.text));
      if (Array.isArray(it.cells)) it.cells = cellsFix(it.cells);
    });
    if (d.draft === undefined || d.draft === null) { /* 草稿内容不动 */ }
    pendFix(d, last && last.result);   // 审核裁定-3：待核不逐项挂，首句点名一次
    const more = last && last.result && last.result.more;
    const bad = audit(d, more, gaps);
    if (bad.length) {
      d.verified = false; if (d.chk) delete d.chk;
      d.consistBad = bad.slice(0, 6);   // 四处不一致：不亮「已核对」，问题清单随回答下发给日志（前端不展示）
    }
  } catch (e) { /* 出口收口失败不影响回答 */ }
  return d;
}
module.exports = { pendFix, pendText, moneyText, auditText, dropDash, placeholderIn, cellsFix, auditCells, tableFix, auditTable, audit, sweep, isMissing, kindOfLabel, firstSentence };
