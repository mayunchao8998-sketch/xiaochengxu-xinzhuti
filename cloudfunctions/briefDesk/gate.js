// -*- coding: utf-8 -*-
// 问1241（问1228-04／问1237／问1239）：凌晨写稿的程序判分口。Claude 稿、Muse 稿过同一道核，纯函数、无副作用、不读库、不碰钥匙。
// 本文件在 briefDesk、expertIngest 两个云函数里各放一份（云函数各自独立部署），逐字相同，由 lab/d8081 比对；改一份要同步另一份。
// 判分只许更严：数必须与备数包逐个对上、不串家、没有「待核」「磅差」、吨 3 位／元 2 位千分位、日期照当天、每句 ≤40 字。
'use strict';
const MB = require('./mbshape.js');

// 三家账：名字（写进备数包的叫法）＋提到这家的说法（用来查串家）。山晋国贸是公司名，不算点名自营。
const BOOKS = [
  { key: 'self', name: '山晋自营', re: /山晋(?!国贸)|自营|贸易分公司/ },
  { key: 'cs', name: '集采分公司', re: /集采|集中采购/ },
  { key: 'hq', name: '物贸本部', re: /本部|总部|物贸|物资贸易/ }
];
// 读者四类（问1232-07 权限表）：运维、杨晓锋、公司领导＝三家；贸易分公司全体＝自营＋本部；集采全体＝只集采；本部＝只本部
const AUDS = {
  all3: { label: '三家全看（运维、杨晓锋、公司领导）', books: ['self', 'cs', 'hq'] },
  trade: { label: '贸易分公司（自营＋本部）', books: ['self', 'hq'] },
  cs: { label: '集采分公司（只集采）', books: ['cs'] },
  hq: { label: '物贸本部（只本部）', books: ['hq'] }
};
const TYPES = { market: '行情分析', daily: '日报分析', weekly: '周报分析', monthly: '月报分析' };
const FORBID = ['待核', '磅差'];   // 问1166：单据不待核、不显磅差
const TITLE_MAX = 40, SENT_MAX = 40, BODY_MIN = 20, BODY_MAX = 1500;
const bookName = k => (BOOKS.filter(b => b.key === k)[0] || {}).name;
const len = s => Array.from(String(s === undefined || s === null ? '' : s)).length;
const slotOf = (type, aud) => type + '_' + aud;

// 数的池子：只从备数包的 day、period、facts 里取（写稿要求、格式说明里的数不算）；字符串里的数也算（规格、日期）；负数取绝对值也算
function numsIn(t) { return (String(t === undefined || t === null ? '' : t).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number); }
function pool(pack) {
  const out = [];
  (function walk(x) {
    if (x === null || x === undefined) return;
    if (typeof x === 'number') { if (isFinite(x)) { out.push(Math.abs(x)); } return; }
    if (typeof x === 'string') { numsIn(x).forEach(n => out.push(n)); return; }
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (typeof x === 'object') Object.keys(x).forEach(k => walk(x[k]));
  })({ day: pack && pack.day, period: pack && pack.period, facts: pack && pack.facts });
  return out;
}
const hit = (n, pl) => pl.some(p => Math.abs(p - n) < 1e-6);
const TOK = /\d[\d,]*(?:\.\d+)?/g;
const TONS_FMT = /^(\d{1,3}(,\d{3})+|\d+)\.\d{3}$/, YUAN_FMT = /^(\d{1,3}(,\d{3})+|\d{1,3})\.\d{2}$/;

