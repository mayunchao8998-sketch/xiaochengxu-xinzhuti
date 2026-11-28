// -*- coding: utf-8 -*-
// 问205-15/16 问162-02 报告核数：把上传的运营报告（docx，也认 xlsx／pdf 读出的文字）里的数抽出来，
//   和周报（FIFO、现算快照）、库存逐项对：「报告写的｜系统算的｜差｜出处」；并查「高于／低于」写反。
// 模板：取数 → 版式 → 混元只写一句总结 → 程序核数（回文里出现程序句没有的数字就退回程序句）→ 每个数带出处 → 只出稿，不写任何业务集合。
// 铁律：报告里有、系统取不到的数写「未取到」，不近似；岗位看不了的数写「无权核」，不露系统值；系统值按报告写的小数位四舍五入后比，同位相等才算对上。
// 只在 index.js 末尾合并进 ALLOW／HANDLERS；不碰密钥，不调外部接口。
'use strict';

const ALLOW = { qReportCheck: ['boss', 'admin', 'sales'] };
const NO_QUOTA = [];
const COLLS = [];
// 业务经理能核的项：库存吨数和规格数（全库实物，不涉及额度与他人业务）；进价类报告里没有对应项，系统取不到时写「未取到」
const SALES_SEE = ['stockTon', 'stockSpecs'];
const NUM = '-?\\d[\\d,]*(?:\\.\\d+)?';
const numRe = new RegExp('^' + NUM + '%?$');

