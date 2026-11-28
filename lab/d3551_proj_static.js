// d3551 · 2026-10-23 问092-18：proj.js 静态纯度 + index.js 接线
//   s1 去掉注释和字符串后，proj.js 不含 db / cloud / Date.now / new Date / async / await / Math.random / process / console / 闻喜库字样
//   s2 proj.js 只许 require('./custname.js')
//   s3 导出恰为 23 个函数 + 6 张常量表，函数数在 10～30 之间
//   s4 index.js 含 require('./proj.js')，解构名单恰等于 proj 导出，且 index.js 不再自己定义这些名字
//   s5 反证：往 proj.js 文本里注入 Date.now() / db.collection / require('wx-server-sdk')，检查必须报红
// 用法：node lab/d3551_proj_static.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const projSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/proj.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log('  ' + (c ? '✅' : '❌') + ' ' + m); if (!c) bad++; };

// 去掉注释和字符串/模板内容，保留结构（简易扫描器，够 proj.js 用；正则字面量按"前一有效字符"判断）
function strip(src) {
  let out = '', i = 0, prev = '';
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; }
      i++; out += q + q; prev = q; continue;
    }
    if (c === '/' && /[(,=:\[!&|?{};]|^$/.test(prev)) { // 正则字面量
      i++; let inCls = false;
      while (i < src.length) { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '[') inCls = true; else if (src[i] === ']') inCls = false; else if (src[i] === '/' && !inCls) break; i++; }
      i++; while (/[a-z]/.test(src[i] || '')) i++;
      out += '/r/'; prev = '/'; continue;
    }
    out += c; if (!/\s/.test(c)) prev = c; i++;
  }
  return out;
}
const BAN = [[/\bdb\b/, 'db'], [/\bcloud\b/, 'cloud'], [/\bDate\s*\.\s*now\b/, 'Date.now'], [/\bnew\s+Date\b/, 'new Date'], [/\basync\b/, 'async'], [/\bawait\b/, 'await'],
  [/\bMath\s*\.\s*random\b/, 'Math.random'], [/\bprocess\b/, 'process'], [/\bconsole\b/, 'console'], [/\bsetTimeout\b|\bsetInterval\b/, '定时器'], [/\bfs\b/, 'fs']];
function pureProblems(src) {
  const s = strip(src), probs = [];
  BAN.forEach(b => { if (b[0].test(s)) probs.push(b[1]); });
  const rq = []; src.replace(/require\(\s*(['"])([^'"]+)\1\s*\)/g, (m, q, n) => { rq.push(n); return m; });
  if (rq.some(n => n !== './custname.js')) probs.push('require 越界：' + rq.filter(n => n !== './custname.js').join(','));
  if (/wxtask|闻喜/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''))) probs.push('闻喜库字样');
  return probs;
}
const p0 = pureProblems(projSrc);
ok(p0.length === 0, 's1/s2 proj.js 纯度：无 db/cloud/时钟/随机/异步/进程/定时器/fs/闻喜库，require 仅 custname' + (p0.length ? '（问题：' + p0.join('、') + '）' : ''));

const P = require(path.join(ROOT, 'cloudfunctions/api/proj.js'));
const names = Object.keys(P), fns = names.filter(n => typeof P[n] === 'function'), consts = names.filter(n => typeof P[n] !== 'function');
ok(fns.length === 23 && consts.length === 6, 's3 导出 ' + fns.length + ' 个函数 + ' + consts.length + ' 张常量表（应为 23 + 6）');
ok(fns.length >= 10 && fns.length <= 30, 's3 函数数 ' + fns.length + ' 在 10～30');
ok(consts.every(n => /^[A-Z_]+$/.test(n)), 's3 常量表名全大写');
ok(/require\('\.\/proj\.js'\)/.test(idxSrc), 's4 index.js 含 require(\'./proj.js\')');
{
  const m = idxSrc.match(/const\s*\{([^}]+)\}\s*=\s*P\s*;/);
  const got = m ? m[1].split(',').map(s => s.trim()).filter(Boolean).sort() : [];
  ok(JSON.stringify(got) === JSON.stringify(names.slice().sort()), 's4 index.js 解构名单与 proj 导出一致（' + got.length + ' 项）');
  const redef = names.filter(n => new RegExp('(^|\\n)\\s*(function\\s+' + n + '\\s*\\(|(const|let|var)\\s+' + n + '\\s*=)').test(idxSrc));
  ok(!redef.length, 's4 index.js 不再自己定义这些名字' + (redef.length ? '：' + redef.join('、') : ''));
}
// s5 反证
['\nconst __t = Date.now();', '\nconst __d = db.collection("x");', "\nconst __w = require('wx-server-sdk');", '\nasync function __a() { await 1; }', '\nconst __c = cloud.callFunction;'].forEach(inj => {
  ok(pureProblems(projSrc + inj).length > 0, 's5 反证：注入 ' + inj.trim().slice(0, 30) + ' → 检查变红');
});
console.log(bad ? 'd3551 ❌ ' + bad + ' 项不过' : 'd3551 ✅ 全过'); process.exit(bad ? 1 : 0);