// 返回 { ok, reasons:[{code,msg}] }。code：shape 形状、ident 对不上备数包、number 数不在备数包、format 小数位、forbid 禁词、cross 串家、sentlen 句子超长、title 标题
function check(pack, doc) {
  const rs = [], add = (code, msg) => rs.push({ code, msg });
  if (!pack || typeof pack !== 'object') { add('shape', '没有对应的备数包'); return { ok: false, reasons: rs }; }
  if (!doc || typeof doc !== 'object') { add('shape', '稿子不是对象'); return { ok: false, reasons: rs }; }
  const title = String(doc.title === undefined || doc.title === null ? '' : doc.title).trim(), body = String(doc.body === undefined || doc.body === null ? '' : doc.body).trim();
  if (typeof doc.title !== 'string' || typeof doc.body !== 'string') add('shape', 'title、body 要是字符串');
  if (!title || len(title) > TITLE_MAX) add('title', '标题要 1～' + TITLE_MAX + ' 字');
  if (len(body) < BODY_MIN || len(body) > BODY_MAX) add('shape', '正文要 ' + BODY_MIN + '～' + BODY_MAX + ' 字');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/.test(title + body)) add('shape', '含控制字符或尖括号');
  // 身份：packId、day、type、aud、books 都要和备数包一致；不带 books 的稿拒收
  if (String(doc.packId || '') !== String(pack.id)) add('ident', 'packId 和备数包不一致');
  if (String(doc.day || '') !== String(pack.day)) add('ident', '稿件日期和备数包不一致');
  if (String(doc.type || '') !== String(pack.type)) add('ident', '稿件类型和备数包不一致');
  if (String(doc.aud || '') !== String(pack.aud)) add('ident', '受众键和备数包不一致');
  const want = (pack.books || []).slice().sort().join('、'), got = Array.isArray(doc.books) ? doc.books.map(String).sort().join('、') : '';
  if (!Array.isArray(doc.books) || !doc.books.length) add('ident', '稿里没带 books（哪几家的账）');
  else if (got !== want) add('cross', 'books 和备数包的账不一致（串家或缺家）');
  const bf = doc.brief && typeof doc.brief === 'object' ? doc.brief : null, ex = [];   // 行情稿的结构化文字也过禁词、串家、数、句长（更严，不放宽）
  if (pack.type === 'market' && bf) {
    (Array.isArray(bf.claims) ? bf.claims : []).forEach(c => { if (c) { ex.push(c.text, c.why); (Array.isArray(c.sources) ? c.sources : []).forEach(x => { if (x) ex.push(x.site, x.title, x.caliber); }); } });
    if (bf.view) ex.push(bf.view.range);
    (Array.isArray(bf.series) ? bf.series : []).forEach(x => { if (x) ex.push(x.name, x.u); });
    ['conclusion', 'advice'].forEach(k => { if (bf[k]) ex.push(bf[k].text); });
    (Array.isArray(bf.layers) ? bf.layers : []).forEach(y => { if (y) { ex.push(y.name, y.head); (Array.isArray(y.cells) ? y.cells : []).forEach(c => { if (c) ex.push(c.k, c.u); }); } });
  }
  const all = title + '\n' + body + (ex.length ? '\n' + ex.map(x => String(x === undefined || x === null ? '' : x)).join('\n') : '');
  FORBID.forEach(w => { if (all.indexOf(w) >= 0) add('forbid', '出现禁用词「' + w + '」'); });
  // 串家：提到备数包以外的账
  const mine = (pack.books || []);
  BOOKS.forEach(b => { if (mine.indexOf(b.name) < 0 && b.re.test(all)) add('cross', '提到了不属于本份的账「' + b.name + '」'); });
  // 每句 ≤40 字
  body.split(/[。！？!?；;\n]+/).forEach(s => { const t = s.trim(); if (len(t) > SENT_MAX) add('sentlen', '有一句 ' + len(t) + ' 字，超过 ' + SENT_MAX + ' 字'); });
  // 数：逐个核；小数位按吨 3 位、元 2 位千分位
  const pl = pool(pack), seen = {};
  let m;
  TOK.lastIndex = 0;
  while ((m = TOK.exec(all)) !== null) {
    const raw = m[0], n = Number(raw.replace(/,/g, '')), after = all.slice(m.index + raw.length).replace(/^\s+/, '');
    if (!isFinite(n)) continue;
    if (!hit(n, pl) && !seen[raw]) { seen[raw] = 1; add('number', '数「' + raw + '」不在备数包里'); }
    if (/^吨/.test(after) && !TONS_FMT.test(raw) && !seen['t' + raw]) { seen['t' + raw] = 1; add('format', '吨要写 3 位小数：「' + raw + '」'); }
    if (/^万元/.test(after) && !TONS_FMT.test(raw) && !seen['w' + raw]) { seen['w' + raw] = 1; add('format', '万元要写 3 位小数：「' + raw + '」'); }   // 问1305-44
    if (/^元/.test(after) && !YUAN_FMT.test(raw) && !seen['y' + raw]) { seen['y' + raw] = 1; add('format', '元要写 2 位小数并加千分位：「' + raw + '」'); }
  }
  // 行情稿（market）还要带 marketBrief 结构（问1241 看板读侧）：缺了、数不在备数包、refs 指空都不过
  if (pack.type === 'market') MB.checkBrief(doc.brief, pl, { title, body }).forEach(r => add(r.code, r.msg));
  return { ok: rs.length === 0, reasons: rs };
}
module.exports = { BOOKS, AUDS, TYPES, FORBID, TITLE_MAX, SENT_MAX, BODY_MIN, BODY_MAX, bookName, slotOf, len, numsIn, pool, check };
