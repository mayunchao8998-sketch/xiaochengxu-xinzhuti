// -*- coding: utf-8 -*-
// 问088 L329／L335／L349／L336：稿件就地改（纯函数，规则改写，不调模型）。
// 稿＝段的列表：{ id, kind:'row'|'text', ... }。行段含 name／tons／price，金额由程序算；文字段含 text。
// 版本栈：每次改留一版；锁定：只动被选中的段，其余逐字不变；批注：多条先留、一次发；涉钱数的条不自动落。
'use strict';

const num = s => Number(String(s).replace(/,/g, ''));
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const r3 = n => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
const money = n => r2(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const clone = o => JSON.parse(JSON.stringify(o));

function amountOf(seg) { return r2(seg.tons * seg.price); }
function totals(doc) {
  const rows = doc.segs.filter(s => s.kind === 'row');
  return { tons: r3(rows.reduce((a, s) => a + s.tons, 0)), yuan: r2(rows.reduce((a, s) => a + amountOf(s), 0)) };
}

// 新稿：首版 V1
function make(segs, at) {
  const doc = { segs: clone(segs), vers: [], cur: 0 };
  doc.vers.push({ v: 1, at: at || '', label: '首稿', segs: clone(doc.segs) });
  doc.cur = 1;
  return doc;
}
function curVer(doc) { return doc.vers[doc.cur - 1]; }

function push(doc, label, at) {
  const v = doc.vers.length + 1;
  doc.vers.push({ v, at: at || '', label, segs: clone(doc.segs) });
  doc.cur = v;
}

// 文字里出现的数，必须能在来源（稿内所有数 ＋ 原文字）里找到；找不到的列出来，页面标「待确认」不静默放行
function numbersIn(text) { return (String(text).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(num); }
function sourceNumbers(doc) {
  const set = [];
  doc.segs.forEach(s => {
    if (s.kind === 'row') { set.push(s.tons, s.price, amountOf(s)); }
    else numbersIn(s.text).forEach(n => set.push(n));
  });
  const t = totals(doc); set.push(t.tons, t.yuan);
  return set;
}
function checkNumbers(doc, text) {
  const src = sourceNumbers(doc);
  return numbersIn(text).filter(n => !src.some(x => Math.abs(x - n) < 1e-9));
}

// 指令：「单价改 4,280.00」「吨数改 6.500」→ 行段；其余当作文字改写
function parseCmd(cmd) {
  const m = /(吨数|单价)\s*改\s*(?:成|为)?\s*([\d,]+(?:\.\d+)?)/.exec(String(cmd || ''));
  if (m) return { field: m[1] === '吨数' ? 'tons' : 'price', value: num(m[2]) };
  return null;
}
// 涉钱数：动吨数／单价／金额，或指令里带元、金额
function isMoney(seg, cmd) {
  if (parseCmd(cmd)) return true;
  return /金额|元|单价|价格|钱/.test(String(cmd || '')) && seg.kind === 'row';
}

// 就地改一段：只改 segId，其余各段逐字不变。
// 回 { ok, doc, changed, checked }：行段按指令改并重算金额；文字段用 newText 替换，其中的数字逐个对来源
function edit(doc, segId, cmd, newText, at) {
  const seg = doc.segs.find(s => s.id === segId);
  if (!seg) return { ok: false, msg: '没有这一段' };
  const before = clone(doc.segs);
  let label;
  if (seg.kind === 'row') {
    const c = parseCmd(cmd);
    if (!c) return { ok: false, msg: '这一行请说改哪一项：吨数或单价' };
    if (!(c.value > 0)) return { ok: false, msg: '数不对' };
    seg[c.field] = c.field === 'tons' ? r3(c.value) : r2(c.value);
    label = seg.name + (c.field === 'tons' ? ' 吨数' : ' 单价');
  } else {
    const t = String(newText == null ? '' : newText);
    const bad = checkNumbers(doc, t);
    if (bad.length) { doc.segs = before; return { ok: false, msg: '数字对不上来源', bad }; }
    seg.text = t; label = (seg.name || '说明') + '段改写';
  }
  push(doc, label, at);
  return { ok: true, doc, changed: [segId], checked: true };
}

// 版本：上一版／回到某版（回到＝以那版内容再留一版，历史不丢）
function back(doc, at) { return doc.cur > 1 ? restore(doc, doc.cur - 1, at) : { ok: false, msg: '已是首版' }; }
function restore(doc, v, at) {
  const t = doc.vers[v - 1];
  if (!t) return { ok: false, msg: '没有这一版' };
  doc.segs = clone(t.segs);
  push(doc, '回到 V' + v, at);
  return { ok: true, doc };
}
// 版本变动的段（与上一版比）
function diffSegs(doc) {
  if (doc.cur < 2) return [];
  const a = doc.vers[doc.cur - 2].segs, b = doc.vers[doc.cur - 1].segs;
  return b.filter((s, i) => JSON.stringify(s) !== JSON.stringify(a[i])).map(s => s.id);
}

// 批注：先留不改，一起发
function annotate(list, doc, segId, cmd) {
  const seg = doc.segs.find(s => s.id === segId);
  if (!seg) return list;
  return list.concat([{ n: list.length + 1, segId, cmd: String(cmd), money: isMoney(seg, cmd) }]);
}
// 一起发：仅文字的条落下；涉钱数的条不落，进待确认。回 { applied, pending }
function sendAll(doc, list, rewrite, at) {
  const applied = [], pending = [];
  list.forEach(a => {
    if (a.money) { pending.push(a); return; }
    const seg = doc.segs.find(s => s.id === a.segId);
    const nt = typeof rewrite === 'function' ? rewrite(seg, a.cmd) : null;
    if (seg && seg.kind === 'text' && nt != null) { const r = edit(doc, a.segId, a.cmd, nt, at); if (r.ok) { applied.push(a); return; } }
    pending.push(a);
  });
  return { applied, pending };
}
// 确认钱数：逐条按指令改行段
function confirmMoney(doc, pending, at) {
  let n = 0;
  pending.forEach(a => { const r = edit(doc, a.segId, a.cmd, null, at); if (r.ok) n++; });
  return n;
}

// 旁问：逻辑在 utils/aside.js（主包页同用）
const aside = require('./aside.js').aside;

module.exports = { make, edit, back, restore, diffSegs, annotate, sendAll, confirmMoney, aside, checkNumbers, parseCmd, isMoney, totals, amountOf, money, curVer };
