// -*- coding: utf-8 -*-
// 问1241（看板读侧）：行情分析稿的 marketBrief 结构（view／claims／conclusion／advice／layers／series）的形状与数核。
// 纯函数、不读库、不碰钥匙。本文件在 briefDesk、expertIngest 两个云函数里各放一份，逐字相同，由 lab/d8081 比对。
// 形状口径同 cloudfunctions/marketBrief/brief.js 的 checkWrite／normStruct（看板读它）；这里只收「自家数据」写的稿：来源只认 self，数必须在备数包里。
// 判分只许更严：任何字段缺了、数不在备数包、refs 指空，整份结构不过，gate 拒收，由写稿方的下一档（Claude→Muse→程序句）顶上。
'use strict';
const DIRS = ['涨', '跌', '持平', '不明'];
const LIM = { range: 40, claimN: 12, claimText: 200, why: 300, srcN: 5, numN: 12, concl: 400, layerN: 8, cellN: 8, refN: 8, label: 12, head: 60, unit: 8, seriesN: 4, pointN: 60 };
const isNum = x => typeof x === 'number' && isFinite(x);
const L = s => Array.from(String(s === undefined || s === null ? '' : s)).length;
const str = x => typeof x === 'string' ? x.trim() : '';
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

// 问1068／1078③／1079③ 行业黑话：词表与 marketBrief/brief.js 的 JARGON 逐字一致（lab/d8086 比对，只许加词不许删）；引号内专家原话照引，但原话里有黑话的，后面要紧跟白话解释
const JARGON = ['偏弱震荡', '中枢', '贴水', '升水', '净多', '净空', '去库', '累库', '表观消费', '表需', '出清', '去化', '托底', '挺价', '放量', '缩量', '倒挂', '盘面', '基本面',
  '合约', '持仓', '多头', '空头', '减仓', '结算', '五大材', 'HRB400', '库龄', '保本价', '把握几成', '成把握'];
