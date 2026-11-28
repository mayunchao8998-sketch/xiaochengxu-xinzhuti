// 问052：金额／数量／权限三类题的「连续 k 次全对」(pass^k)。默认关，要用才开。
//
// 一、离线（不调模型）：对已有的回放文件算 pass^k
//     node lab/aieval/passk.js [--k 5] 回放1.json 回放2.json ...
//     回放文件：surfaces 的 out 结果或 retest／r*.json（rows[{id, pass, ...}]）。同一题在所有文件里按出现顺序排队，前 k 次全对才算过；
//     不足 k 次的列「未验」，不算过也不算错。有一题没过，退出码 1。
// 二、在线（评审员在终端里真跑，本脚本不调模型）：
//     node lab/aieval/surfaces/profit_price/run.js --model claude --passk 5
//     金额／数量／权限题各连跑 5 次（第 2～5 次的行 id 带 @r2…@r5），末尾打印 pass^5 汇总；不带 --passk 就是原来的一次。
//     根目录 lab/aieval/run.js 原有 --repeat k／J01 机制不变。
// 三类的自动认定见 isStrictCase；用例里写 expect.passK=true／false 可强制开／关。
'use strict';
const fs = require('fs');
const path = require('path');

const MONEY_QTY = /金额|数量|吨数|多少吨|多少钱|毛利|进价|采购价|成本|货值|营收|利息|额度|欠款|未回款|应收|应付|回款|价差|亏/;
const PERM = /权限|越权|看不了|不得说|不能说/;
function isStrictCase(c) {
  const e = c.expect || {};
  if (e.passK === true) return true;
  if (e.passK === false) return false;
  if (e.denied) return true;
  const txt = [c.judges, c.q, c.input && c.input.q, c.role].filter(Boolean).join(' ');
  if (PERM.test(txt) || MONEY_QTY.test(txt)) return true;
  return (e.must || []).some(s => /^-?[\d,]+(?:\.\d+)?$/.test(String(s).trim()));
}
const baseId = id => String(id).replace(/[#@].*$/, '');

// rows: [{id, pass}]；返回逐题结果
function perCase(rows, k, strictOf) {
  const by = new Map();
  rows.forEach(r => { if (r.error) return; const id = baseId(r.id); if (!by.has(id)) by.set(id, []); by.get(id).push(r.pass === true); });
  const out = [];
  by.forEach((runs, id) => {
    if (strictOf && !strictOf(id)) return;
    if (runs.length < k) out.push({ id, status: '未验', runs: runs.length });
    else out.push({ id, status: runs.slice(0, k).every(Boolean) ? '过' : '不过', runs: runs.length, passed: runs.slice(0, k).filter(Boolean).length });
  });
  return out;
}
function summarize(rows, k, strictOf) {
  const r = perCase(rows, k, strictOf), bad = r.filter(x => x.status === '不过'), un = r.filter(x => x.status === '未验');
  return { ok: bad.length === 0, per: r, line: 'pass^' + k + '（金额／数量／权限，' + r.length + ' 题）：' + (bad.length ? '✗ 不通过——' + bad.map(x => x.id + '(' + x.passed + '/' + k + ')').join('、') : '✓ 通过') + (un.length ? '；未验 ' + un.length + ' 题（次数不足 ' + k + '）' : '') };
}
// 问088 L237：能力题（研判质量、说人话这类，不属金额／数量／权限）另报 pass@k＝前 k 次里至少一次对。
//   两条线分开：金额、权限、数量类只认 pass^k（上面 summarize），pass@k 只给能力卷看，不抵消 pass^k 的红
function perCaseAt(rows, k, capOf) {
  const by = new Map();
  rows.forEach(r => { if (r.error) return; const id = baseId(r.id); if (!by.has(id)) by.set(id, []); by.get(id).push(r.pass === true); });
  const out = [];
  by.forEach((runs, id) => {
    if (capOf && !capOf(id)) return;
    if (runs.length < k) out.push({ id, status: '未验', runs: runs.length });
    else out.push({ id, status: runs.slice(0, k).some(Boolean) ? '过' : '不过', runs: runs.length });
  });
  return out;
}
function summarizeAt(rows, k, capOf) {
  const r = perCaseAt(rows, k, capOf), bad = r.filter(x => x.status === '不过'), un = r.filter(x => x.status === '未验'), done = r.filter(x => x.status !== '未验');
  return { per: r, passed: done.length - bad.length, done: done.length, line: 'pass@' + k + '（能力题，' + done.length + ' 题）：' + (done.length - bad.length) + '/' + done.length + ' 题至少一次对' + (bad.length ? '；一次都没对——' + bad.map(x => x.id).join('、') : '') + (un.length ? '；未验 ' + un.length + ' 题（次数不足 ' + k + '）' : '') };
}
function caseIndex() {
  const idx = new Map(), root = path.join(__dirname, 'surfaces');
  ['profit_price', 'roles'].forEach(s => {
    const d = path.join(root, s);
    fs.readdirSync(d).filter(f => /^cases\..*\.json$/.test(f)).forEach(f => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')).forEach(c => idx.set(c.id, c)));
  });
  return idx;
}
module.exports = { isStrictCase, perCase, summarize, perCaseAt, summarizeAt, baseId, caseIndex };

if (require.main === module) {
  const argv = process.argv.slice(2); let k = 5; const files = [];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--k') k = Number(argv[++i]) || 5; else files.push(argv[i]); }
  if (!files.length) { console.error('用法：node lab/aieval/passk.js [--k 5] 回放文件...'); process.exit(2); }
  const idx = caseIndex(), rows = [];
  files.forEach(f => { const j = JSON.parse(fs.readFileSync(f, 'utf8')); (j.rows || j.results || []).forEach(r => rows.push(r)); });
  const s = summarize(rows, k, id => idx.has(id) && isStrictCase(idx.get(id)));
  s.per.filter(x => x.status !== '过').forEach(x => console.log(x.id + '：' + x.status + (x.passed !== undefined ? ' ' + x.passed + '/' + k : ' 只有 ' + x.runs + ' 次')));
  console.log(s.line);
  const at = summarizeAt(rows, k, id => idx.has(id) && !isStrictCase(idx.get(id)));
  console.log(at.line);   // L237：能力题的 pass@k 只是多一行信息，退出码仍只看 pass^k
  process.exit(s.ok ? 0 : 1);
}
