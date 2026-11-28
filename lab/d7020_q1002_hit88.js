// -*- coding: utf-8 -*-
// d7020 · 问1002 ④ 热区：request／add（含 add-tool 同源页）／register 三页输入框与「删除」，点击盒高 ≥ 88rpx（375 宽 1pt＝2rpx，即 ≥ 44pt），
//   且版面盒（点击盒高＋上下外距）与改前相同，可见的底、高光、圆角不被拉高。静态解析 wxss：height（或 ::after 的 height）、上下外距；
//   做法是「height 撑到 ≥88rpx（取值让外距落 8 倍数）、上下负外距抵回」，request 的可见底盒另放 .nbox（64rpx）里。
//   每一项附反证：把扩区去掉（回到改前数值）即红，崩溃不算红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const norm = s => s.replace(/\s+/g, ' ').trim();
// 取 css 里选择器完全等于 sel 的最后一条规则的声明表（按 ; 拆，忽略注释）
function rule(css, sel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let last = null; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) { if (norm(m[1]).split(',').map(norm).includes(sel)) last = m[2]; }
  if (last === null) return null;
  const d = {}; last.split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) d[norm(x.slice(0, i))] = norm(x.slice(i + 1)); });
  return d;
}
// plan／pg-plan 的覆盖层是多条 !important 规则叠起来的：合并同选择器全部规则（后者覆盖前者）、去掉 !important 再比较
function ruleM(css, sel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const d = {}; const re = /([^{}]+)\{([^{}]*)\}/g; let m, any = false;
  while ((m = re.exec(css))) {
    if (!norm(m[1]).split(',').map(norm).includes(sel)) continue; any = true;
    m[2].split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) d[norm(x.slice(0, i))] = norm(x.slice(i + 1).replace('!important', '')); });
  }
  return any ? d : null;
}
const rp = v => { const m = /^(-?\d+(?:\.\d+)?)rpx$/.exec(String(v || '').trim()); return m ? Number(m[1]) : null; };
function margins(d) { // → [上, 下]（rpx）
  let t = 0, b = 0;
  if (d.margin) { const p = d.margin.split(' ').map(x => x === '0' ? 0 : rp(x)); t = p[0]; b = p.length === 1 ? p[0] : p.length === 2 ? p[0] : p[2]; }
  if (d['margin-top'] !== undefined) t = d['margin-top'] === '0' ? 0 : rp(d['margin-top']);
  if (d['margin-bottom'] !== undefined) b = d['margin-bottom'] === '0' ? 0 : rp(d['margin-bottom']);
  return [t, b];
}
// 点击盒高：height（border-box 下含 padding；这里输入框都不带 padding）；版面盒＝点击盒＋上下外距
function boxes(d) { const h = rp(d && d.height); const pad = d && d.padding ? 0 : 0; const [t, b] = d ? margins(d) : [0, 0]; return { click: h === null ? null : h + pad, layout: h === null ? null : h + t + b }; }
const ADD_SEL = '.page.v7 .field:not(.fplate):not(.f-wt):not(.skr):not(.prmk) .v.input';
function check(R) {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  const hit = (css, sel, tag, layoutWant, extra, rf) => {
    const d = (rf || rule)(css, sel);
    ok(d, tag + '：缺规则 ' + sel);
    if (!d) return;
    const b = boxes(d);
    ok(b.click !== null && b.click >= 88, tag + '：点击盒高 ' + b.click + 'rpx 不足 88（' + sel + '）');
    ok(b.layout !== null && Math.abs(b.layout - layoutWant) < 0.01, tag + '：版面盒 ' + b.layout + 'rpx ≠ 改前 ' + layoutWant + 'rpx，上下外距没抵回');
    if (extra) extra(d, tag);
  };
  // ---- add／add-tool：app.wxss 通用格输入 44，页内覆盖撑到 88
  const app = R('app.wxss'), base = rule(app, '.page.v7 .field .input');
  ok(base && rp(base.height) === 44, 'app.wxss 通用格输入改前高应为 44rpx（基准）');
  for (const pg of ['add', 'add-tool']) {
    const css = R('pages/' + pg + '/index.wxss');
    hit(css, ADD_SEL, pg + ' 普通输入格', 44);
    // 已各自 88 的三处不能退：车牌、理论重量、备注
    const plate = rule(app, '.page.v7 .field.fplate .v.input'), wt = rule(app, '.page.v7 .item .f-wt .v.input'), rmk = rule(app, '.page.v7 .prmk .v.input');
    ok(plate && rp(plate.height) >= 88, '车牌输入应 ≥88rpx'); ok(wt && rp(wt.height) >= 88, '理论重量输入应 ≥88rpx'); ok(rmk && rp(rmk.height) >= 88, '备注输入应 ≥88rpx');
    const w = R('pages/' + pg + '/index.wxml');
    ok(/class="v input"/.test(w), pg + ' wxml 应仍用 v input');
  }
  // ---- request：数格输入 88，可见底盒 .nbox 64，删除 ::after 88
  {
    const css = R('pages/request/index.wxss'), w = R('pages/request/index.wxml');
    hit(css, '.item-numbers .input', 'request 数格输入', 64, (d, t) => ok(d.background === 'transparent', t + '：输入框本身不得再带底（可见底在 .nbox）'));
    const nb = rule(css, '.item-numbers .nbox');
    ok(nb && rp(nb.height) === 64 && rp(nb['border-radius']) === 16 && /gradient/.test(nb.background || '') && nb['box-shadow'] === 'var(--sh-glass)', 'request .nbox 须保持改前可见底：64rpx 高、圆角 16、渐变底、var(--sh-glass)');
    ok(nb && nb.position === 'relative' && nb['z-index'] === '1', 'request .nbox 须 relative＋z-index:1，让输入框撑出的热区盖住下方单位字');
    ok(rule(css, '.lite .item-numbers .nbox'), 'request lite 变体应落在 .nbox');
    const n = (w.match(/<view class="nbox"><input /g) || []).length;
    ok(n === 3, 'request wxml 件数／理论重量／销售单价三个数格输入都应包在 .nbox 里，实有 ' + n);
    const del = rule(css, '.item-top .del-row::after'), dr = rule(css, '.item-top .del-row');
    ok(del && rp(del.height) >= 88 && del.position === 'absolute' && del.content === "''", 'request 「删除」::after 须 absolute 撑到 ≥88rpx');
    ok(dr && dr.position === 'relative', 'request 「删除」本体须 position:relative，伪元素才有定位根');
  }
  // ---- register：姓名 60→88，公司 42→88（含上方 8 外距，版面盒 68／50）
  {
    const css = R('pages/register/index.wxss'), w = R('pages/register/index.wxml');
    hit(css, '.ap-nm .ap-in', 'register 姓名输入', 68);
    hit(css, '.ap-tl .ap-in2', 'register 公司输入', 50);
    ok((w.match(/class="ap-val ap-in"/g) || []).length >= 1 && (w.match(/class="ap-val ap-in2"/g) || []).length >= 1, 'register wxml 应仍有 ap-in／ap-in2 输入');
  }
  // ---- plan／add-tool pg-plan（问991 落地核 ④，实测量：cbin／pick 版面 51.2、numin 56、值区 pfixv 56，原点击盒不足 88）
  //   做法同上：高撑到 ≥88、外距抵回，版面盒不变；.pick 只向上撑（下方紧挨吨数格，不抢点击）；.numin 要 z-index 盖住上方单位字
  for (const pf of ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss']) {
    const css = R(pf), t = pf.split('/').slice(-2)[0];
    hit(css, '.v2 .vc-v .cbin', t + ' 车牌／司机／手机／证件输入（.cbin）', 51.2, null, ruleM);
    const cb = ruleM(css, '.v2 .vc-v .cbin'); ok(cb && rp(cb['margin-top']) === rp(cb['margin-bottom']), t + ' .cbin 上下外距须对称抵回');
    const cp = ruleM(css, '.v2 .vc-v .cbin.cbprov'); ok(cp && cp.display === 'flex' && cp['align-items'] === 'center', t + ' 省简称选择器（.cbprov）撑到 88 后字须垂直居中');
    hit(css, '.v2 .cbrow-top .pick', t + ' 规格选择 .pick', 51.2, (d, tg) => ok(d.display === 'flex' && d['align-items'] === 'flex-end', tg + '：.pick 字须贴底（热区向上撑，字位不动）'), ruleM);
    hit(css, '.v2 .numin', t + ' 吨数／单价输入（.numin）', 56, (d, tg) => ok(d.position === 'relative' && d['z-index'] === '1', tg + '：.numin 须 relative＋z-index:1，撑出的热区才盖得住上方单位字'), ruleM);
    // 问991-R2：省简称 .cbprov 点击盒宽原 66，补到 ≥88：min-width 88 + 右外距 16→-6（净占宽 82 不变），字仍靠左
    const pr = ruleM(css, '.v2 .vc-v .cbin.cbprov');
    ok(pr && rp(pr['min-width']) >= 88 && rp(pr['margin-right']) === -6 && pr['justify-content'] === 'flex-start', t + ' 省简称 .cbprov 须 min-width ≥88、右外距 -6（66+16=88-6 净占宽 82 不变）、justify-content:flex-start');
    const pv = ruleM(css, '.v2 .pf-rest .pfixv');
    ok(pv && rp(pv['min-height']) >= 88 && pv.padding === '16rpx 0 24rpx' && pv.margin === '-16rpx 0', t + ' 值区 .pfixv（交货地区／业务经理／日期选择器的点击体）须 min-height ≥88、内距 16 0 24、外距 -16 0（版面 = 56 + 8 不变）');
  }
  return bad;
}
let fails = 0;
const base = check(real);
console.log('【d7020】问1002 ④ 热区 ≥88rpx：request／add／add-tool／register／plan／pg-plan');
base.forEach(b => { console.log('  ❌ ' + b); fails++; });
if (!base.length) console.log('  ✅ 现状全部符合');
// 锚点容忍空白差异（wxss 已压紧：「{ a:b; }」→「{a:b;}」），但属性名、数值、选择器一字不放宽
const tol = from => new RegExp(from.trim().split(/(\s+|[{};:,])/).filter(x => x !== '' && !/^\s+$/.test(x)).map(x => /^[{};:,]$/.test(x) ? '\\s*\\' + x + '\\s*' : x.replace(/[.*+?^${}()|[\]\\!]/g, '\\$&')).join('\\s*'), 'g');
const swap = (file, from, to) => mut(file, s => { const re = tol(from); if (!re.test(s)) throw new Error('反证锚点不存在：' + from); return s.replace(tol(from), () => to); });
const proofs = [];
for (const pg of ['add', 'add-tool']) proofs.push([pg + ' 普通输入格去扩区', swap('pages/' + pg + '/index.wxss', '.v.input{height:92rpx;line-height:92rpx;margin:-24rpx 0;}', '.v.input{height:44rpx;line-height:44rpx;margin:0;}')]);
proofs.push(['add 外距没抵回', swap('pages/add/index.wxss', 'margin:-24rpx 0;}', 'margin:0;}')]);
proofs.push(['app 基准被改', swap('app.wxss', '.page.v7 .field .input{height:44rpx', '.page.v7 .field .input{height:48rpx')]);
proofs.push(['request 数格输入去扩区', swap('pages/request/index.wxss', 'height:96rpx; line-height:96rpx; margin:-16rpx 0;', 'height:64rpx; line-height:64rpx; margin:0;')]);
proofs.push(['request 外距没抵回', swap('pages/request/index.wxss', 'margin:-16rpx 0;', 'margin:0;')]);
proofs.push(['request 输入框又带底', swap('pages/request/index.wxss', 'font-size:var(--fs-2); background:transparent; }', 'font-size:var(--fs-2); }')]);
proofs.push(['request .nbox 被拉高', swap('pages/request/index.wxss', 'height:64rpx; border-radius:16rpx;\n  background:linear-gradient', 'height:88rpx; border-radius:16rpx;\n  background:linear-gradient')]);
proofs.push(['request .nbox 去 z-index', swap('pages/request/index.wxss', 'position:relative; z-index:1; width:100%;', 'width:100%;')]);
proofs.push(['request wxml 去 .nbox 包裹', swap('pages/request/index.wxml', '<view class="nbox"><input cursor-spacing="100" class="v input" type="number"', '<input cursor-spacing="100" class="v input" type="number"')]);
proofs.push(['request 删除 ::after 缩回', swap('pages/request/index.wxss', ".item-top .del-row::after{ content:''; position:absolute; left:50%; top:50%; width:88rpx; min-width:100%; height:88rpx;", ".item-top .del-row::after{ content:''; position:absolute; left:50%; top:50%; width:88rpx; min-width:100%; height:60rpx;")]);
proofs.push(['request 删除去定位根', swap('pages/request/index.wxss', '.item-top .del-row { position: relative;', '.item-top .del-row { ')]);
proofs.push(['register 姓名去扩区', swap('pages/register/index.wxss', '.ap-nm .ap-in{ height:92rpx; min-height:92rpx; line-height:92rpx; margin-top:-8rpx; margin-bottom:-16rpx; }', '.ap-nm .ap-in{ height:60rpx; min-height:60rpx; }')]);
proofs.push(['register 姓名外距没抵回', swap('pages/register/index.wxss', 'margin-top:-8rpx; margin-bottom:-16rpx;', 'margin-top:-8rpx; margin-bottom:0;')]);
proofs.push(['register 公司去扩区', swap('pages/register/index.wxss', '.ap-tl .ap-in2{ height:90rpx; min-height:90rpx; margin-top:-16rpx; margin-bottom:-24rpx; }', '.ap-tl .ap-in2{ height:42rpx; min-height:42rpx; }')]);
proofs.push(['register 公司外距没抵回', swap('pages/register/index.wxss', 'margin-top:-16rpx; margin-bottom:-24rpx;', 'margin-top:0; margin-bottom:0;')]);
for (const pg of ['plan', 'add-tool/pg-plan']) {
  const f = 'pages/' + pg + '/index.wxss', t = pg === 'plan' ? 'plan' : 'pg-plan';
  proofs.push([t + ' .cbin 去扩区', swap(f, 'height:88rpx !important; margin-top:-18.4rpx !important; margin-bottom:-18.4rpx !important;', 'height:auto !important;')]);
  proofs.push([t + ' .cbin 外距没抵回', swap(f, 'margin-top:-18.4rpx !important; margin-bottom:-18.4rpx !important;', 'margin-top:0 !important; margin-bottom:0 !important;')]);
  proofs.push([t + ' .cbprov 去居中', swap(f, '.v2 .vc-v .cbin.cbprov{ display:flex !important; align-items:center; }', '.v2 .vc-v .cbin.cbprov{ display:flex !important; }')]);
  proofs.push([t + ' 省简称 .cbprov 去宽度扩区（问991-R2，回到宽 66）', swap(f, 'margin-right:-6rpx !important; min-width:88rpx; justify-content:flex-start;', 'margin-right:16rpx !important;')]);
  proofs.push([t + ' 省简称 .cbprov 外距没抵回', swap(f, 'margin-right:-6rpx !important; min-width:88rpx;', 'margin-right:16rpx !important; min-width:88rpx;')]);
  proofs.push([t + ' .pick 缩回', swap(f, 'align-items:flex-end; height:88rpx; margin:-36.8rpx 0 0;', 'align-items:flex-end; height:51.2rpx; margin:0;')]);
  proofs.push([t + ' .pick 外距没抵回', swap(f, 'margin:-36.8rpx 0 0;', 'margin:0;')]);
  proofs.push([t + ' .pick 字不贴底', swap(f, 'align-items:flex-end; height:88rpx;', 'align-items:center; height:88rpx;')]);
  proofs.push([t + ' .numin 缩回 56', swap(f, 'margin:-16rpx 0 !important; height:88rpx !important; position:relative; z-index:1;', 'margin:0 !important; height:56rpx !important;')]);
  proofs.push([t + ' .numin 去 z-index', swap(f, 'height:88rpx !important; position:relative; z-index:1;', 'height:88rpx !important;')]);
  proofs.push([t + ' 值区 .pfixv 去扩区', swap(f, '.v2 .pf-rest .pfixv{ min-height:88rpx !important; padding:16rpx 0 24rpx !important; margin:-16rpx 0 !important; }', '.v2 .pf-rest .pfixv{ min-height:56rpx !important; }')]);
  proofs.push([t + ' 值区 .pfixv 外距没抵回', swap(f, 'padding:16rpx 0 24rpx !important; margin:-16rpx 0 !important;', 'padding:16rpx 0 24rpx !important;')]);
}
proofs.push(['车牌输入退回', swap('app.wxss', '.page.v7 .field.fplate .v.input{height:88rpx;', '.page.v7 .field.fplate .v.input{height:44rpx;')]);
proofs.forEach(([n, R]) => {
  let r; try { r = check(R); } catch (e) { console.log('  ❌ 反证崩溃（不算红）：' + n + '：' + e.message); fails++; return; }
  if (!r.length) { console.log('  ❌ 反证失败（未变红）：' + n); fails++; } else console.log('  ✅ 反证 ' + n + '：变红 ' + r.length + ' 条');
});
console.log(fails ? '\n❌ d7020 有 ' + fails + ' 处不对' : '\n✅ d7020 全部通过');
process.exit(fails ? 1 : 0);