const QUOTE_RE = /[「“]([^」”]*)[」”]/g;
const EXPLAIN_RE = /^[\s，,：:；;、—-]*[（(]?\s*(意思是|就是说|也就是说|也就是|说白了|白话说|换句话说)/;
const stripQuotes = s => String(s || '').replace(QUOTE_RE, ' ');
function unexplained(s) {
  const bad = [];
  String(s || '').replace(QUOTE_RE, (m, q, i) => { const w = JARGON.filter(j => q.indexOf(j) >= 0); if (w.length && !EXPLAIN_RE.test(String(s).slice(i + m.length))) w.forEach(j => bad.indexOf(j) < 0 && bad.push(j)); return m; });
  return bad;
}

// pool：备数包的数池（gate.pool 的结果，数组）。返回原因数组 [{code:'brief',msg}]，空＝过
function checkBrief(brief, pool, extra) {
  const rs = [], add = m => rs.push({ code: 'brief', msg: m });
  const hit = n => (pool || []).some(p => Math.abs(p - n) < 1e-6);
  const numsIn = t => (String(t === undefined || t === null ? '' : t).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!brief || typeof brief !== 'object' || Array.isArray(brief)) { add('行情稿缺 brief 结构'); return rs; }
  const v = brief.view;
  if (!v || typeof v !== 'object' || DIRS.indexOf(v.dir) < 0) add('view.dir 要是 ' + DIRS.join('、') + ' 之一');
  const range = str(v && v.range);
  if (!range || L(range) > LIM.range) add('view.range 要 1～' + LIM.range + ' 字');
  else numsIn(range).forEach(n => { if (!hit(n)) add('view.range 里的数「' + n + '」不在备数包里'); });
  if (v && v.mid !== undefined && (!isNum(v.mid) || v.mid <= 0 || !hit(v.mid))) add('view.mid 要是备数包里的数');
  if (v && v.delta !== undefined && (!isNum(v.delta) || !hit(Math.abs(v.delta)))) add('view.delta 要是备数包里的数');
  const cl = Array.isArray(brief.claims) ? brief.claims : null, ids = {};
  if (!cl || cl.length < 1 || cl.length > LIM.claimN) add('claims 要 1～' + LIM.claimN + ' 条');
  else cl.forEach((c, i) => {
    const id = str(c && c.id), text = str(c && c.text), why = str(c && c.why);
    if (!id || ids[id]) add('claims[' + i + '].id 要有且不重复'); else ids[id] = 1;
    if (!text || L(text) > LIM.claimText) add('claims[' + i + '].text 要 1～' + LIM.claimText + ' 字');
    if (!why || L(why) > LIM.why) add('claims[' + i + '].why 要 1～' + LIM.why + ' 字');
    const ss = c && c.sources;
    if (!Array.isArray(ss) || !ss.length || ss.length > LIM.srcN || ss.some(s => !s || s.type !== 'self' || !str(s.title) || !str(s.caliber))) add('claims[' + i + '].sources 要 1～' + LIM.srcN + ' 条且只认 self（自家数据），每条要有 title、caliber');
    if (!c || !Array.isArray(c.nums) || c.nums.length > LIM.numN) add('claims[' + i + '].nums 要是数组，≤' + LIM.numN + ' 个');
    else c.nums.forEach(n => { if (!isNum(n) || !hit(Math.abs(n))) add('claims[' + i + '].nums 里的数「' + n + '」不在备数包里'); });
    numsIn(text).forEach(n => { if (!hit(n)) add('claims[' + i + '].text 里的数「' + n + '」不在备数包里'); });
  });
  ['conclusion', 'advice'].forEach(k => {
    const x = brief[k];
    if (!x || typeof x !== 'object' || !str(x.text) || L(x.text) > LIM.concl || !Array.isArray(x.refs) || !x.refs.length) { add(k + ' 要 {text≤' + LIM.concl + '字, refs[]}'); return; }
    x.refs.forEach(r => { if (!ids[r]) add(k + '.refs 里的「' + r + '」不在 claims 里'); });
    numsIn(x.text).forEach(n => { if (!hit(n)) add(k + ' 里的数「' + n + '」不在备数包里'); });
  });
  if (brief.layers !== undefined) {
    const ls = brief.layers;
    if (!Array.isArray(ls) || ls.length > LIM.layerN) add('layers 要是数组，≤' + LIM.layerN + ' 层');
    else ls.forEach((y, i) => {
      if (!y || typeof y !== 'object' || !Number.isInteger(y.n) || y.n < 1) { add('layers[' + i + '].n 要是正整数'); return; }
      if (!str(y.name) || L(y.name) > LIM.label) add('layers[' + i + '].name 要 1～' + LIM.label + ' 字');
      if (!str(y.head) || L(y.head) > LIM.head) add('layers[' + i + '].head 要 1～' + LIM.head + ' 字');
      else numsIn(y.head).forEach(n => { if (!hit(n)) add('layers[' + i + '].head 里的数「' + n + '」不在备数包里'); });
      const cs = y.cells === undefined ? [] : y.cells;
      if (!Array.isArray(cs) || cs.length > LIM.cellN) add('layers[' + i + '].cells 要是数组，≤' + LIM.cellN + ' 格');
      else cs.forEach((c, j) => {
        if (!c || !str(c.k) || L(c.k) > LIM.label) add('layers[' + i + '].cells[' + j + '].k 要 1～' + LIM.label + ' 字');
        if (!c || !isNum(c.v)) add('layers[' + i + '].cells[' + j + '].v 要是数字（取不到就整格不给，不填 0）');
        else if (!hit(Math.abs(c.v))) add('layers[' + i + '].cells[' + j + '].v「' + c.v + '」不在备数包里');
        if (c && c.u !== undefined && L(c.u) > LIM.unit) add('layers[' + i + '].cells[' + j + '].u 最多 ' + LIM.unit + ' 字');
      });
      if (y.refs !== undefined) { if (!Array.isArray(y.refs) || y.refs.length > LIM.refN) add('layers[' + i + '].refs 要是 id 数组'); else y.refs.forEach(r => { if (!ids[r]) add('layers[' + i + '].refs 里的「' + r + '」不在 claims 里'); }); }
    });
  }
  if (brief.series !== undefined) {
    const ss = brief.series;
    if (!Array.isArray(ss) || ss.length > LIM.seriesN) add('series 要是数组，≤' + LIM.seriesN + ' 条线');
    else ss.forEach((s, i) => {
      if (!s || !str(s.name) || !Array.isArray(s.points) || s.points.length < 2 || s.points.length > LIM.pointN) { add('series[' + i + '] 要有 name 和 2～' + LIM.pointN + ' 个点'); return; }
      let last = '';
      s.points.forEach((p, j) => {
        if (!p || !isDay(p.d) || !isNum(p.v)) add('series[' + i + '].points[' + j + '] 要 {d, v}');
        else { if (p.d <= last) add('series[' + i + '] 日期要从早到晚'); last = p.d; if (!hit(p.v)) add('series[' + i + '].points[' + j + '].v「' + p.v + '」不在备数包里'); }
      });
    });
  }
  // 行业黑话（只更严）：读者是业务员，brief 里所有面上文字加标题、正文一并查
  const txt = [extra && extra.title, extra && extra.body, v && v.range, brief.conclusion && brief.conclusion.text, brief.advice && brief.advice.text];
  (Array.isArray(brief.claims) ? brief.claims : []).forEach(c => { if (c) txt.push(c.text, c.why); });
  (Array.isArray(brief.layers) ? brief.layers : []).forEach(y => { if (y) { txt.push(y.name, y.head); (Array.isArray(y.cells) ? y.cells : []).forEach(c => { if (c) txt.push(String(c.k || '') + String(c.u || '')); }); } });
  (Array.isArray(brief.series) ? brief.series : []).forEach(x => { if (x) txt.push(x.name); });
  const all = txt.map(x => String(x === undefined || x === null ? '' : x)).join('\n'), plain = stripQuotes(all);
  const jg = JARGON.filter(w => plain.indexOf(w) >= 0).concat(unexplained(all).filter(w => plain.indexOf(w) < 0));
  if (jg.length) add('用了行业黑话：' + jg.join('、') + '。读者是业务员，请改成大白话（实在要用的，当句说清）');
  return rs;
}
// 整理成写进 marketBrief 的形状（只留 marketBrief 认的字段；调用前已过 checkBrief）
function shape(brief) {
  const t = x => String(x).trim();
  const doc = {
    view: Object.assign({ dir: brief.view.dir, range: t(brief.view.range) }, isNum(brief.view.mid) ? { mid: brief.view.mid } : {}, isNum(brief.view.delta) ? { delta: brief.view.delta } : {}, isNum(brief.view.conf) ? { conf: brief.view.conf } : {}),
    claims: brief.claims.map(c => ({ id: t(c.id), text: t(c.text), sources: c.sources.map(s => ({ type: 'self', site: t(s.site || ''), title: t(s.title || ''), publishedAt: '', url: '', quote: '', caliber: t(s.caliber || '') })), nums: c.nums.slice(), why: t(c.why) })),
    conclusion: { text: t(brief.conclusion.text), refs: brief.conclusion.refs.map(t) },
    advice: { text: t(brief.advice.text), refs: brief.advice.refs.map(t) }
  };
  if (brief.layers) doc.layers = brief.layers.map(y => Object.assign({ n: y.n, name: t(y.name), head: t(y.head), cells: (y.cells || []).map(c => ({ k: t(c.k), v: c.v, u: t(c.u || '') })), refs: (y.refs || []).map(t) }, y.tone === 'up' || y.tone === 'dn' ? { tone: y.tone } : {}));
  if (brief.series) doc.series = brief.series.map(s => ({ name: t(s.name), u: t(s.u || ''), points: s.points.map(p => ({ d: p.d, v: p.v })) }));
  return doc;
}
module.exports = { JARGON, DIRS, LIM, checkBrief, shape };
