// r2scan · 2026-10-04 R2（任务书 §3.4 数据模型与状态迁移）：云函数写库点静态扫描（不依赖第三方解析器）。
//   d750（状态迁移图一致性）和 gen_r2_dict.js（全局字段字典）共用。
//   做法：先把注释、字符串、正则、模板字面量的内容抹成占位（长度不变），再按括号配对：
//     .collection(X) → 链上 .doc/.where… → .add/.update/.set/.remove({ data: EXPR })
//   EXPR 展开：对象字面量取顶层键；展开 ...spread、Object.assign、withRev/oidDeep/stripUndef 等包装；
//   标识符就在所在函数体里找 const/let 初值、v.key = …、Object.assign(v, {...})。展不开的记 dynamic，如实列出，不猜。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

// ---------- 抹内容 ----------
function mask(src) {
  const out = src.split('');
  const n = src.length;
  let i = 0, lastSig = '';   // lastSig：上一个有意义字符（判断 / 是除号还是正则）
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  const fillx = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = 'x'; };
  const tplStack = [];   // 模板 ${ } 嵌套：记进入时的花括号深度
  let depth = 0;
  function readTemplate(start) {   // start 指向 ` 后第一个字符；返回 { end, inExpr }
    let k = start;
    while (k < n) {
      const c = src[k];
      if (c === '\\') { k += 2; continue; }
      if (c === '`') { fillx(start, k); return { end: k + 1, expr: false }; }
      if (c === '$' && src[k + 1] === '{') { fillx(start, k); return { end: k + 2, expr: true }; }
      k++;
    }
    fillx(start, n); return { end: n, expr: false };
  }
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? n : e; blank(i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (c === '"' || c === "'") {
      let k = i + 1; while (k < n && src[k] !== c && src[k] !== '\n') { if (src[k] === '\\') k++; k++; }
      fillx(i + 1, k); i = k + 1; lastSig = 'a'; continue;
    }
    if (c === '`') { const r = readTemplate(i + 1); i = r.end; if (r.expr) { tplStack.push(depth); depth++; } lastSig = 'a'; continue; }
    if (c === '/') {
      // 正则：前一个有意义字符是运算符 / 开括号 / 逗号 / 关键字结尾
      const reOk = !lastSig || /[(,=:\[!&|?{};+\-*%<>~^]/.test(lastSig) || lastSig === 'kw';
      if (reOk) {
        let k = i + 1, inCls = false;
        while (k < n && src[k] !== '\n') { const ch = src[k]; if (ch === '\\') { k += 2; continue; } if (ch === '[') inCls = true; else if (ch === ']') inCls = false; else if (ch === '/' && !inCls) break; k++; }
        if (src[k] === '/') { fillx(i + 1, k); k++; while (/[a-z]/.test(src[k] || '')) k++; i = k; lastSig = 'a'; continue; }
      }
    }
    if (c === '{') depth++;
    if (c === '}') {
      depth--;
      if (tplStack.length && tplStack[tplStack.length - 1] === depth) {   // 回到模板里
        tplStack.pop(); out[i] = ' ';
        const r = readTemplate(i + 1); i = r.end; if (r.expr) { tplStack.push(depth); depth++; } lastSig = 'a'; continue;
      }
    }
    if (!/\s/.test(c)) {
      if (/[A-Za-z0-9_$]/.test(c)) {
        let k = i; while (k < n && /[A-Za-z0-9_$]/.test(src[k])) k++;
        const w = src.slice(i, k); lastSig = /^(return|typeof|in|of|case|do|else|void|delete|throw|new|instanceof)$/.test(w) ? 'kw' : 'a'; i = k; continue;
      }
      lastSig = c;
    }
    i++;
  }
  return out.join('');
}

const OPEN = { '(': ')', '[': ']', '{': '}' };
function matchClose(m, i) {   // m[i] 是开括号，返回配对闭括号下标
  const st = [];
  for (let k = i; k < m.length; k++) {
    const c = m[k];
    if (OPEN[c]) st.push(OPEN[c]);
    else if (c === ')' || c === ']' || c === '}') { if (st.pop() !== c) return -1; if (!st.length) return k; }
  }
  return -1;
}
// 顶层按逗号切（m 是抹过的，s 是原文，[a,b) 区间）
function splitTop(m, a, b) {
  const parts = []; let st = 0, from = a;
  for (let k = a; k < b; k++) {
    const c = m[k];
    if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') st--;
    else if (c === ',' && st === 0) { parts.push([from, k]); from = k + 1; }
  }
  if (b > from) parts.push([from, b]);
  return parts.map(([x, y]) => { while (x < y && /\s/.test(m[x])) x++; while (y > x && /\s/.test(m[y - 1])) y--; return [x, y]; }).filter(([x, y]) => y > x);
}
function lineOf(src, i) { let n = 1; for (let k = 0; k < i; k++) if (src.charCodeAt(k) === 10) n++; return n; }

// ---------- 函数区间 ----------
function functions(m) {
  const res = [];
  const re = /(?:function\s*\*?\s*([A-Za-z0-9_$]+)?\s*\(|([A-Za-z0-9_$]+)\s*[:=]\s*(?:async\s+)?function\s*\*?\s*[A-Za-z0-9_$]*\s*\(|([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\(?[A-Za-z0-9_$,\s]*\)?\s*=>\s*\{)/g;
  let x;
  while ((x = re.exec(m))) {
    const name = x[1] || x[2] || x[3] || '';
    let k = x.index + x[0].length;
    let bodyStart;
    if (m[k - 1] === '{') bodyStart = k - 1;
    else { const pc = matchClose(m, k - 1); if (pc < 0) continue; bodyStart = m.indexOf('{', pc); if (bodyStart < 0) continue; if (!/^\s*\{/.test(m.slice(pc + 1, bodyStart + 1))) continue; }
    const end = matchClose(m, bodyStart);
    if (end < 0) continue;
    res.push({ name, start: x.index, body: bodyStart, end });
  }
  return res;
}
function enclosing(fns, pos) {   // 最内层有名字的函数
  let best = null;
  for (const f of fns) if (f.body <= pos && pos <= f.end && f.name && (!best || f.body > best.body)) best = f;
  return best;
}
function innermostAny(fns, pos) {
  let best = null;
  for (const f of fns) if (f.body <= pos && pos <= f.end && (!best || f.body > best.body)) best = f;
  return best;
}

// ---------- 常量 ----------
function constants(src, m) {
  const c = {};
  const re = /\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*(['"])/g; let x;
  while ((x = re.exec(m))) { const q = x.index + x[0].length; const e = m.indexOf(x[2], q); if (e > 0) c[x[1]] = src.slice(q, e); }
  return c;
}
const GLOBAL_CONST = {
  'COL.jobs': 'unit_stock_jobs', 'COL.ledger': 'unit_stock_ledger', 'COL.bal': 'unit_stock_bal', 'COL.fixes': 'unit_stock_fixes', 'COL.diffs': 'unit_stock_diffs',
  'UCW.COLL': 'uc_week_snap', 'WREPORT.COLL': 'weekly_report_snap', ALARM_COL: 'field_registry_alarms'
};

// ---------- 值展开 ----------
const WRAP = /^(newRev|withKeys|stamp|withRev|oidDeep|stripUndef|sanitize|clean|noUndef|withAudit|stampDoc|_stripUndef)$/;
function keysOfExpr(ctx, a, b, seen) {
  const { src, m } = ctx;
  seen = seen || new Set();
  while (a < b && /\s/.test(m[a])) a++;
  while (b > a && /\s/.test(m[b - 1])) b--;
  const t = m.slice(a, b);
  const out = { keys: [], dyn: [], status: [] };
  const merge = r => { out.keys.push(...r.keys); out.dyn.push(...r.dyn); out.status.push(...r.status); };
  if (!t) return out;
  if (m[a] === '{' && matchClose(m, a) === b - 1) {
    for (const [x, y] of splitTop(m, a + 1, b - 1)) {
      const seg = m.slice(x, y);
      if (seg.startsWith('...')) { merge(keysOfExpr(ctx, x + 3, y, seen)); continue; }
      let km = /^(?:([A-Za-z_$][A-Za-z0-9_$]*)|(['"])(x*)\2|\[)/.exec(seg);
      if (!km) continue;
      let key, after;
      if (km[1]) { key = km[1]; after = x + km[1].length; }
      else if (km[2]) { key = src.slice(x + 1, x + 1 + km[3].length); after = x + km[0].length; }
      else { const cb = matchClose(m, x); out.dyn.push('[' + src.slice(x + 1, cb).trim() + ']'); continue; }
      const rest = m.slice(after, y);
      const colon = /^\s*:/.exec(rest);
      if (!colon && /^\s*\(/.test(rest)) continue;   // 方法
      out.keys.push(key);
      if (key === 'status') {
        const va = colon ? after + colon[0].length : x, vb = colon ? y : y;
        out.status.push(statusVal(ctx, va, vb, colon ? null : key));
      }
    }
    return out;
  }
  // 三元 / 或：顶层 ? : || 两边都算
  { let st = 0, q = -1, col = -1, or = -1;
    for (let k = a; k < b; k++) { const c = m[k]; if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') st--;
      else if (!st && c === '?' && m[k + 1] !== '.' && m[k + 1] !== '?' && q < 0) q = k; else if (!st && c === ':' && q >= 0 && col < 0) col = k;
      else if (!st && c === '|' && m[k + 1] === '|' && or < 0 && q < 0) or = k; }
    if (q > 0 && col > q) { merge(keysOfExpr(ctx, q + 1, col, seen)); merge(keysOfExpr(ctx, col + 1, b, seen)); return out; }
    if (or > 0) { merge(keysOfExpr(ctx, a, or, seen)); merge(keysOfExpr(ctx, or + 2, b, seen)); return out; }
  }
  if (m[a] === '(' && matchClose(m, a) === b - 1) return keysOfExpr(ctx, a + 1, b - 1, seen);
  // 包装调用
  let cm = /^([A-Za-z_$][A-Za-z0-9_$.]*)\s*\(/.exec(t);
  if (cm && matchClose(m, a + cm[0].length - 1) === b - 1) {
    const fn = cm[1], args = splitTop(m, a + cm[0].length, b - 1);
    if (fn === 'Object.assign') { args.forEach(([x, y]) => merge(keysOfExpr(ctx, x, y, seen))); return out; }
    if (WRAP.test(fn) && args.length) { merge(keysOfExpr(ctx, args[0][0], args[0][1], seen)); return out; }
    if (fn === 'pick' && args.length >= 2) { out.dyn.push('pick(' + src.slice(args[1][0], args[1][1]) + ')'); return out; }
    out.dyn.push(src.slice(a, b).slice(0, 80)); return out;
  }
  // 标识符
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(t)) {
    if (seen.has(t + '@' + a)) return out; seen.add(t + '@' + a);
    const fn = innermostAny(ctx.fns, a);
    const fa = fn ? fn.body : 0, fb = fn ? fn.end : m.length;
    const body = m.slice(fa, fb);
    let found = false;
    const dre = new RegExp('(?:const|let|var)\\s+' + t.replace(/\$/g, '\\$') + '\\s*=\\s*', 'g'); let x;
    while ((x = dre.exec(body))) {
      const vs = fa + x.index + x[0].length; let ve = vs;
      // 初值到语句结尾（顶层 ; 或换行后的顶层）
      let st = 0; for (ve = vs; ve < fb; ve++) { const c = m[ve]; if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') { if (st === 0) break; st--; } else if ((c === ';' || c === ',') && st === 0) break; }
      merge(keysOfExpr(ctx, vs, ve, seen)); found = true;
    }
    const are = new RegExp('(?:^|[^.A-Za-z0-9_$])' + t.replace(/\$/g, '\\$') + '\\s*(?:\\.\\s*([A-Za-z_$][A-Za-z0-9_$]*)|\\[\\s*([\'"])(x*)\\2\\s*\\]|\\[([^\\]]*)\\])\\s*=(?!=)', 'g');
    while ((x = are.exec(body))) {
      const p = fa + x.index + x[0].length;
      if (x[1]) {
        out.keys.push(x[1]); found = true;
        if (x[1] === 'status') { let e = p; let st = 0; for (; e < fb; e++) { const c = m[e]; if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') { if (!st) break; st--; } else if ((c === ';' || c === '\n') && !st) break; } out.status.push(statusVal(ctx, p, e)); }
      } else if (x[2] !== undefined) { const ks = fa + x.index + x[0].indexOf(x[2]) + 1; const k = src.slice(ks, ks + x[3].length); out.keys.push(k); found = true; if (k === 'status') { let e = p; let st = 0; for (; e < fb; e++) { const c = m[e]; if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') { if (!st) break; st--; } else if ((c === ';' || c === '\n') && !st) break; } out.status.push(statusVal(ctx, p, e)); } }
      else { out.dyn.push(t + '[' + src.slice(fa + x.index, p).replace(/^[^[]*\[/, '').replace(/\]\s*=$/, '') + ']'); found = true; }
    }
    const ore = new RegExp('Object\\.assign\\(\\s*' + t.replace(/\$/g, '\\$') + '\\s*,', 'g');
    while ((x = ore.exec(body))) {
      const op = fa + x.index + 'Object.assign'.length; const cp = matchClose(m, op);
      splitTop(m, op + 1, cp).slice(1).forEach(([p, q]) => merge(keysOfExpr(ctx, p, q, seen))); found = true;
    }
    if (!found) out.dyn.push('param:' + t);
    return out;
  }
  out.dyn.push(src.slice(a, b).slice(0, 80));
  return out;
}
function statusVal(ctx, a, b, shorthand) {
  const { src, m } = ctx;
  if (shorthand) return { lits: [], expr: shorthand, at: a };
  const lits = []; const re = /(['"])(x*)\1/g; let x;
  const seg = m.slice(a, b);
  while ((x = re.exec(seg))) lits.push(src.slice(a + x.index + 1, a + x.index + 1 + x[2].length));
  const expr = src.slice(a, b).trim();
  return { lits: [...new Set(lits)], expr: expr.slice(0, 160), at: a };
}

// ---------- 链上的 where 前置状态 ----------
function chainFrom(ctx, a, b) {   // 在 .where(...) 的参数里找 status 条件
  const { src, m } = ctx;
  const seg = m.slice(a, b);
  const k = /\bstatus\s*:/.exec(seg);
  if (!k) return null;
  let p = a + k.index + k[0].length, st = 0, e = p;
  for (; e < b; e++) { const c = m[e]; if (OPEN[c]) st++; else if (c === ')' || c === ']' || c === '}') { if (!st) break; st--; } else if (c === ',' && !st) break; }
  return statusVal(ctx, p, e);
}

// ---------- 扫一个文件 ----------
function scanFile(rel) {
  const file = path.join(ROOT, rel);
  const src = fs.readFileSync(file, 'utf8');
  const m = mask(src);
  const fns = functions(m);
  const consts = Object.assign({}, constants(src, m));
  const ctx = { src, m, fns, rel };
  const writes = [];
  const re = /\.collection\s*\(/g; let x;
  while ((x = re.exec(m))) {
    const op = x.index + x[0].length - 1, cp = matchClose(m, op);
    if (cp < 0) continue;
    const argRaw = src.slice(op + 1, cp).trim();
    let coll = null;
    const lit = /^(['"])([^'"]+)\1$/.exec(argRaw);
    if (lit) coll = lit[2]; else if (consts[argRaw]) coll = consts[argRaw]; else if (GLOBAL_CONST[argRaw]) coll = GLOBAL_CONST[argRaw];
    // 链
    let k = cp + 1; const chain = []; let from = null;
    for (;;) {
      const mm = /^\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/.exec(m.slice(k, k + 200));
      if (!mm) break;
      const po = k + mm[0].length - 1, pc = matchClose(m, po); if (pc < 0) break;
      chain.push({ name: mm[1], a: po + 1, b: pc });
      if (mm[1] === 'where') from = chainFrom(ctx, po + 1, pc) || from;
      k = pc + 1;
    }
    const w = chain.find(c => /^(add|update|set|remove)$/.test(c.name));
    if (!w) continue;
    const fn = enclosing(fns, x.index);
    const rec = { file: rel, line: lineOf(src, x.index), coll, collExpr: argRaw, method: w.name, fn: fn ? fn.name : '', keys: [], dyn: [], status: [], from, docId: null };
    const dc = chain.find(c => c.name === 'doc'); if (dc) rec.docId = src.slice(dc.a, dc.b).trim().slice(0, 60);
    if (w.name !== 'remove') {
      // 参数 { data: EXPR }
      const args = splitTop(m, w.a, w.b);
      if (args.length && m[args[0][0]] === '{') {
        for (const [p, q] of splitTop(m, args[0][0] + 1, args[0][1] - 1)) {
          const dm = /^data\s*:/.exec(m.slice(p, q));
          if (dm) { const r = keysOfExpr(ctx, p + dm[0].length, q); rec.keys = r.keys; rec.dyn = r.dyn; rec.status = r.status; }
          else if (/^data$/.test(m.slice(p, q).trim())) { const r = keysOfExpr(ctx, p, q); rec.keys = r.keys; rec.dyn = r.dyn; rec.status = r.status; }
        }
      } else if (args.length) { const r = keysOfExpr(ctx, args[0][0], args[0][1]); rec.dyn.push('arg:' + src.slice(args[0][0], args[0][1]).slice(0, 40)); rec.keys = r.keys.length ? [] : []; }
    }
    rec.keys = [...new Set(rec.keys)];
    writes.push(rec);
  }
  return { src, m, fns, writes, ctx };
}

// ---------- 动作分发：函数名 → action（含间接调用，深度 6） ----------
function dispatch(rel) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const m = mask(src);
  const fns = functions(m);
  const direct = {};   // fnName → Set(action)
  // case 'a': case 'b': return await actX(  ／  action === 'a' … actX(
  const lines = src.split('\n');
  let pendingCases = [];
  lines.forEach(l => {
    const cs = l.match(/case '([A-Za-z0-9_]+)':/g);
    const calls = (l.replace(/\/\/.*$/, '').match(/\b(act[A-Z][A-Za-z0-9_]*|[a-z][A-Za-z0-9_]*Act)\s*\(/g) || []).map(s => s.replace(/\s*\($/, ''));
    if (cs) pendingCases.push(...cs.map(s => s.slice(6, -2)));
    const eq = (l.match(/action === '([A-Za-z0-9_]+)'/g) || []).map(s => s.slice(12, -1));
    const acts = pendingCases.concat(eq);
    if (acts.length && calls.length) { calls.forEach(f => { (direct[f] = direct[f] || new Set()); acts.forEach(a => direct[f].add(a)); }); pendingCases = []; }
    else if (cs && /return|break/.test(l.replace(/case '[^']*':/g, ''))) pendingCases = [];
  });
  // 调用图：callee → callers
  const names = new Set(fns.map(f => f.name).filter(Boolean));
  const callers = {};
  fns.forEach(f => {
    if (!f.name) return;
    const body = m.slice(f.body, f.end);
    const re = /\b([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g; let x;
    while ((x = re.exec(body))) if (names.has(x[1]) && x[1] !== f.name) (callers[x[1]] = callers[x[1]] || new Set()).add(f.name);
  });
  function actionsOf(fn) {
    const res = new Set(); const seen = new Set(); const q = [[fn, 0]];
    while (q.length) {
      const [f, d] = q.shift(); if (seen.has(f)) continue; seen.add(f);
      if (direct[f]) direct[f].forEach(a => res.add(a));
      if (d < 6 && callers[f]) callers[f].forEach(c => q.push([c, d + 1]));
    }
    return [...res].sort();
  }
  return { direct, callers, actionsOf };
}

function listFiles() {
  const out = [];
  const base = path.join(ROOT, 'cloudfunctions');
  for (const d of fs.readdirSync(base)) {
    if (d.startsWith('_') || d.startsWith('.')) continue;
    const dir = path.join(base, d); if (!fs.statSync(dir).isDirectory()) continue;
    (function walk(p) {
      for (const f of fs.readdirSync(p)) {
        if (f === 'node_modules' || f.startsWith('.')) continue;
        const q = path.join(p, f);
        if (fs.statSync(q).isDirectory()) walk(q); else if (f.endsWith('.js')) out.push(path.relative(ROOT, q));
      }
    })(dir);
  }
  return out.sort();
}

module.exports = { mask, matchClose, splitTop, functions, scanFile, dispatch, listFiles, lineOf, ROOT };
