// -*- coding: utf-8 -*-
// 问628：模糊找单。用户记不清完整单号，只记得客户、日期、规格、吨数、单号尾号，或「最近／最早／我提的」。
// 本模块是纯函数：docs 由调用方（assistant.js）从调用人自己有权看的单据里整理好传入，这里不读库、不越范围。
//   对上一张 → 开头一句说清认的是哪张再答；对上多张 → 问「是哪张」并列候选（胶囊由 followups.js 的单号分支出）；
//   一张都对不上 → 照实说，再给最接近的（标出差在哪一项）；连相近的都没有 → 说明能用什么找，不编单。
// doc: { code, kind, party, date, ts, specs:[{k, n}], weight, status, mine }
'use strict';

const GENERIC = /(有限责任公司|股份有限公司|有限公司|集团|公司|分公司)/g;
const core_ = s => String(s || '').replace(GENERIC, '').replace(/[\s　（）()·]/g, '');
const t3 = n => Number(n || 0).toFixed(3);
const MAX_ROWS = 5;

function partyOk(q, p) {
  const a = core_(q), b = core_(p);
  if (!a || !b) return false;
  return b.indexOf(a) >= 0 || (b.length >= 2 && a.indexOf(b) >= 0);
}
// 只说直径（Φ18）＝该直径的任意定尺都算对上；说全了（Φ18×9000）才要求定尺一致
const specHit = (a, k) => k === a || (a.indexOf('×') < 0 && k.indexOf(a + '×') === 0);
function tailOf(x) { return String(x || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase(); }

// 条件：args = { party, specKey, weight, from, to, tail, mine, order }
function criteria(args) {
  const c = [];
  if (args.party) c.push('客户');
  if (args.specKey) c.push('规格');
  if (Number(args.weight) > 0) c.push('吨数');
  if (args.from || args.to) c.push('日期');
  if (tailOf(args.tail)) c.push('尾号');
  if (args.mine === true) c.push('我提的');
  return c;
}

function fails(args, d) {
  const f = [];
  if (args.party && !partyOk(args.party, d.party)) f.push('客户');
  if (args.specKey && !(d.specs || []).some(s => specHit(args.specKey, s.k))) f.push('规格');
  const w = Number(args.weight);
  if (w > 0 && !(Math.abs(Number(d.weight || 0) - w) <= Math.max(0.5, w * 0.02))) f.push('吨数');
  if ((args.from || args.to) && !((!args.from || d.date >= args.from) && (!args.to || d.date <= args.to))) f.push('日期');
  const t = tailOf(args.tail);
  if (t && !tailOf(d.code).endsWith(t)) f.push('尾号');
  if (args.mine === true && !d.mine) f.push('我提的');
  return f;
}

const byNew = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0) || (a.code < b.code ? -1 : 1));
const byOld = (a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : (a.ts || 0) - (b.ts || 0) || (a.code < b.code ? -1 : 1));

function row(d, diff, slim) {
  if (slim) return { 单号: d.code, 客户: d.party || '', 规格: (d.specs || []).map(s => s.n).slice(0, 2).join('、') + ((d.specs || []).length > 2 ? '等' : ''), 吨: t3(d.weight), 日期: d.date || '' };   // 问632：整号对不上的候选只给认单用的五项，不带状态（不是用户问的那张，不报它到哪步）
  const r = { 单号: d.code, 类型: d.kind, 客户: d.party || '', 规格: (d.specs || []).map(s => s.n).slice(0, 3).join('、') + ((d.specs || []).length > 3 ? '等' : ''), 吨: t3(d.weight), 日期: d.date || '', 状态: d.status };
  if (diff) r.差异 = diff.join('、') + '不符';
  return r;
}
const brief = d => d.code + '（' + (d.party || '—') + '，' + ((d.specs || [])[0] ? d.specs[0].n : '—') + ((d.specs || []).length > 1 ? '等' : '') + '，' + t3(d.weight) + ' 吨，' + (d.date || '—') + '）';
const HINT = '可以说客户、日期、规格、吨数或单号尾号几位，也可以说最近、最早、我提的。';

