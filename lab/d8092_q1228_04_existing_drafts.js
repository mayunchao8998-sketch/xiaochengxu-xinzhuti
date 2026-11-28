// -*- coding: utf-8 -*-
// d8092 · 问1228-04：把稿件判分（draftjudge）用到现有的 Claude／Muse 行情分析样稿上，只判不改稿，列出命中项。
// 样稿：/Volumes/尿袋/草稿/问1066/行情分析样稿-20261114*.md（本机才有；没有就跳过）。样稿没有备料 facts，只能跑文字类条：禁词（待核、磅差、‰、放账期）、非 FIFO 成本法字样、别家名字、超长句；
// 数对备料（facts）和日期两条要有备料才能判，这里不判、也不假装通过，在输出里单列「需备料」。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8092_q1228_04_existing_drafts.js
'use strict';
const fs = require('fs'), path = require('path');
const J = require('../cloudfunctions/ai/draftjudge.js');
const LIVE = String(process.env.DRAFT_DUMPS || '').split(',').filter(Boolean);   // 线上只读拉下来的整份落盘文件（cloudbase 查询结果），逗号分隔；每个文件里是 {data:[...]}，按集合形状自动识别
const D = '/Volumes/尿袋/草稿/问1066/';
let files = [];
try { files = fs.readdirSync(D).filter(f => /^行情分析样稿.*\.md$/.test(f)); } catch (e) { }
if (!files.length && !LIVE.length) { console.log('  ⏭ 本机没有样稿，也没给线上稿，跳过'); process.exit(0); }
const TEXT_RULES = ['banned', 'fifo', 'long'];
let n = 0;
files.sort().forEach(f => {
  const text = fs.readFileSync(D + f, 'utf8');
  // 行情分析不属于哪一家账：book 用本部＋受众运维只为通过 book 条的必填；别家名字另查（自营、集采名字出现与否）
  const r = J.judge({ book: '本部', audience: 'admin', text }, { day: '2026-11-14', facts: { 本部: { basis: 'FIFO' } } }, ['facts', 'date', 'book']);
  const names = J.BOOKS.filter(b => b !== '本部').filter(b => J.NAMES[b].some(w => text.indexOf(w) >= 0));
  const hits = r.bad.filter(x => TEXT_RULES.indexOf(x.rule) >= 0);
  console.log('— ' + f + '（' + Array.from(text).length + ' 字）');
  if (!hits.length && !names.length) console.log('  ✅ 文字类条全过（禁词、非FIFO字样、超长句）；提到别家名字：无');
  hits.forEach(h => { n++; console.log('  ❌ [' + h.rule + '] ' + h.why); });
  if (names.length) console.log('  ℹ 提到账名：' + names.join('、') + '（行情稿不分家，是否算串账看稿意，仅列出）');
  console.log('  ⚠ 需备料才能判：稿里的数是否出自备料（facts）、日期');
});
// ---- 线上真稿（只读拉下来的）：日报 aidaily、行情分析 market_briefs、周报快照 weekly_report_snap ----
// 全规则：facts（数对备料）、fifo、book、banned、long、date。备料＝同一份文档里除文字外的数（日报的 facts／fund／scenario 等；行情稿的 claims.nums／layers／series）。
// 入口归一化（不放宽判分器本身）：规格「Φ20」「Φ12×12000」整段当名字不当数；「11-17」写法改成「11月17日」交给日期条判。
const readDump = f => { let t = fs.readFileSync(f, 'utf8'), j; try { j = JSON.parse(t); } catch (e) { j = JSON.parse(t.slice(t.indexOf('{'))); } if (Array.isArray(j)) j = JSON.parse(j[0].text); return j.data || []; };
const ZH = /[\u4e00-\u9fa5]/, DAYRE = /^\d{4}-\d{2}-\d{2}$/;
const norm = t => String(t);   // 问1228-04-04：不再在入口替换规格号和 MM-DD 日期——日期交 date 条核、规格号交 spec 条核（规格字典）、其余照 facts 核，判分器本体做分流
function split(o, prose, nums, dates, path) {   // 把文档拆成：文字（带路径）、纯数、结构里的日期
  if (typeof o === 'number') nums.push(o);
  else if (typeof o === 'string') { if (ZH.test(o) && Array.from(o).length > 10) prose.push({ path, text: o }); else { if (DAYRE.test(o)) dates.push(o); (o.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || []).forEach(x => nums.push(+x)); } }
  else if (Array.isArray(o)) o.forEach((x, i) => split(x, prose, nums, dates, path + '[' + i + ']'));
  else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k !== '_id') split(o[k], prose, nums, dates, path ? path + '.' + k : k); });
}
const liveHits = [];
function judgeDoc(label, day, prose, nums, dates, extraDates, book, aud, caliber) {
  const facts = { basis: 'FIFO', dates: dates.concat(extraDates || []), n: nums };
  const seen = new Set();
  prose.forEach(p => {
    const r = J.judge({ book, audience: aud, text: norm(p.text), caliber: p.caliber || caliber || '' }, { day, facts: { [book]: facts } });
    r.bad.forEach(b => { const k = label + '|' + p.path + '|' + b.rule + '|' + b.why; if (seen.has(k)) return; seen.add(k); liveHits.push({ label, path: p.path, rule: b.rule, why: b.why, text: p.text }); });
  });
  return prose.length;
}
LIVE.forEach(f => {
  const docs = readDump(f);
  docs.forEach(d => {
    if (d && d.claims && d.body) {   // 行情分析 market_briefs
      const prose = [{ path: 'title', text: d.title || '' }, { path: 'body', text: d.body }, { path: 'conclusion', text: (d.conclusion || {}).text || '' }, { path: 'advice', text: (d.advice || {}).text || '' }];
      const calOf = c => (c.sources || []).map(x => x.caliber || '').join('；');
      (d.claims || []).forEach(c => { prose.push({ path: 'claims.' + c.id + '.text', text: c.text || '', caliber: calOf(c) }); prose.push({ path: 'claims.' + c.id + '.why', text: c.why || '', caliber: calOf(c) }); });
      const allCal = (d.claims || []).map(calOf).join('；');
      const nums = [], dates = []; split({ c: (d.claims || []).map(c => c.nums), l: d.layers, s: d.series, v: d.view }, [], nums, dates, '');
      (d.series || []).forEach(s => (s.points || []).forEach(p => dates.push(p.d)));
      (d.claims || []).forEach(c => (c.sources || []).forEach(s => { if (s.publishedAt) dates.push(s.publishedAt); }));
      const range = String((d.view || {}).range || '').match(/\d+/g) || []; range.forEach(x => nums.push(+x));
      const n = judgeDoc('行情分析 ' + d.day, d.day, prose.filter(p => p.text), nums, dates, [], '自营', 'admin', allCal);
      console.log('— 行情分析 ' + d.day + '：判 ' + n + ' 段文字');
    } else if (d && d.facts && d.day && (d.adm || d.digest)) {   // 日报 aidaily
      const prose = [], nums = [], dates = [d.day]; split(d, prose, nums, dates, '');
      const pr = prose.filter(p => !/^facts\./.test(p.path));
      const n = judgeDoc('日报 ' + d.day, d.day, pr, nums, dates, [], '自营', 'admin');
      console.log('— 日报 ' + d.day + '：判 ' + n + ' 段文字');
    } else if (d && d.scopeKey && d.snapshotHash) {   // 周报快照：是数据快照，只有固定标签文字，跑文字类条
      const prose = [], nums = [], dates = []; split(d, prose, nums, dates, '');
      const uniq = {}; prose.forEach(p => { if (!/有限公司|商贸|贸易|科贸|建设/.test(p.text)) uniq[p.text] = p; });
      const book = /集采/.test(d.scopeKey) ? '集采' : '自营';
      Object.keys(uniq).forEach(k => { const r = J.judge({ book, audience: 'admin', text: k }, { day: '2026-11-22', facts: { [book]: { basis: 'FIFO', n: nums } } }, ['facts', 'date', 'book']);
        r.bad.forEach(b => liveHits.push({ label: '周报快照 ' + d.scopeKey, path: uniq[k].path, rule: b.rule, why: b.why, text: k })); });
    }
  });
});
if (LIVE.length) {
  const by = {}; liveHits.forEach(h => { const k = h.rule; (by[k] = by[k] || []).push(h); });
  console.log('==== 线上真稿命中汇总（只判不改稿、不写库）：共 ' + liveHits.length + ' 条 ====');
  Object.keys(by).sort().forEach(k => { console.log('【' + k + '】' + by[k].length + ' 条'); by[k].forEach(h => console.log('  · ' + h.label + ' · ' + h.path + ' · ' + h.why + '\n    原句：' + String(h.text).replace(/\n/g, ' ／ ').slice(0, 120))); });
}
console.log('样稿命中 ' + n + ' 处（只判不改稿）');