// ---------- 抽取 ----------
function unitOf(label) { const m = /[（(]([^）)]+)[）)]\s*$/.exec(String(label || '')); return m ? m[1].trim() : ''; }
function nameOf(label) { return String(label || '').replace(/\s*[（(][^）)]*[）)]\s*$/, '').trim(); }
function numOf(c) {
  const s = String(c || '').trim();
  if (!numRe.test(s)) return null;
  const raw = s.replace(/,/g, '').replace(/%$/, '');
  const dp = raw.indexOf('.') >= 0 ? raw.length - raw.indexOf('.') - 1 : 0;
  return { v: Number(raw), dp, pct: /%$/.test(s), raw: s };
}
const cellsOf = line => String(line || '').split(/\t| {2,}/).map(s => s.trim()).filter(s => s !== '');
// 统计期间：「统计期间：2026年10月1日—10月30日，数据截至10月27日」
function periodOf(text) {
  const m = /统计期间[：:]\s*(\d{4})年(\d{1,2})月(\d{1,2})日\s*[—\-－~～至到]+\s*(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/.exec(String(text || ''));
  if (!m) return null;
  const p2 = n => (n < 10 ? '0' : '') + n;
  const y = Number(m[1]), start = y + '-' + p2(Number(m[2])) + '-' + p2(Number(m[3]));
  let end = (m[4] ? Number(m[4]) : y) + '-' + p2(Number(m[5])) + '-' + p2(Number(m[6]));
  const cut = /数据截至\s*(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/.exec(String(text || ''));
  if (cut) end = (cut[1] ? Number(cut[1]) : y) + '-' + p2(Number(cut[2])) + '-' + p2(Number(cut[3]));
  return end >= start ? { start, end } : null;
}
// 返回 { items, tables, sentences }
//   items：{ id, kind:'pair'|'row', row, col, label, unit, said, dp, raw, at }；tables：没有系统口径、整张不核的表
function extract(text) {
  const lines = String(text || '').split('\n');
  const items = [], tables = [], sentences = [];
  let ti = 0;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    const tm = /^表\s*(\d+)\s*[　 ]*(.*)$/.exec(ln);
    if (tm) {
      const no = Number(tm[1]), title = tm[2].trim();
      let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
      const head = cellsOf(lines[j]);
      const body = [];
      let k = j + 1;
      for (; k < lines.length; k++) { const t = lines[k].trim(); if (!t || /^注/.test(t) || /^表\s*\d+/.test(t)) break; body.push({ cells: cellsOf(t), at: k + 1 }); }
      ti++;
      const pair = head.length >= 2 && head.every((h, x) => h === (x % 2 ? '数值' : '项目'));
      if (pair) {
        body.forEach(b => { for (let x = 0; x + 1 < b.cells.length; x += 2) { const n = numOf(b.cells[x + 1]); if (n) items.push({ id: 't' + no + 'r' + b.at + 'c' + x, kind: 'pair', tbl: no, row: '', col: nameOf(b.cells[x]), label: b.cells[x], unit: unitOf(b.cells[x]), said: n.v, dp: n.dp, raw: n.raw, at: b.at }); } });
      } else if (['品类', '客户名称', '规格'].indexOf(head[0]) >= 0) {
        body.forEach(b => {
          if (b.cells.length !== head.length) return;
          for (let x = 1; x < head.length; x++) {
            const n = numOf(b.cells[x]); if (!n) continue;
            const unit = unitOf(head[x]) || (n.pct ? '%' : '');
            if (/占比/.test(head[x]) || /车次/.test(head[x])) continue;   // 占比、车次：本期周报没有对应口径，不列
            items.push({ id: 't' + no + 'r' + b.at + 'c' + x, kind: 'row', tbl: no, rowKind: head[0], row: b.cells[0], col: nameOf(head[x]), label: b.cells[0] + ' ' + head[x], unit, said: n.v, dp: n.dp, raw: n.raw, at: b.at });
          }
        });
      } else tables.push('表' + no + (title ? ' ' + title : ''));
      i = k - 1;
      continue;
    }
    // 句子里的比较：盘螺吨钢毛利64.37元，高于螺纹钢的67.21元
    const re = new RegExp('(盘螺|螺纹钢)(吨钢毛利|毛利|销量)\\s*(' + NUM + ')\\s*(?:元|吨|万元)?[，,]?\\s*(高于|低于)\\s*(盘螺|螺纹钢)(?:的)?\\s*(' + NUM + ')', 'g');
    let m;
    while ((m = re.exec(ln))) {
      const a = numOf(m[3]), b = numOf(m[6]);
      if (a && b) sentences.push({ id: 's' + (i + 1) + '_' + sentences.length, at: i + 1, a: m[1], b: m[5], metric: m[2], word: m[4], aSaid: a.v, bSaid: b.v, dp: Math.max(a.dp, b.dp), ctx: ln.slice(Math.max(0, m.index - 8), m.index + m[0].length) });
    }
  }
  return { items, tables, sentences };
}

// ---------- 系统值 ----------
const r1 = (v, dp) => { const k = Math.pow(10, dp); return (v < 0 ? -1 : 1) * Math.round(Math.abs(v) * k + 1e-7) / k; };
const catOf = key => (String(key).indexOf('盘螺') >= 0 ? '盘螺' : '螺纹钢');
function agg(list) {
  const t = { q: 0, sale: 0, cogs: 0, gross: 0 };
  list.forEach(s => { t.q += s.quantityMilli || 0; t.sale += s.saleFen || 0; t.cogs += s.cogsFen || 0; t.gross += s.grossFen || 0; });
  return t;
}
// 把 { q 毫吨, sale 分, cogs 分, gross 分 } 按列名取成「报告单位」下的数
function colOf(t, name, unit) {
  const qty = t.q / 1000;
  if (/^(销售量|销量)$/.test(name)) return { v: qty, f: 'sale_qty' };
  if (name === '销售额') return { v: t.sale / 1e6, f: 'sale' };
  if (name === '销售成本') return { v: t.cogs / 1e6, f: 'cogs' };
  if (/^(毛利润|毛利)$/.test(name)) return { v: unit === '元' ? t.gross / 100 : t.gross / 1e6, f: 'gross' };
  if (name === '毛利率') return t.sale > 0 ? { v: t.gross / t.sale * 100, f: 'rate' } : null;
  if (name === '吨钢毛利') return t.q > 0 ? { v: t.gross / t.q * 10, f: 'gpt' } : null;   // 分/毫吨 ×1000/100 → 元/吨
  if (name === '平均售价') return t.q > 0 ? { v: t.sale / t.q * 10, f: 'price' } : null;
  return null;
}
// 周报现算快照 doc → 单个报告项的系统值；null＝取不到
function sysOf(doc, it) {
  if (!doc) return null;
  const inv = doc.inventory || {}, sm = doc.summary || {};
  if (it.kind === 'pair') {
    const n = it.col;
    if (n === '期末库存') return Number.isSafeInteger(inv.quantityMilli) ? { v: inv.quantityMilli / 1000, key: 'stockTon', tag: '库存', field: '在库吨' } : null;
    if (n === '期末规格数') return Array.isArray(inv.specs) ? { v: inv.specs.filter(s => Number(s.quantityMilli || s.weightMilli || 0) !== 0).length, key: 'stockSpecs', tag: '库存', field: '在库规格数' } : null;
    if (n === '库存货值') return Number.isSafeInteger(inv.bookValueFen) ? { v: inv.bookValueFen / 1e6, key: 'stockValue', tag: '库存', field: '在库货值（FIFO）' } : null;
    if (n === '供货客户') return doc.detail && Array.isArray(doc.detail.customers) ? { v: doc.detail.customers.filter(c => (c.quantityMilli || 0) > 0).length, key: 'custN', tag: '周报', field: '供货客户数' } : null;
    const c = colOf({ q: sm.quantityMilli || 0, sale: sm.saleFen || 0, cogs: sm.cogsFen || 0, gross: sm.grossFen || 0 }, n, it.unit);
    return c ? { v: c.v, key: c.f, tag: '周报', field: n } : null;
  }
  let t = null;
  if (it.row === '合计') t = { q: sm.quantityMilli || 0, sale: sm.saleFen || 0, cogs: sm.cogsFen || 0, gross: sm.grossFen || 0 };
  else if (it.rowKind === '品类') t = (it.row === '螺纹钢' || it.row === '盘螺') && Array.isArray(doc.specs) ? agg(doc.specs.filter(s => catOf(s.specKey) === it.row)) : null;
  else if (it.rowKind === '客户名称') { const c = ((doc.detail && doc.detail.customers) || []).filter(x => x.customerName === it.row); t = c.length === 1 ? { q: c[0].quantityMilli || 0, sale: c[0].saleFen || 0, cogs: c[0].cogsFen || 0, gross: c[0].grossFen || 0 } : null; }
  else if (it.rowKind === '规格') {
    const SK = require('./speckey.js'), want = SK.specKey(it.row.replace(/[（(]盘螺[）)]/, '').trim()), coil = /盘螺/.test(it.row);
    const c = (doc.specs || []).filter(s => SK.specKey(String(s.specKey).replace(/盘螺/g, '').replace(/[（()）]/g, '')) === SK.specKey(want.replace(/[（()）]/g, '')) && (String(s.specKey).indexOf('盘螺') >= 0) === coil);
    t = c.length === 1 ? { q: c[0].quantityMilli || 0, sale: c[0].saleFen || 0, cogs: c[0].cogsFen || 0, gross: c[0].grossFen || 0 } : null;
  }
  if (!t) return null;
  const c = colOf(t, it.col, it.unit);
  return c ? { v: c.v, key: c.f, tag: '周报', field: it.col } : null;
}
const fmt = (v, dp) => { const s = Math.abs(v).toFixed(dp).split('.'); return (v < 0 ? '-' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (s[1] ? '.' + s[1] : ''); };
const signed = (v, dp) => (v > 0 ? '+' : (v < 0 ? '−' : '')) + fmt(Math.abs(v), dp);

// ---------- 核对 ----------
// opts：{ role, doc（null＝周报读不到）, period, prov }
function compare(ex, opts) {
  const o = opts || {}, role = o.role, doc = o.doc || null;
  const rows = ex.items.map(it => {
    const base = { id: it.id, label: it.label || it.col, unit: it.unit, said: fmt(it.said, it.dp), at: it.at };
    const s = sysOf(doc, it);
    if (!s) return Object.assign(base, { state: 'none', sys: '', diff: '', tag: '', why: doc ? '系统里没有这一项的口径' : '周报这会儿读不到' });
    if (role === 'sales' && SALES_SEE.indexOf(s.key) < 0) return Object.assign(base, { state: 'noauth', sys: '', diff: '', tag: s.tag });
    const sv = r1(s.v, it.dp), d = r1(it.said - sv, it.dp);
    return Object.assign(base, { state: d === 0 ? 'ok' : 'diff', sys: fmt(sv, it.dp), diff: d === 0 ? fmt(0, it.dp) : signed(d, it.dp), tag: s.tag, field: s.field });
  });
  const judg = ex.sentences.map(sn => {
    const mk = { '吨钢毛利': 'gpt', '销量': 'sale_qty', '毛利': 'gross' }[sn.metric];
    const sysV = x => { if (!doc || !Array.isArray(doc.specs)) return null; const t = agg(doc.specs.filter(s => catOf(s.specKey) === x)); const c = colOf(t, sn.metric === '吨钢毛利' ? '吨钢毛利' : (sn.metric === '销量' ? '销量' : '毛利'), '元'); return c && c.f === mk ? c.v : null; };
    const sa = sysV(sn.a), sb = sysV(sn.b), canSys = sa !== null && sb !== null && !(role === 'sales');
    const dir = (x, y) => (x > y ? '高于' : (x < y ? '低于' : '等于'));
    const repDir = dir(sn.aSaid, sn.bSaid), sysDir = canSys ? dir(r1(sa, sn.dp), r1(sb, sn.dp)) : '';
    const bad = (sysDir && sysDir !== sn.word) || (!sysDir && repDir !== sn.word);
    const A = canSys ? r1(sa, sn.dp) : sn.aSaid, B = canSys ? r1(sb, sn.dp) : sn.bSaid;
    return { id: sn.id, state: role === 'sales' ? 'noauth' : (bad ? 'reversed' : 'ok'), title: sn.a + '与' + sn.b + sn.metric, said: sn.word, sys: role === 'sales' ? '' : (sysDir || repDir),
      cells: role === 'sales' ? [] : [{ k: sn.a, v: fmt(A, sn.dp) }, { k: sn.b, v: fmt(B, sn.dp) }, { k: '差', v: signed(r1(A - B, sn.dp), sn.dp) }], by: canSys ? 'sys' : 'report', at: sn.at, ctx: sn.ctx,
      tags: ['周报 FIFO', '口径 P03'] };
  });
  const n = rows.length, c = { n, ok: 0, diff: 0, none: 0, noauth: 0, rev: judg.filter(j => j.state === 'reversed').length };
  rows.forEach(r => { c[r.state]++; });
  return { rows, judg, counts: c };
}
// 程序句（也是混元回文数字的唯一来源）
function sentence(c, tablesN) {
  if (!c.n && !c.rev) return '没从报告里抽到可核的数。';
  let s = '抽出 ' + c.n + ' 个数，' + c.ok + ' 个对上';
  if (c.diff) s += '，' + c.diff + ' 个有差';
  if (c.none) s += '，' + c.none + ' 个系统取不到';
  if (c.noauth) s += '，' + c.noauth + ' 个你看不了';
  if (c.rev) s += '，' + c.rev + ' 处文字判断写反';
  return s + '。';
}
const tokens = s => String(s || '').match(/\d+(?:\.\d+)?/g) || [];
// 混元回文：一行、不超 60 字、数字都在程序句里；不过就用程序句
function checkSum(text, prog) {
  const t = String(text || '').replace(/^[「『"“]|[」』"”]$/g, '').trim();
  if (!t || /\n/.test(t) || t.length > 60) return null;
  const ok = new Set(tokens(prog));
  for (const x of tokens(t)) if (!ok.has(x)) return null;
  return t;
}

function handlers(deps) {
  const { done, fail, data, ask, readBuf, today, NUMBERS_ONLY } = deps;
  async function qReportCheck(me, e, ctx) {
    if (me.role === 'boss' && data.unitScope(me)) return fail('没有权限，请联系运维开通');
    const got = await readBuf(me, String(e.fileID || ''));
    if (got.err) return fail(got.err);
    let text = '';
    try {
      if (/\.docx$/i.test(got.path)) text = require('./docx.js').docxText(got.buf).text;
      else { const FT = require('./filetext.js'), k = FT.kindOf(got.path); if (!k) return fail('只支持 Word、xlsx 和 PDF 文件'); const r = FT.toText(got.buf, '.' + k); if (!r.ok) return fail(r.err); text = r.text; }
    } catch (err) { return fail('文件没读出来，请重新上传'); }
    const ex = extract(text);
    if (!ex.items.length && !ex.sentences.length) return done({ ready: false, reason: 'NO_NUMS', tables: ex.tables });
    // 期间：报告自己写的统计期间；写不出来就不核（不替他猜期间）
    const period = periodOf(text);
    let doc = null, prov = null;
    if (period) {
      try {
        doc = await require('./weeklive.js').liveBoss({ kind: 'custom', start: period.start, end: period.end }, { me: { role: 'admin' }, data, today: today(), asOfMs: Date.now() });
      } catch (err) { doc = null; }
    }
    if (doc) prov = { source: '周报 自选期 现算', start: period.start, end: period.end, formula: 'FIFO', policy: 'P03', rev: String(doc.sourceHash || '').slice(0, 8), asOf: String(doc.asOfBJ || ''), page: '/pages/report/index' };
    const cmp = compare(ex, { role: me.role, doc });
    const prog = sentence(cmp.counts);
    // 问1196 H18：不再调混元改写汇总句——程序句（sentence）就是答案，source 恒为 program；不扣次数（noModel 退还）
    const sum = prog, source = 'program';
    if (ctx) ctx.noModel = true;
    return done({ ready: true, name: String(e.name || '').slice(0, 60), sum, source, prog, counts: cmp.counts, rows: cmp.rows, judg: cmp.judg, tables: ex.tables, prov, sysReady: !!doc, reason: doc ? '' : (period ? 'READ_FAIL' : 'NO_PERIOD') });
  }
  return { qReportCheck };
}
module.exports = { ALLOW, NO_QUOTA, COLLS, SALES_SEE, extract, periodOf, sysOf, compare, sentence, checkSum, handlers, fmt };
