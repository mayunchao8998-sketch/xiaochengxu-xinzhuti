// -*- coding: utf-8 -*-
// d7031 · 问991 版二后续（提货方式控件=A、发送态交货地区数格）。helper 同 d7030；
// d7030 · 问991 落地核三项（作图 11-12 对定稿核 28 项，3 项不一致，照定稿改）：只限 plan 与 add-tool/pg-plan 两份 wxss。
//   ① E7 入口行字与 › 色、S6「＋加一个规格」字色：旧 #1F5348（--cel-ink）→ 定稿 #1F5A5C（--cel-11）
//   ② C5 字段标签（.vc-k）色：旧 #63635E（--sand-11）→ 定稿 #6E6E73（--v2g）；数格标签 .numunit 同为 --v2g（本来就是，钉住）
//   ③ S1 规格卡 .cbrow：底白透明度 .40→.72，圆角 24rpx→32rpx；内边距 24 32、描边 1rpx、卡距 24 不动
//   另钉：全站令牌（app.wxss 的 --cel-ink／--cel-11／--sand-11）值不动，改动只用页内选择器覆盖。
//   每项附反证：把改动撤掉（回到旧值）即红，崩溃不算红。静态解析，不起渲染。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const FILES = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 锚点容忍空白差异（wxss 已压紧：「{ a:b; }」→「{a:b;}」），属性名、数值、选择器一字不放宽；找不到＝崩溃，不算红
const tolRe = a => new RegExp(a.trim().split(/(\s+|[{};:,])/).filter(x => x !== '' && !/^\s+$/.test(x)).map(x => /^[{};:,]$/.test(x) ? '\\s*\\' + x + '\\s*' : x.replace(/[.*+?^${}()|[\]\\!]/g, '\\$&')).join('\\s*'));
const trep = (s, a, b) => { if (typeof a !== 'string') return s.replace(a, b); const re = tolRe(a); if (!re.test(s)) throw new Error('反证定位失败：' + a); return s.replace(re, () => b); };
const sw = (a, b) => s => trep(s, a, b);
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const norm = s => trep(s, /\s+/g, ' ').trim();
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
  for (const f of FILES) {
    const css = read(f); const t = f.split('/').slice(-2)[0];
    // ── 提交1 提货方式控件=A：中性灰轨道＋白滑块，选中字青瓷、未选中黑灰，热区 ≥88rpx ──
    const tr = rule(css, '.dseg'), tr2 = rule(css, '.v2 .pf-rest .dseg');
    r.push([t + ' A 轨道：中性灰底 rgba(118,118,128,.12)（问991-R2 回定稿；旧值 rgba(118,112,104,.12)）、圆角 999rpx、内边距 8rpx', /^rgba\(118,118,128,\.12\)$/.test(tr.background || '') && tr['border-radius'] === '999rpx' && tr.padding === '8rpx']);
    r.push([t + ' A 轨道不再被 .pf-rest 去底（无 background:none）、内容收窄靠左', !/none/.test(tr2.background || '') && !/none/.test(tr2['box-shadow'] || '') && tr2.display === 'inline-flex' && tr2.margin === '0']);
    const on = rule(css, '.v2 .pf-rest .dbb.on'), off = rule(css, '.v2 .pf-rest .dbb');
    r.push([t + ' A 选中字青瓷 #1F5A5C、加粗', resolve(on.color, css, app) === '#1F5A5C' && on['font-weight'] === '600']);
    r.push([t + ' A 选中字不再被 --cel-ink（#1F5348）共用规则压回', !/\.v2 \.pf-rest \.dbb\.on[^{}]*\{[^}]*--cel-ink/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))]);
    // 问991 落地核（11-12 作图回执）：未选中字 #43464A→#1F1E1D、段内边距 0 32rpx→0 40rpx（旧值留此）
    r.push([t + ' A 未选中字 #1F1E1D（--pk-off）、段内边距 0 40rpx', off.color === 'var(--pk-off)' && (rule(css, '.v2 .pf-rest .dseg')['--pk-off'] || '').toUpperCase() === '#1F1E1D' && off.padding === '0 40rpx']);
    // 滑块 54.4→72（内缩 16.8→8）、轨道 70.4→88（段版面高 72＝热区 88 减上下负外距各 8）、实白加小影 var(--sh-pk)（旧 .85 白＋玻璃影）
    const slp = rule(css, '.v2 .pf-rest .dbb.on::before');
    r.push([t + ' A 滑块高 72：上下各内缩 8rpx；轨道高 88＝内边距 8×2＋段版面 72（热区 88、上下负外距 8rpx）', slp.top === '8rpx' && slp.bottom === '8rpx' && off['margin-top'] === '-8rpx' && off['margin-bottom'] === '-8rpx' && rule(css, '.dbb')['min-height'] === '88rpx' && tr.padding === '8rpx']);
    r.push([t + ' A 滑块实白 #FFFFFF 加小影 0 1px 4px rgba(0,0,0,.14)（var(--sh-pk)）', /^#FFFFFF/i.test(slp.background || '') && slp['box-shadow'] === 'var(--sh-pk)' && /--sh-pk:0 1px 4px rgba\(0,0,0,\.14\)/.test(css)]);
    const sl = rule(css, '.dbb.on::before'), sl2 = rule(css, '.v2 .dbb.on::before');
    r.push([t + ' A 白滑块：伪元素有 content、绝对定位、上下各缩 16.8rpx、圆角 999rpx、垫底', sl.content === "''" && sl.position === 'absolute' && sl.top === '16.8rpx' && sl.bottom === '16.8rpx' && sl['border-radius'] === '999rpx' && sl['z-index'] === '-1']);
    r.push([t + ' A 白滑块底白（≥.85）', /rgba\(255,255,255,\.85\)|#FFFFFF/i.test(sl2.background || '') && /#FFFFFF/i.test(sl.background || '')]);
    r.push([t + ' A 热区：.dbb 本体 min-height 88rpx，上下负外距 16.8rpx 抵回', rule(css, '.dbb')['min-height'] === '88rpx' && rule(css, '.dbb')['margin-top'] === '-16.8rpx' && rule(css, '.dbb')['margin-bottom'] === '-16.8rpx']);
    // ── 提交2 发送态交货地区：地区｜运费两数格左对齐页边、去竖线、列顶同线、运费格收窄、› 同行靠右、地区值两段不拆 ──
    const rq = rule(css, '.rgq'), nc = rule(css, '.rgq .nc'), nc1 = rule(css, '.rgq .nc:first-child');
    r.push([t + ' 地区行：横排、列顶对齐（flex-start）、靠左（无 flex-end 右推）', rq.display === 'flex' && rq['align-items'] === 'flex-start' && rq['justify-content'] === undefined && rq['text-align'] === 'left']);
    r.push([t + ' 地区行去竖线：.nc 无 border-left、无 :first-child 去线补丁', nc['border-left'] === undefined && !/\.rgq \.nc[^{}]*\{[^}]*border-left/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))]);
    r.push([t + ' 运费格按内容收窄（flex 0 0 auto）、与地区格间 32rpx；地区格吃剩余、顶到页边（左内边距 0）', nc.flex === '0 0 auto' && nc['padding-left'] === '32rpx' && nc1.flex === '1 1 auto' && nc1['padding-left'] === '0' && nc1['min-width'] === '0']);
    r.push([t + ' 下半表单块式规则不压 flex：.v2 .pf-rest .rgq display:flex !important', /\.v2 \.pf-rest \.rgq\{\s*display:flex !important;\s*\}/.test(css)]);
    const ar = rule(css, '.rgar');
    // 问991 落地核（11-12 作图回执第 2 节）：› 上距 40rpx（与 +128 同中心）→ 16rpx（值行高 40，› 中心比 +128 行高 22，落在 20～25）
    r.push([t + ' › 与数同行靠右：align-self:flex-start、上距 16rpx＋行高 40rpx（比 +128 行中心高约 22）', ar['align-self'] === 'flex-start' && ar['margin-top'] === '16rpx' && ar['line-height'] === '40rpx']);
    r.push([t + ' 值行高 40rpx（约 1.25 倍；旧继承 1.6＝51.2）', rule(css, '.rgq .nv')['line-height'] === '40rpx']);
    r.push([t + ' 末段 .rgs 去右外距（375 一行；旧每段 12 → 208＋12＋197.3＋12；现 16（问1052-14 落 8 倍数） > 容器 426 折行）', rule(css, '.rgs:last-child')['margin-right'] === '0' && rule(css, '.rgs')['margin-right'] === '16rpx']);
    r.push([t + ' 两段不拆：.rgs nowrap、.rgv 可换行（只在段间换）', rule(css, '.rgs')['white-space'] === 'nowrap' && rule(css, '.rgv')['flex-wrap'] === 'wrap' && rule(css, '.rgv').display === 'flex' && rule(css, '.rgs:only-child')['white-space'] === 'normal']);
    const wx = read(f.replace('index.wxss', 'index.wxml')); const mw = /<wxs module="rg">([\s\S]*?)<\/wxs>/.exec(wx);
    let sp = null; if (mw) { const mm = { exports: {} }; try { new Function('module', mw[1])(mm); sp = mm.exports; } catch (e) { sp = null; } }
    r.push([t + ' wxml：地区值走 rg(region,0)／rg(region,1) 两个 .rgs 段（问1214 起在 .v17 行内），不再整串 {{region}}', !!mw && /<view class="v17"><text class="rgs">\{\{rg\(region,0\)\}\}<\/text><text class="rgs" wx:if="\{\{rg\(region,1\)\}\}">\{\{rg\(region,1\)\}\}<\/text><view class="ch17"><\/view><\/view>/.test(wx) && !/<view class="(nv s|v17)">\{\{region\}\}/.test(wx)]);
    r.push([t + ' wxs 拆法：「山西·太原 → 河北·石家庄」→「山西·太原 →」＋「河北·石家庄」；无箭头整串留第一段', !!sp && sp('山西·太原 → 河北·石家庄', 0) === '山西·太原 →' && sp('山西·太原 → 河北·石家庄', 1) === '河北·石家庄' && sp('大同市 城区', 0) === '大同市 城区' && sp('大同市 城区', 1) === '' && sp('', 0) === '']);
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
  red(t + ' 轨道底改回旧值 118,112,104（问991-R2 反证）', mut(f, sw('background:rgba(118,118,128,.12); border-radius:999rpx; padding:8rpx; }', 'background:rgba(118,112,104,.12); border-radius:999rpx; padding:8rpx; }')));
  red(t + ' 撤回轨道去底', mut(f, s => trep(s, '.v2 .pf-rest .dseg{ display:inline-flex !important; margin:0 !important; }', '.v2 .pf-rest .dseg{ background:none !important; box-shadow:none !important; }')));
  red(t + ' 选中字撤回 --cel-ink', mut(f, s => trep(s, 'color:var(--cel-11) !important; }   /* 选中字青瓷', 'color:var(--cel-ink) !important; }   /* 选中字青瓷')));
  red(t + ' 未选中字撤回', mut(f, s => trep(s, 'padding:0 40rpx; color:var(--pk-off);', 'padding:0 40rpx;')));
  red(t + ' 未选中字撤回 --ink2', mut(f, sw('color:var(--pk-off);', 'color:var(--ink2);')));
  red(t + ' 段内边距撤回 32', mut(f, sw('padding:0 40rpx; color:var(--pk-off);', 'padding:0 32rpx; color:var(--pk-off);')));
  red(t + ' 滑块撤回 54.4（去 8rpx 内缩规则）', mut(f, s => trep(s, /\.v2 \.pf-rest \.dbb\.on::before\{[^}]*\}/, '')));
  red(t + ' 滑块影撤回玻璃影', mut(f, sw('box-shadow:var(--sh-pk); }', 'box-shadow:var(--sh-glass),var(--sh-float); }')));
  red(t + ' 段负外距撤回 16.8（轨道变 70）', mut(f, sw('margin-top:-8rpx; margin-bottom:-8rpx; }', 'margin-top:-16.8rpx; margin-bottom:-16.8rpx; }')));
  red(t + ' 滑块伪元素撤回（无 content）', mut(f, s => trep(s, ".dbb.on::before{ content:''; position:absolute;", '.dbb.on::before{ position:absolute;')));
  red(t + ' 滑块不垫底', mut(f, s => trep(s, 'border-radius:999rpx; z-index:-1; }', 'border-radius:999rpx; }')));
  red(t + ' 热区撤回（.dbb 去 min-height）', mut(f, s => trep(s, 'min-height:88rpx; box-sizing:border-box; margin-top:-16.8rpx;', 'box-sizing:border-box; margin-top:-16.8rpx;')));
  red(t + ' 地区行撤回居中右推（align-items:center＋flex-end）', mut(f, s => trep(s, '.rgq{ display:flex; align-items:flex-start; text-align:left; }', '.rgq{ display:flex; align-items:center; justify-content:flex-end; text-align:left; }')));
  red(t + ' 撤回竖线', mut(f, s => trep(s, '.rgq .nc{ flex:0 0 auto; padding-left:32rpx; }', '.rgq .nc{ flex:0 0 auto; padding-left:32rpx; border-left:1rpx solid var(--sand-a4); }')));
  red(t + ' 运费格不收窄', mut(f, s => trep(s, '.rgq .nc{ flex:0 0 auto;', '.rgq .nc{ flex:0 1 auto;')));
  red(t + ' 去掉 .pf-rest .rgq flex 兜底', mut(f, s => trep(s, '.v2 .pf-rest .rgq{ display:flex !important; }\n', '')));
  red(t + ' › 撤回居中', mut(f, s => trep(s, 'align-self:flex-start; margin-top:16rpx;', '')));
  red(t + ' 末段右外距撤回', mut(f, s => trep(s, /\.rgs:last-child\{[^}]*\}/, '')));
  red(t + ' 值行高撤回（继承 1.6）', mut(f, sw(' line-height:40rpx; }   /* 问991 落地核：值行高', ' }   /* 问991 落地核：值行高')));
  red(t + ' › 上距撤回 40', mut(f, sw('align-self:flex-start; margin-top:16rpx; line-height:40rpx; }', 'align-self:flex-start; margin-top:40rpx; }')));
  red(t + ' 段可拆（去 nowrap）', mut(f, s => trep(s, '.rgs{ white-space:nowrap;', '.rgs{ white-space:normal;')));
  red(t + ' wxml 撤回整串 {{region}}', mut(f.replace('.wxss', '.wxml'), s => trep(s, /<view class="v17"><text class="rgs">[\s\S]*?<\/text><view class="ch17"><\/view><\/view>/, '<view class="v17">{{region}}<view class="ch17"></view></view>')));
  red(t + ' wxs 拆错（箭头放到第二段）', mut(f.replace('.wxss', '.wxml'), s => trep(s, "s.slice(0,i+1)", "s.slice(0,i)")));
}
console.log(fail ? '\n❌ d7031 有 ' + fail + ' 处失败' : '\n✅ d7031 全过');
process.exit(fail ? 1 : 0);
