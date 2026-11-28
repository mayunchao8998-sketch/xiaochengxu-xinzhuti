// -*- coding: utf-8 -*-
// 问088 L229：评测用例文件只许改状态、只许新增。已有题的题目、提问人、期望、桩子，一个字都不许动；也不许删题。
//   指纹文件 aieval/用例冻结指纹.json 记每道题（去掉 status、statusNote 两个状态字段）的 sha256。
//   命令行：node aieval/tools/freeze.js 检查；node aieval/tools/freeze.js --seal 只往指纹里追加新题（不改旧指纹、不删）。
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const FILES = ['cases.json', 'heldout/cases.json'];
const FP = path.join(ROOT, '用例冻结指纹.json');
const STATE = ['status', 'statusNote'];
// 问1081-38-25～：审核裁定改期望的题，只认「改判记录」里 from＝封存指纹、to＝现在指纹的逐条（记录写明裁定号、依据、改前改后期望原文）；其余照旧一字不许动
const RUL = path.join(ROOT, '用例改判记录.json');
const rulings = () => { try { return JSON.parse(fs.readFileSync(RUL, 'utf8')); } catch (e) { return []; } };
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const sha = c => { const o = Object.assign({}, c); STATE.forEach(k => delete o[k]); return crypto.createHash('sha256').update(canon(o), 'utf8').digest('hex').slice(0, 16); };
function load(files, root) { const m = {}; (files || FILES).forEach(f => { JSON.parse(fs.readFileSync(path.join(root || ROOT, f), 'utf8')).forEach(c => { m[f + '#' + c.id] = sha(c); }); }); return m; }
// 返回 {改了:[], 删了:[], 新增:[]}；改了、删了算违规
function check(cur, base, rl) {
  const r = { 改了: [], 删了: [], 新增: [], 改判: [] };
  Object.keys(base).forEach(k => { if (!(k in cur)) r.删了.push(k); else if (cur[k] !== base[k]) { if ((rl || []).some(x => x && x.key === k && x.from === base[k] && x.to === cur[k] && x.ruling && x.before && x.after)) r.改判.push(k); else r.改了.push(k); } });
  Object.keys(cur).forEach(k => { if (!(k in base)) r.新增.push(k); });
  return r;
}
module.exports = { sha, load, check, FP, FILES, RUL, rulings };
if (require.main === module) {
  const cur = load();
  if (process.argv.includes('--seal')) {
    const base = fs.existsSync(FP) ? JSON.parse(fs.readFileSync(FP, 'utf8')) : {};
    const r = check(cur, base, rulings());
    if (r.改了.length || r.删了.length) { console.log('拒绝封存：已有题被改或被删 ' + r.改了.concat(r.删了).join('、')); process.exit(1); }
    fs.writeFileSync(FP, JSON.stringify(Object.assign({}, base, Object.fromEntries(r.新增.map(k => [k, cur[k]]))), null, 1) + '\n');
    console.log('封存：新增 ' + r.新增.length + ' 题，共 ' + (Object.keys(base).length + r.新增.length) + ' 题'); process.exit(0);
  }
  const r = check(cur, JSON.parse(fs.readFileSync(FP, 'utf8')), rulings());
  console.log('用例冻结检查：有改判记录的 ' + r.改判.length + '，改了 ' + r.改了.length + '，删了 ' + r.删了.length + '，新增未封存 ' + r.新增.length);
  r.改了.forEach(k => console.log('  被改 ' + k)); r.删了.forEach(k => console.log('  被删 ' + k));
  process.exit(r.改了.length || r.删了.length ? 1 : 0);
}