// 最近／最早：同一天不止一张就不硬挑，当对上多张处理
function pickEdge(list, order) {
  if (!list.length) return list;
  const dated = list.filter(d => d.date);   // 没写日期的单排不出先后，有带日期的就只在带日期的里挑
  const s = (dated.length ? dated : list).slice().sort(order === 'earliest' ? byOld : byNew);
  return s.filter(d => d.date === s[0].date);
}

function find(args, docs) {
  args = args || {};
  const list = Array.isArray(docs) ? docs : [];
  const crit = criteria(args), order = args.order === 'latest' || args.order === 'earliest' ? args.order : '';
  if (!crit.length && !order) return { text: '要找哪张单？' + HINT, table: [], docKind: 'none' };
  const scored = list.map(d => ({ d, f: fails(args, d) }));
  let hit = scored.filter(x => !x.f.length).map(x => x.d);
  if (order && hit.length) hit = pickEdge(hit, order);
  else hit.sort(byNew);
  const cn = crit.concat(order ? [order === 'latest' ? '最近' : '最早'] : []).join('、');
  if (hit.length === 1) {
    const d = hit[0];
    return { text: '认的是 ' + brief(d) + '：' + d.status + '。', table: [row(d)], docKind: 'one', src: '你有权看的出库单、入库单、提货计划' };
  }
  if (hit.length > 1) {
    const sh = hit.slice(0, MAX_ROWS);
    return { text: '按「' + cn + '」对上 ' + hit.length + ' 张，是哪张？', table: sh.map(d => row(d)), docKind: 'many', more: hit.length > sh.length ? { total: hit.length, shown: sh.length } : undefined, src: '你有权看的出库单、入库单、提货计划' };
  }
  // 一张都对不上：最接近的 = 满足条件项数最多的（至少对上一项），同分取新
  const total = crit.length;
  const near = scored.filter(x => total && x.f.length < total).sort((a, b) => a.f.length - b.f.length || byNew(a.d, b.d)).slice(0, 3);
  if (!near.length) return { text: '没找到相近的单（只在你有权看的单里找）。' + HINT, table: [], docKind: 'none' };
  return { text: '没有完全对上「' + cn + '」的单，最接近的 ' + near.length + ' 张（差异列写明哪项不符）：', table: near.map(x => row(x.d, x.f)), docKind: 'closest', src: '你有权看的出库单、入库单、提货计划' };
}

// 问632：给了单号但整号对不上——不把别的单当成它答，只给最接近的 1～2 张（尾部相同位数多的在前）
function closestByCode(dn, docs) {
  const q = tailOf(dn), pre = (String(dn).match(/^[A-Za-z]+/) || [''])[0].toUpperCase();
  const sc = (Array.isArray(docs) ? docs : []).map(d => {
    const c = tailOf(d.code); let n = 0;
    while (n < q.length && n < c.length && q[q.length - 1 - n] === c[c.length - 1 - n]) n++;
    const samePre = pre && c.indexOf(pre) === 0;
    let ham = 99;   // 同长度的单号：逐位只差 1～2 位也算接近（敲错、记错一两位）
    if (c.length === q.length) { ham = 0; for (let i = 0; i < c.length; i++) if (c[i] !== q[i]) ham++; }
    return { d, n, ham, s: (ham <= 2 ? 100 - ham : 0) + n + (samePre ? 1 : 0) };
  }).filter(x => x.n >= 3 || x.ham <= 2).sort((a, b) => b.s - a.s || byNew(a.d, b.d)).slice(0, 2);
  if (!sc.length) return { text: '没查到单号 ' + dn + '（只能查你有权看的单）。没有相近的单号；' + HINT, table: [], docKind: 'none' };
  return { text: '没查到单号 ' + dn + '。（回答里引用单号请整串写出，别只写尾号。）单号最接近的 ' + sc.length + ' 张：', table: sc.map(x => row(x.d, null, true)), docKind: 'closest', src: '你有权看的出库单、入库单、提货计划' };
}

module.exports = { find, closestByCode, criteria, fails, partyOk, tailOf, HINT };
