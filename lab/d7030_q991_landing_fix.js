// -*- coding: utf-8 -*-
// d7030 · 问991 落地核三项（作图 11-12 对定稿核 28 项，3 项不一致，照定稿改）：只限 plan 与 add-tool/pg-plan 两份 wxss。
//   ① E7 入口行字与 › 色、S6「＋加一个规格」字色：旧 #4A4F4E（--cel-ink）→ 定稿 #1F5A5C（--cel-11）
//   ② C5 字段标签（.vc-k）色：旧 #63635E（--sand-11）→ 定稿 #6E6E73（--v2g）；数格标签 .numunit 同为 --v2g（本来就是，钉住）
//   ③ S1 规格卡 .cbrow：底白透明度 .40→.72，圆角 24rpx→32rpx；内边距 24 32、描边 1rpx、卡距 24 不动
//   另钉：全站令牌（app.wxss 的 --cel-ink／--cel-11／--sand-11）值不动，改动只用页内选择器覆盖。
//   每项附反证：把改动撤掉（回到旧值）即红，崩溃不算红。静态解析，不起渲染。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const FILES = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 锚点容忍空白差异（wxss 已压紧），属性名、数值、选择器一字不放宽；找不到＝崩溃，不算红
const tolRe = a => new RegExp(a.trim().split(/(\s+|[{};:,])/).filter(x => x !== '' && !/^\s+$/.test(x)).map(x => /^[{};:,]$/.test(x) ? '\\s*\\' + x + '\\s*' : x.replace(/[.*+?^${}()|[\]\\!]/g, '\\$&')).join('\\s*'));
const trep = (s, a, b) => { const re = tolRe(a); if (!re.test(s)) throw new Error('反证定位失败：' + a); return s.replace(re, () => b); };
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const norm = s => s.replace(/\s+/g, ' ').trim();
// 合并 css 里选择器完全等于 sel 的全部规则（后者覆盖前者；!important 去掉后比较值）
function rule(css, sel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const d = {}; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    if (!norm(m[1]).split(',').map(norm).includes(sel)) continue;
    m[2].split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) d[norm(x.slice(0, i))] = norm(x.slice(i + 1).replace('!important', '')); });
  }
  return d;
}
const tok = (app, name) => { const m = new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})', 'i').exec(app); return m ? m[1].toUpperCase() : null; };
function resolve(v, css, app) { // var(--x) → 十六进制（先找页内 .v2 声明，再找 app.wxss）
  const m = /^var\(--([\w-]+)\)$/.exec(v || ''); if (!m) return (v || '').toUpperCase();
  return (tok(rule(css, '.v2')['--' + m[1]] ? '--' + m[1] + ':' + rule(css, '.v2')['--' + m[1]] : '', m[1]) || tok(app, m[1]));
}
function check(read) {
  const r = []; const app = read('app.wxss');
  r.push(['令牌 --cel-ink #4A4F4E / --cel-11 #1F5A5C / --sand-11 #63635E 全站值不动', tok(app, 'cel-ink') === '#4A4F4E' && tok(app, 'cel-11') === '#1F5A5C' && tok(app, 'sand-11') === '#63635E']);
  for (const f of FILES) {
    const css = read(f); const t = f.split('/').slice(-2)[0];
    r.push([t + ' ① E7 入口行字 .ain 色 #4A4F4E（问1061-02 青底字统一 --cel-ink）', resolve(rule(css, '.v2 .aibtn .ain').color, css, app) === '#4A4F4E']);
    r.push([t + ' ① E7 入口行 › .aia 色 #4A4F4E（问1061-02 青底字统一 --cel-ink）', resolve(rule(css, '.v2 .aibtn .aia').color, css, app) === '#4A4F4E']);
    r.push([t + ' ① S6 ＋加一个规格 .addspec 字色 #1F5A5C', resolve(rule(css, '.v2 .addspec').color, css, app) === '#1F5A5C' && /\.v2 \.addspec\{[^}]*color:var\(--cel-11\) !important/.test(css)]);
    r.push([t + ' ① 现规则 .aibtn .ain／.aia 合并为 var(--cel-ink)（问1044 合并旧 d5080 规则）', /\.v2 \.aibtn \.ain,\.v2 \.aibtn \.aia,\.aibtn \.ain,\.aibtn \.aia\{\s*color:var\(--cel-ink\) !important;?\s*\}/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))]);
    r.push([t + ' ② C5 字段标签 .v2 .vB .vc-k 色 #6E6E73', resolve(rule(css, '.v2 .vB .vc-k').color, css, app) === '#6E6E73']);
    r.push([t + ' ② 数格标签 .v2 .numunit 色 #6E6E73', resolve(rule(css, '.v2 .numunit').color, css, app) === '#6E6E73']);
    const cb = rule(css, '.v2 .cbrow');
    r.push([t + ' ③ S1 规格卡底白 .72', /^rgba\(255,255,255,\.72\)$/.test(cb.background || '')]);
    r.push([t + ' ③ S1 规格卡圆角 32rpx', cb['border-radius'] === '32rpx']);
    r.push([t + ' ③ S1 不动项：内边距 24rpx 32rpx、描边 1rpx、卡距 32rpx（旧 24）', cb.padding === '24rpx 32rpx' && /^1rpx solid/.test(cb.border || '') && cb.margin === '0 0 32rpx']);   // 问991 落地核退回⑤：卡距 24 → 32（旧值 24rpx；块间距按问183，块内 24 不动）
  }
  return r;
}
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
for (const [m, c] of check(real)) ok(c, m);
console.log('\n══ 反证（撤掉改动即红；崩溃不算红）══');
function red(label, read) {
  let res; try { res = check(read); } catch (e) { return ok(false, label + ' → 崩溃（不算红）：' + e.message); }
  ok(res.some(x => !x[1]), label + ' → 转红');
}
for (const f of FILES) {
  const t = f.split('/').slice(-2)[0];
  red(t + ' 入口行字色撤回 --cel-ink', mut(f, s => trep(s, '.v2 .aibtn .ain,.v2 .aibtn .aia,.aibtn .ain,.aibtn .aia{ color:var(--cel-ink) !important; }', '.v2 .aibtn .ain,.v2 .aibtn .aia,.aibtn .ain,.aibtn .aia{ color:var(--cel-11) !important; }')));
  red(t + ' 入口行 › 单独撤回 #4A4F4E', mut(f, s => trep(s, '.v2 .aibtn .ain,.v2 .aibtn .aia,.aibtn .ain,.aibtn .aia{ color:var(--cel-ink) !important; }', '.v2 .aibtn .ain,.aibtn .ain{ color:var(--cel-ink) !important; }\n.v2 .aibtn .aia,.aibtn .aia{ color:#1F5A5C !important; }')));
  red(t + ' 加规格字色撤回（回到 --cel-ink 并入共用规则）', mut(f, s => trep(s, '.v2 .addspec{ color:var(--cel-11) !important; ', '.v2 .addspec{ color:var(--cel-ink) !important; ')));
  red(t + ' C5 标签色撤回 --sand-11', mut(f, s => trep(s, '.v2 .vB .vc-k{ color:var(--v2g); }', '.v2 .vB .vc-k{ color:var(--sand-11); }')));
  red(t + ' 数格标签色改 --sand-11', mut(f, s => trep(s, '.v2 .numunit{ margin:0 0 8rpx !important; color:var(--v2g) !important;', '.v2 .numunit{ margin:0 0 8rpx !important; color:var(--sand-11) !important;')));
  red(t + ' 规格卡底撤回 .40', mut(f, s => trep(s, '.v2 .cbrow{background:rgba(255,255,255,.72) !important;', '.v2 .cbrow{background:rgba(255,255,255,.40) !important;')));
  red(t + ' 规格卡圆角撤回 24rpx', mut(f, s => trep(s, 'border-radius:32rpx !important;}', 'border-radius:24rpx !important;}')));
  red(t + ' 规格卡内边距动了 → 红', mut(f, s => trep(s, 'padding:24rpx 32rpx !important; margin:0 0 32rpx !important;', 'padding:24rpx 24rpx !important; margin:0 0 32rpx !important;')));
}
red('app.wxss 令牌 --cel-ink 被改（全站变量动了）', f => real(f).replace('--cel-ink:#4A4F4E', f === 'app.wxss' ? '--cel-ink:#1F5A5C' : '--cel-ink:#4A4F4E'));
console.log(fail ? '\n❌ d7030 有 ' + fail + ' 处失败' : '\n✅ d7030 全过');
process.exit(fail ? 1 : 0);
