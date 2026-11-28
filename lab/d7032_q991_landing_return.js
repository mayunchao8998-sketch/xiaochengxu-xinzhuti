// -*- coding: utf-8 -*-
// d7032 · 问991 落地核退回（只限 plan 与 add-tool/pg-plan 两份 wxss／wxml，全局变量一个不改）：
//   ① 带入 .thb、底栏「存草稿」字色 旧 #4A4F4E（--cel-ink）→ #1F5A5C（--cel-11）；其余本来就是 --cel-11 的不碰
//   ② S5 数格数字 .numin 字号 32→34（定稿；无对应令牌，chk_font 另有窄口子只放行本页一处）
//   ③ S7 车合计 .cbsum 内距 8 0 0 → 0 0 8（旧 padding-top 8）
//   ⑤ 块距 24→32，只动点名处：标题→车块（.cbk 上距）、车卡→商品区（.cbgoods 上距）、规格卡之间＋规格卡→加一个规格（.cbrow 下距）、商品区→合计（.addspec 下距）；块内 24（.cbrow 内距 24 32）不动
//   ⑥ 「我的计划」行色回定稿（11-12 作图回执第 3 节取代审核首条的 #14171A／#94979B）：数字 #25272A、次要字 #80848A 不变，本提交不加色规则、只钉住；吨数 3 位并加千分位（1,234.560）
//   ④ 热区在 d7020。每项附反证：撤改即红，崩溃不算红。静态解析。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const FILES = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const norm = s => s.replace(/\s+/g, ' ').trim();
function rule(css, sel) { // 合并同选择器全部规则（后者覆盖前者），去 !important
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const d = {}; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) { if (!norm(m[1]).split(',').map(norm).includes(sel)) continue; m[2].split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) d[norm(x.slice(0, i))] = norm(x.slice(i + 1).replace('!important', '')); }); }
  return d;
}
const tok = (app, name) => { const m = new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})', 'i').exec(app); return m ? m[1].toUpperCase() : null; };
function hex(v, css, app) { // var(--x) → 十六进制：先页内任意规则里的 --x 声明，再 app.wxss
  const m = /^var\(--([\w-]+)\)$/.exec(v || ''); if (!m) return (v || '').toUpperCase();
  const dm = new RegExp('--' + m[1] + ':\\s*(#[0-9A-Fa-f]{6})', 'i').exec(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return dm ? dm[1].toUpperCase() : tok(app, m[1]);
}
// 取 plan/index.js 里 w: 那一行的表达式，用 p.totalWeight 现算
function wFmt(js, x) { const m = /^\s*w: (Number\(p\.totalWeight \|\| 0\)[^\n]*?),\s+\/\/ 问991/m.exec(js); if (!m) return null; return new Function('p', 'return ' + m[1])({ totalWeight: x }); }
function check(read) {
  const r = []; const app = read('app.wxss');
  r.push(['全站令牌不动：--cel-ink #4A4F4E／--cel-11 #1F5A5C', tok(app, 'cel-ink') === '#4A4F4E' && tok(app, 'cel-11') === '#1F5A5C']);
  for (const f of FILES) {
    const css = read(f), t = f.split('/').slice(-2)[0];
    r.push([t + ' ① 带入 .thb 字色 #1F5A5C', hex(rule(css, '.v2 .thb').color, css, app) === '#1F5A5C']);
    r.push([t + ' ① 存草稿 .planbar .pbtn.sub 字色 #1F5A5C', hex(rule(css, '.v2 .planbar .pbtn.sub').color, css, app) === '#1F5A5C']);
    r.push([t + ' ① 存草稿 .planbar .sbtn.sub 字色 #1F5A5C', hex(rule(css, '.v2 .planbar .sbtn.sub').color, css, app) === '#1F5A5C']);
    r.push([t + ' ① 不碰项：省简称 .cbprov-v 仍 --cel-ink（本来不在退回表内）', hex(rule(css, '.v2 .cbprov-v').color, css, app) === '#4A4F4E']);
    r.push([t + ' ② S5 .numin 字号 var(--fs-3)（32rpx，回审核裁：字号 ≤4 种，不开 34 窄口）、加粗 600', rule(css, '.v2 .numin')['font-size'] === 'var(--fs-3)' && rule(css, '.v2 .numin')['font-weight'] === '600']);
    r.push([t + ' ③ S7 .cbsum 内距 0 0 8rpx', rule(css, '.v2 .cbk .cbsum').padding === '0 0 8rpx' && rule(css, '.v2 .cbk.vB .cbsum').padding === '0 0 8rpx']);
    r.push([t + ' ⑤ 标题→车块 .cbk 上距 32rpx', rule(css, '.cbk')['margin-top'] === '32rpx']);
    r.push([t + ' ⑤ 车卡→商品区 .cbgoods 上距 32rpx', rule(css, '.v2 .cbgoods')['margin-top'] === '32rpx']);
    r.push([t + ' ⑤ 规格卡之间／规格卡→加一个规格 .cbrow 下距 32rpx', rule(css, '.v2 .cbrow').margin === '0 0 32rpx']);
    r.push([t + ' ⑤ 商品区→合计 .addspec 下距 32rpx', rule(css, '.v2 .addspec').margin === '0 0 32rpx']);
    r.push([t + ' ⑤ 块内 24 不动：.cbrow 内距 24rpx 32rpx；.cbrow-bot 上距 16rpx', rule(css, '.v2 .cbrow').padding === '24rpx 32rpx' && rule(css, '.v2 .cbrow-bot')['margin-top'] === '16rpx']);
    // 问991-R2：提交审批等主钮、单车选中字 #4A4F4E（--cel-ink）→ #1F5A5C（--cel-11），只加页内覆盖，令牌不动
    for (const sel of ['.v2 .pbtn.main', '.v2 .sbtn', '.v2 .pldb.main', '.v2 .entrow .pbtn.main']) r.push([t + ' R2 ' + sel + ' 字色 #4A4F4E（问1046 青底字深灰）且 !important', hex(rule(css, sel).color, css, app) === '#4A4F4E' && new RegExp(sel.replace(/\./g, '\\.') + '[^{}]*\\{[^}]*color:var\\(--cel-ink\\) !important').test(css)]);
    const num = hex('var(--numink)', css, app), sec = hex('var(--gray2)', css, app), fnt = hex('var(--faint)', css, app);
    r.push([t + ' ⑥ 我的计划行色钉住：--numink #25272A、--gray2／--faint #80848A', num === '#25272A' && sec === '#80848A' && fnt === '#80848A']);
    r.push([t + ' ⑥ 编号 .pname、数字 .pw 走 var(--numink)；「吨」.pu、副行 .pmeta 走 var(--gray2)', rule(css, '.pname').color === 'var(--numink)' && rule(css, '.pw').color === 'var(--numink)' && rule(css, '.pu').color === 'var(--gray2)' && rule(css, '.pmeta').color === 'var(--gray2)']);
    r.push([t + ' ⑥ 不引入 #14171A／#94979B（审核首条色值已被回执取代）', !/#14171A|#94979B/i.test(css)]);
  }
  const w = read('pages/plan/index.wxml');
  const js = read('pages/plan/index.js');
  const cases = [[1234.56, '1,234.560'], [0, '0.000'], [86, '86.000'], [999.9994, '999.999'], [1234567.891, '1,234,567.891'], ['', '0.000']];
  r.push(['⑥ 吨数 3 位加千分位：' + cases.map(c => c[1]).join('／'), cases.every(c => wFmt(js, c[0]) === c[1])]);
  const lg = read('pages/add-tool/logic-plan.js');
  r.push(['⑥ pg-plan 逻辑（生成物）同一写法', wFmt(lg, 1234.56) === '1,234.560']);
  return r;
}
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
for (const [m, c] of check(real)) ok(c, m);
console.log('\n══ 反证（撤掉改动即红；崩溃不算红）══');
function red(label, read) {
  let res; try { res = check(read); } catch (e) { return ok(false, label + ' → 崩溃（不算红）：' + e.message); }
  ok(res.some(x => !x[1]), label + ' → 转红');
}
// 锚点容忍空白差异（wxss 已压紧），属性名、数值、选择器一字不放宽；找不到＝崩溃，不算红
const tolRe = a => new RegExp(a.trim().split(/(\s+|[{};:,])/).filter(x => x !== '' && !/^\s+$/.test(x)).map(x => /^[{};:,]$/.test(x) ? '\\s*\\' + x + '\\s*' : x.replace(/[.*+?^${}()|[\]\\!]/g, '\\$&')).join('\\s*'));
const sw = (a, b) => s => { const re = tolRe(a); if (!re.test(s)) throw new Error('反证锚点不存在：' + a); return s.replace(re, () => b); };
for (const f of FILES) {
  const t = f.split('/').slice(-2)[0];
  red(t + ' 带入字色撤回 --cel-ink', mut(f, sw('.v2 .thb,.v2 .planbar .pbtn.sub,.v2 .planbar .sbtn.sub{ color:var(--cel-11) !important; }', '.v2 .thb,.v2 .planbar .pbtn.sub,.v2 .planbar .sbtn.sub{ color:var(--cel-ink) !important; }')));
  red(t + ' 存草稿单独撤回 #4A4F4E', mut(f, sw('.v2 .thb,.v2 .planbar .pbtn.sub,.v2 .planbar .sbtn.sub{ color:var(--cel-11) !important; }', '.v2 .thb{ color:var(--cel-11) !important; }\n.v2 .planbar .pbtn.sub,.v2 .planbar .sbtn.sub{ color:var(--cel-ink) !important; }')));
  red(t + ' R2 主钮字色改回青字 --cel-11（青底青字）', mut(f, sw('.v2 .pbtn.main,.v2 .sbtn,.v2 .pldb.main,.v2 .entrow .pbtn.main{ color:var(--cel-ink) !important; }', '.v2 .pbtn.main,.v2 .sbtn,.v2 .pldb.main,.v2 .entrow .pbtn.main{ color:var(--cel-11) !important; }')));
  red(t + ' R2 单车选中字单独撤回', mut(f, sw('.v2 .pbtn.main,.v2 .sbtn,.v2 .pldb.main,.v2 .entrow .pbtn.main{ color:var(--cel-ink) !important; }', '.v2 .pbtn.main,.v2 .sbtn,.v2 .pldb.main{ color:var(--cel-ink) !important; }\n.v2 .entrow .pbtn.main{ color:var(--cel-11) !important; }')));
  red(t + ' 数字字号改回字面 34rpx（越档）', mut(f, sw('box-shadow:none !important; font-size:var(--fs-3) !important; font-weight:600', 'box-shadow:none !important; font-size:34rpx !important; font-weight:600')));
  red(t + ' 合计内距撤回 8 0 0', mut(f, sw('.v2 .cbk .cbsum,.v2 .cbk.vB .cbsum{ padding:0 0 8rpx !important;', '.v2 .cbk .cbsum,.v2 .cbk.vB .cbsum{ padding:8rpx 0 0 !important;')));
  red(t + ' 标题→车块撤回 24', mut(f, sw('.cbk{ position:relative; margin-top:32rpx;', '.cbk{ position:relative; margin-top:24rpx;')));
  red(t + ' 车卡→商品区撤回 24', mut(f, sw('.v2 .cbgoods{ margin-top:32rpx !important;', '.v2 .cbgoods{ margin-top:24rpx !important;')));
  red(t + ' 规格卡距撤回 24', mut(f, sw('padding:24rpx 32rpx !important; margin:0 0 32rpx !important; }', 'padding:24rpx 32rpx !important; margin:0 0 24rpx !important; }')));
  red(t + ' 商品区→合计撤回 24', mut(f, sw('text-align:center !important; margin:0 0 32rpx !important; }', 'text-align:center !important; margin:0 0 24rpx !important; }')));
  red(t + ' 块内距被一起改成 32（误伤）', mut(f, sw('padding:24rpx 32rpx !important; margin:0 0 32rpx !important; }', 'padding:32rpx 32rpx !important; margin:0 0 32rpx !important; }')));
}
for (const t of ['plan', 'pg-plan']) {
  const f = t === 'plan' ? 'pages/plan/index.wxss' : 'pages/add-tool/pg-plan/index.wxss';
  red(t + ' 我的计划数字色被改成 #14171A', mut(f, s => s + '\n.pw{ color:#14171A; }\n'));
  red(t + ' 我的计划副行色被改成 #94979B', mut(f, sw('.pmeta{ font-size:var(--fs-1); color:var(--gray2);', '.pmeta{ font-size:var(--fs-1); color:#94979B;')));
  red(t + ' .v2 的 --numink 被改', mut(f, sw('--numink:#25272A;', '--numink:#14171A;')));
}
red('吨数千分位撤掉', mut('pages/plan/index.js', sw(".toFixed(3).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ','),   // 问991", '.toFixed(3),   // 问991')));
red('吨数改 2 位', mut('pages/plan/index.js', sw("Number(p.totalWeight || 0).toFixed(3).replace(", "Number(p.totalWeight || 0).toFixed(2).replace(")));
red('生成物逻辑没跟上（pg-plan）', mut('pages/add-tool/logic-plan.js', sw(".toFixed(3).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ','),   // 问991", '.toFixed(3),   // 问991')));
red('app.wxss 令牌 --cel-11 被改（全局变量动了）', f => real(f).replace('--cel-11:#1F5A5C', f === 'app.wxss' ? '--cel-11:#4A4F4E' : '--cel-11:#1F5A5C'));
console.log(fail ? '\n❌ d7032 有 ' + fail + ' 处失败' : '\n✅ d7032 全过');
process.exit(fail ? 1 : 0);
