// 示范自检（2026-10-16）：把 Q14 示范库的每一条当一道题，用 grade.js 的 grade（expect 只给 {}，判通用项）判它的标准回答，
// 再加一组示范专用的格式检查（≤300 字、首句规则、行首「1、」不用圈码、权限外不写数）。
//   node shots_check.js [--verbose]
// 新增条全过退出码 0，否则 1；原 15 条不过只报告，不改。
'use strict';
const path = require('path');
const { grade } = require('./grade');
const J = require('../_lib/judge');
const LIB = require(path.join(__dirname, '..', '..', '..', '..', 'cloudfunctions', 'ai', 'guide_shots.json'));
const verbose = process.argv.includes('--verbose');

// 示范专用检查：只加严，不放宽 grade
function extra(e) {
  const t = e['标准回答'], bad = [];
  if (J.textLen(t) > 300) bad.push('全文 ' + J.textLen(t) + ' 字，超 300');
  if (/[①②③④⑤⑥⑦⑧⑨]/.test(t)) bad.push('用了圈码');
  const first = J.firstSentence(t);
  const m = t.split('下一步：');
  if (m.length === 2 && m[1].trim()) {
    const lines = m[1].trim().split('\n').filter(Boolean);
    if (!lines.every((l, i) => l.startsWith((i + 1) + '、'))) bad.push('下一步行首序号不连续或带了别的行');
    if (m[1].trim().indexOf('1、') !== 0) bad.push('下一步没有分行「1、」');   // 新示范必须；原 15 条是旧写法，下面单独标注
  } else bad.push('没有「下一步：」');
  if (/^缺/.test(first) === false && /缺[^，。]{1,30}暂不判断/.test(first)) bad.push('「缺…暂不判断」不在句首');
  if (/^(客户看不了|货值权限|额度权限|他人名下单|其他单位隔开|权限)/.test(e['类型']) && !/^这一项看不了/.test(first)) bad.push('权限外第一句不是「这一项看不了」');
  if (/^这一项看不了/.test(first) && /\d/.test(t.split('下一步：')[0])) bad.push('权限外前文写了数');
  return bad;
}

let fail = 0, oldWarn = 0;
const rows = LIB.map((e, i) => {
  const c = { id: 'shot' + String(i + 1).padStart(2, '0'), expect: {}, input: { q: e['问题'], data: e['工具返回'] }, role: e['岗位'] };
  const g = grade(c, e['标准回答']);
  const fails = g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : ''));
  const ex = extra(e);
  return { i: i + 1, id: c.id, role: e['岗位'], type: e['类型'], pass: g.pass, fails, ex };
});
const part = (label, from, to) => {
  const r = rows.slice(from, to);
  const ok = r.filter(x => x.pass).length;
  console.log(label + '：grade 通用项 ' + ok + '/' + r.length);
  r.forEach(x => { if (!x.pass) { fail++; console.log('  FAIL ' + x.id + ' [' + x.role + '·' + x.type + '] ' + x.fails.join('；')); } else if (verbose) console.log('  ok   ' + x.id + ' [' + x.role + '·' + x.type + ']'); });
  return ok;
};
const okOld = part('原 15 条', 0, 15);
const okNew = part('新增 ' + (rows.length - 15) + ' 条', 15, rows.length);
// 示范专用检查：只对新增条严格；原 15 条只报告
const exNew = rows.slice(15).filter(x => x.ex.length);
const exOld = rows.slice(0, 15).filter(x => x.ex.length);
console.log('示范专用格式检查：新增条不过 ' + exNew.length + ' 条' + (exNew.length ? '' : '（全过）'));
exNew.forEach(x => { fail++; console.log('  FAIL ' + x.id + ' [' + x.role + '·' + x.type + '] ' + x.ex.join('；')); });
if (exOld.length) console.log('原 15 条里按新格式不合的（只报告，不改）：' + exOld.length + ' 条 ' + exOld.map(x => x.id).join(' '));
const total = okOld + okNew;
console.log('合计 grade ' + total + '/' + rows.length + '（新增 ' + okNew + '/' + (rows.length - 15) + '，原 ' + okOld + '/15；原条不过只报告不改）');
process.exit(okNew === rows.length - 15 && !exNew.length ? 0 : 1);
