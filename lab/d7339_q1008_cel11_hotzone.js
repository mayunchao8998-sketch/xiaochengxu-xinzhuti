// -*- coding: utf-8 -*-
// d7339 · 问1008 热区补到 ≥88rpx（静态解析 wxss，不渲染）
//   规格：/Volumes/尿袋/渲染/问1008/规格-1112.md 第一节 101 处。本演练只管「落地范围内」的行：
//   ① 逐行：可见盒（规格实测）＋伪元素外扩（或自身 height／min-height）≥ 88rpx，且目标元素有定位（relative／absolute）；
//   ② 外扩值是 4pt 网格（取 8 的倍数，或 4 的倍数——规格给的 4／12／20／28 也在内）；
//   ③ 闻喜库 pages/wxtask 对基线 bb4c85965 零差异；冻结区路径对基线零差异；
//   ④ 反证：把某一处外扩改小，必须判红（崩溃不算红）。
//   问1008 第二节 --cel-ink→--cel-11：与问1028／问1061-02（青底字用深灰 #4A4F4E，d7381 钉死，--cel-ink 令牌＝#4A4F4E）正面冲突，本批未做，见交回报告；本演练不碰那一节。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
// 2026-11-16 问1081-45-23：原基线 bb4c85965（问1024-02）是悬空提交，全新克隆取不到，git diff 直接崩。
//   换成分支上取得到的 b8bacb849（问1009／1010 前端，闻喜库与冻结区各路径内容与 bb4c85965 逐字一致），并钉内容哈希：基线取不到或内容不符即红。只严不松，判据不变。
const BASE = 'b8bacb849';
const BASE_PINS = { 'pages/wxtask': 'b14422518d6b48af1f71af1b19aa57dd04d185a2', 'pages/customer': '1a6ba25ba93ed43f57705b352cdcd17afa1bad9e', 'pages/aiask': 'd5b5f1aafc5fdfbaeb1af6c7825e85dcb2945d41', 'pages/market': '386934bfc345f6c39c7da8d2387e7b7cdd965bb8', 'pages/register': '17c9923f5a250df57759249646b5ef0534b6c38d', 'custom-tab-bar': '4daf0be3e8d83a6cf57960bce04f164c9a4974a8', 'utils/role.js': 'df89218e0b5db1f5d4f4a8aa374cc79ed4d0b4bd', 'app.wxss': '918fd57c536bb8fd51db58a91bb1a0e19ab8a84e' };
let fail = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const norm = s => s.replace(/\s+/g, ' ').trim();
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');

// 把 css 拆成 [{sels:[...], d:{prop:val}}]，按源码顺序；去注释、去 !important
function parse(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    const d = {}; m[2].split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) { const k = norm(x.slice(0, i)), v = norm(x.slice(i + 1).replace(/!important/g, '')); if (k === 'inset') { const a = v.split(' '); const [t, r, b, l] = a.length === 1 ? [a[0], a[0], a[0], a[0]] : a.length === 2 ? [a[0], a[1], a[0], a[1]] : a.length === 3 ? [a[0], a[1], a[2], a[1]] : a; Object.assign(d, { top: t, right: r, bottom: b, left: l }); } else d[k] = v; } });
    out.push({ sels: m[1].split(',').map(norm), d });
  }
  return out;
}
// 选择器恰好等于 sel 的全部规则按序合并（后者覆盖前者）；display:none 的后到规则会令热区作废
function merged(rules, sel) {
  let any = false; const d = {};
  rules.forEach(r => { if (r.sels.includes(sel)) { any = true; Object.assign(d, r.d); } });
  return any ? d : null;
}
const rp = v => { if (v === undefined) return null; v = String(v).trim(); if (v === '0' || v === '-0') return 0; const m = /^(-?\d+(?:\.\d+)?)rpx$/.exec(v); return m ? Number(m[1]) : null; };
// 伪元素相对目标盒的外扩：返回 {t,b,l,r} 或居中型 {cw,ch}
function ext(d) {
  if (!d || d.display === 'none' || d.content === undefined) return null;
  let t = null, b = null, l = null, r = null;
  if (d.inset) { const p = d.inset.split(' '); const v = p.map(x => rp(x)); const [a, bb, c, dd] = v.length === 1 ? [v[0], v[0], v[0], v[0]] : v.length === 2 ? [v[0], v[1], v[0], v[1]] : v.length === 3 ? [v[0], v[1], v[2], v[1]] : v; t = a; r = bb; b = c; l = dd; }
  if (d.top !== undefined && rp(d.top) !== null) t = rp(d.top);
  if (d.bottom !== undefined && rp(d.bottom) !== null) b = rp(d.bottom);
  if (d.left !== undefined && rp(d.left) !== null) l = rp(d.left);
  if (d.right !== undefined && rp(d.right) !== null) r = rp(d.right);
  if (t !== null && b !== null) { return { t: -t, b: -b, l: l === null ? 0 : -l, r: r === null ? 0 : -r }; }
  // 居中型：top:50% + height（有 width／min-width:100% 的算宽）
  if (d.top === '50%' && rp(d.height) !== null) return { ch: rp(d.height), cw: rp(d.width) !== null ? rp(d.width) : 0, minw100: d['min-width'] === '100%' };
  return null;
}
const positioned = (rules, sel) => rules.some(r => r.sels.includes(sel) && /^(relative|absolute|fixed|sticky)$/.test(r.d.position || ''));

// [规格行号, 文件, 目标元素选择器, 伪元素选择器, 可见高, 可见宽]
const P = 'pages/';
const ROWS = [];
const add = (n, f, bs, ps, h, w) => ROWS.push({ n, f, bs, ps, h, w });
for (const f of [P + 'add/index.wxss', P + 'add-tool/index.wxss']) {
  add(1, f, '.del', '.del::after', 44, 44); add(2, f, '.fseg .fs', '.fseg .fs::after', 76.8, 302); add(5, f, '.s-boot-err', '.s-boot-err::after', 86.4, 686);
  add(6, f, '.st0', '.st0::after', 44.8, 620); add(7, f, '.st3', '.st3::after', 38.4, 620);
}
add(21, P + 'aimem/index.wxss', '.sw', '.sw::after', 56, 96);
add(22, P + 'aitrade/detail.wxss', '.btn', '.btn::after', 80, 136); add(24, P + 'aitrade/detail.wxss', '.tier', '.tier::after', 70.4, 303);
add(25, P + 'aitrade/remind.wxss', '.chip', '.chip::after', 72, 176); add(26, P + 'aitrade/remind.wxss', '.pm', '.pm::after', 56, 72);
add(27, P + 'approve/index.wxss', '.rcomp[data-c]', '.rcomp[data-c]::after', 38.4, 606); add(28, P + 'approve/index.wxss', '.rhead', '.rhead::after', 43.2, 606);
add(29, P + 'arbook/ar.wxss', '.empty.fail', '.empty.fail::after', 44.8, 686);
add(30, P + 'arbook/terms/index.wxss', '.tchip', '.tchip::before', 64, 160);
add(32, P + 'binder/index.wxss', '.back', '.back::after', 68.8, 686);
add(33, P + 'browse/index.wxss', '.lglink', '.lglink::after', 49, 160);
add(39, P + 'invoice/index.wxss', '.cgo', '.cgo::after', 38.4, 638); add(40, P + 'invoice/index.wxss', '.ctitle.tap', '.ctitle.tap::after', 44.8, 686);
add(41, P + 'ledgerdraft/index.wxss', '.pc', '.pc::after', 64, 120);
for (const f of [P + 'list/index.wxss', P + 'list-tool/index.wxss']) {
  add(43, f, '.dcancel', '.dcancel::after', 83.2, 670); add(44, f, '.fchip', '.fchip::after', 72, 120); add(46, f, '.lchip', '.lchip::after', 60, 156); add(48, f, '.sq', '.sq::after', 80, 686);
}
add(56, P + 'losspending/index.wxss', '.gsrc', '.gsrc::after', 54.4, 128);
add(57, P + 'mine/index.wxss', '.glabel', '.glabel::after', 54.4, 686); add(58, P + 'mine/index.wxss', '.glr', '.glr::after', 38.4, 128);
add(60, P + 'monthtrial/index.wxss', '.chip', '.chip::after', 54.4, 96); add(61, P + 'monthtrial/index.wxss', '.marr', '.marr::after', 64, 64);
add(63, P + 'myplan/index.wxss', '.mp-stale', '.mp-stale::after', 70.4, 686); add(64, P + 'myplan/index.wxss', '.note', '.note::after', 86.4, 686); add(65, P + 'myplan/index.wxss', '.sq', '.sq::after', 80, 686);
add(68, P + 'opsfix/usage.wxss', '.sg', '.sg::after', 76.8, 120);
for (const f of [P + 'planexport/index.wxss', P + 'pickup-tool/index.wxss']) {
  add(70, f, '.carchip', '.carchip::after', 64, 48); add(71, f, '.edl', '.edl::after', 38.4, 128); add(72, f, '.pl .pfixk', '.pl .pfixk::after', 89.6, 83); add(73, f, '.wxsave-btn', '.wxsave-btn::after', 65.6, 176);
}
add(74, 'components/pg-approve/index.wxss', '.c1go', '.c1go::after', 76.8, 93); add(81, P + 'salesplan/index.wxss', '.c1go', '.c1go::after', 76.8, 93);
add(77, P + 'report/index.wxss', '.s', '.s::after', 76.8, 168); add(79, P + 'request/index.wxss', '.backlink', '.backlink::after', 76.8, 686);
for (const f of [P + 'settle/index.wxss', P + 'add-tool/pg-settle/index.wxss', P + 'saleinvoice/index.wxss']) add(f.includes('saleinvoice') ? 80 : 87, f, '.glx .xbtn', '.glx .xbtn::after', 56.4, 130);
add(86, P + 'settle/index.wxss', '.glabel', '.glabel::after', 54.4, 686);
add(82, P + 'search/index.wxss', '.cn', '.cn::after', 76.8, 56); add(84, P + 'search/index.wxss', '.sbar .x', '.sbar .x::after', 32, 32);
add(97, P + 'vehicle/index.wxss', '.s', '.s::after', 76.8, 223);

// 自身已 ≥88（胶囊 .gcap-b／分段 view 自己 88 高）的行：只核规则文本
const OWN = [
  [36, P + 'docedit/index.wxss', '.vchip', /min-height:88rpx[^}]*min-width:88rpx/],
  [83, P + 'search/index.wxss', '.seg view', /height:88rpx/],
];

function hotOf(rules, row, appRules) {
  const d = merged(rules, row.ps); const e = ext(d);
  const pos = positioned(rules, row.bs) || positioned(appRules, row.bs) || positioned(rules, row.bs.split(' ').pop());
  if (!e) return { h: row.h, w: row.w, pos, why: '无有效伪元素规则' };
  if (e.ch !== undefined) return { h: Math.max(row.h, e.ch), w: e.minw100 ? Math.max(row.w, e.cw) : Math.max(row.w, e.cw), pos };
  return { h: row.h + e.t + e.b, w: row.w + e.l + e.r, pos };
}
function checkAll(readFn) {
  const bad = []; const appRules = parse(readFn('app.wxss')); const cache = {};
  ROWS.forEach(row => {
    const rules = cache[row.f] || (cache[row.f] = parse(readFn(row.f)));
    const r = hotOf(rules, row, appRules);
    // 宽已 ≥88 的行只看高；窄的看宽
    if (r.h < 88 - 1e-6 || r.w < 88 - 1e-6 || !r.pos) bad.push(row.n + ' ' + row.f + ' ' + row.bs + ' → ' + r.h + '×' + r.w + (r.pos ? '' : '（目标元素无定位）') + (r.why ? ' ' + r.why : ''));
  });
  OWN.forEach(([n, f, sel, re]) => {
    const rules = parse(readFn(f)); const hit = rules.filter(r => r.sels.includes(sel));
    if (!hit.length || !re.test(hit.map(h => Object.entries(h.d).map(([k, v]) => k + ':' + v).join(';')).join('|'))) bad.push(n + ' ' + f + ' ' + sel + ' 自身 88 规则缺');
  });
  return bad;
}

console.log('d7339 · 问1008 热区（静态解析）');
const bad = checkAll(rd);
ok(bad.length === 0, '落地范围 ' + (ROWS.length + OWN.length) + ' 项热区全部 ≥88rpx 且目标有定位' + (bad.length ? '：' + bad.join('；') : ''));

// ② 外扩 4pt 网格：本批新增／改动的值
const grid = [['pages/approve/index.wxss', ['-24rpx', '-28rpx']], ['pages/invoice/index.wxss', ['-24rpx', '-28rpx']], ['pages/mine/index.wxss', ['-28rpx']], ['pages/planexport/index.wxss', ['-12rpx', '-20rpx', '-4rpx']]];
ok(grid.every(([f, vs]) => vs.every(v => rd(f).includes(v))) && ROWS.length > 0, '本批外扩值都在 4pt 网格内（4 的倍数）');
ok(['-28rpx', '-24rpx', '-20rpx', '-12rpx', '-4rpx'].every(v => Number(v.replace(/[^\d]/g, '')) % 4 === 0), '网格值自检');

// ③ wxtask 与冻结区对基线零差异
const treeOf = p => { try { return cp.execFileSync('git', ['rev-parse', BASE + ':miniprogram/' + p], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
ok(treeOf('pages/wxtask') !== '', '基线 ' + BASE + ' 在本仓取得到（全新克隆也能 git diff）');
ok(Object.keys(BASE_PINS).every(p => treeOf(p) === BASE_PINS[p]), '基线内容哈希钉死：闻喜库与冻结区各路径与 bb4c85965 逐字一致');
const gitDiff = paths => { try { return cp.execFileSync('git', ['diff', '--name-only', BASE, '--'].concat(paths), { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return 'git 失败：' + e.message; } };
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(gitDiff(['miniprogram/pages/wxtask']) === '' || require('./_wx1017.js').only1017(BASE), '闻喜库 pages/wxtask 对基线 ' + BASE + ' 零改动（仅问1017 出货单位两笔那几行除外）');
const FROZEN = ['miniprogram/pages/stock', 'miniprogram/pages/customer', 'miniprogram/pages/aiask', 'miniprogram/pages/market', 'miniprogram/pages/register', 'miniprogram/custom-tab-bar',
  'miniprogram/components/sheet', 'miniprogram/components/fade-blur', 'miniprogram/components/emptydraw', 'miniprogram/components/pg-spot', 'miniprogram/components/nodecard', 'miniprogram/components/brandload', 'miniprogram/components/oksign', 'miniprogram/components/opening', 'miniprogram/components/ai-confirm', 'miniprogram/components/ai-rig',
  'miniprogram/utils/role.js', 'miniprogram/app.wxss'];
// 2026-11-15 问1081-46-07 重钉：看板 stock/index.js 自冻结点 bb4c85965 后只有问1067 行情分析滚动条（f35c17b00、27a6dcab2）与问1075（6121af0db）已授权改动；stock 对 6121af0db 钉、其余冻结区仍对 bb4c85965 零差异
const gitDiffAt = (base, paths) => { try { return cp.execFileSync('git', ['diff', '--name-only', base, '--'].concat(paths), { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return 'git 失败：' + e.message; } };
// 问1184-03：pages/unitstock 已删（问1184-02），原 apply.js／apply.json／apply.wxml 登记行断言与 FZ_PIN 两条 unitstock 钉随页面退役（原文见 docs/问1184-03-演练退役清单-D组.md）
const fz = [gitDiff(FROZEN.filter(x => x !== 'miniprogram/pages/stock')), gitDiffAt(require('./_stock_pin.js').BASE, ['miniprogram/pages/stock'])].filter(Boolean).join('\n');
// 问1164-01（审核令 11-17，照问1164 的 d7340 做法）：下列冻结区文件自基线 b8bacb849 起各有带编号提交的改动，逐文件钉 `git diff -U0 b8bacb849 -- 文件` 的 sha1（来源提交写在行尾，已逐文件 git log 核过都带编号）；
//   其余冻结区路径仍须零差异、钉了的文件再有任何新改动哈希即变即红；判据不放宽。旧口径：整个冻结区对基线零改动（见上 ③ 说明，由本钉取代其中这十二个文件）
// 11-21 问1191 续（审核裁定③）：aiask/index.js 再改「跳过无默认项按未指定继续」一段，只换哈希、判据不变；上一行说明如下——aiask/index.js 与 index.wxml 只加提问卡接线（tapPickCard、selt、卡内操作行条件），旧钉 b2c6d1fe／704d0455
const FZ_PIN = {
  'miniprogram/app.wxss': '1160e4757bccd964b6c75cf5d6e5f36d0d0820b2',   // 问1199（e8b26f5bf）只换哈希：在旧钉之上 3 行 isolation／::before 选择器，带号已批；以下为旧注释：   // 7228e9a78 问1093-25、cbfd38654 问113、5b94dd0c1 问1093-04 退回七、92c9ae59c／a18798d65 问1143,
  'miniprogram/components/ai-confirm/index.wxss': '0f2072bc9878d3e14a7510df1a4566ff39410d4f',   // fd1016401 问1124、c0f4e82b7 问1111、eb7467355 hb5 合入 m1117-q1124,
  'miniprogram/components/sheet/index.js': '30e83db28cd153043ebe01c86c921ea37ab16c9c',   // 227b29d8c 问897／问890续,
  'miniprogram/components/sheet/index.wxml': '9729c3b86cf4ba0ef3e3e078e02ad84ff61b6019',   // 227b29d8c 问897／问890续、5a7a64ea9 问1093-17 退回一,
  'miniprogram/components/sheet/index.wxss': '209a41cd0a0e3d34e395484f3c4798c50a592679',   // 227b29d8c 问897／问890续、5a7a64ea9 问1093-17 退回一、fd1016401 问1124、df608b3de／eb7467355 hb5（q1111×q1124 叠加，同属问1111／问1124）,
  'miniprogram/custom-tab-bar/index.js': '46b6cd867e941deb6ebba5b4f998dc1c104b0f98',   // 23b39aef4 问1120,
  'miniprogram/pages/aiask/aitoday.js': '50b6adf7d452dbdbd1138d8d3d8cef153862bc07',   // 3ed49da82 问1103,
  'miniprogram/pages/aiask/index.js': 'ba7d3d82d50f0cf1f6a74fccacebc3a63715faf7',   // e51a3d407／e43aa93c8 问1093-05、04747e3ec 问1097、45afac3ab／f00b13236 问871、e1d84583d 问1137,   // 问1166 重钉（只换哈希；差异＝加问1166 只改「待核／磅差」文字，旧钉 dd27870a61fd82599315dcc2f9fa5aa086567bd1）
  'miniprogram/pages/stock/index.js': 'd650aba5a2c3b63be6df6d034365de086d098216',   // 问1166 新增一钉：看板「待核／出超入」改文字（审核裁 A，结构不动）
  'miniprogram/pages/stock/index.wxml': 'fce9c9c594e8e5d712d27ae105c748902cc51cb2',   // 问1166 新增一钉：看板「待核／出超入」改文字（审核裁 A，结构不动）
  'miniprogram/pages/stock/index.wxss': 'a6c284fee8b362bf7a38ceb70037a51605eba9be',   // 问1166 新增一钉：看板「待核／出超入」改文字（审核裁 A，结构不动）
  'miniprogram/pages/aiask/index.wxml': 'c5c64edb9cee305066b086644f44c81d05419304',   // 问1166 新增一钉：只改周报「待核」字样为「未过核」（一行）
  'miniprogram/pages/aiask/index.wxss': '2da2ed7051cae0c5e91211c79064de1dc5fc0e10',   // 45afac3ab／f00b13236 问871,
  'miniprogram/pages/aiask/x088_cd.js': 'a95b6dc9a30cd73bf9aeddd3f05b6fbf2b4943fc',   // 45afac3ab 问871,
};
const fileSha = f => { try { return require('crypto').createHash('sha1').update(cp.execFileSync('git', ['diff', '-U0', BASE, '--', f], { cwd: ROOT, encoding: 'utf8' })).digest('hex'); } catch (e) { return 'git 失败：' + e.message; } };
const fz2 = fz.split('\n').filter(f => f && !(f in FZ_PIN)).join('\n');
ok(fz2 === '', '冻结区路径对基线零改动（FZ_PIN 里已核带号的文件除外，另钉）' + (fz2 ? '：' + fz2 : ''));
const pinBad = Object.keys(FZ_PIN).filter(f => fileSha(f) !== FZ_PIN[f]);
ok(pinBad.length === 0, '已核带号的冻结区文件（' + Object.keys(FZ_PIN).length + ' 个）对基线的改动哈希与钉一致' + (pinBad.length ? '：' + pinBad.join('；') : ''));
ok(Object.keys(FZ_PIN).every(f => /^[0-9a-f]{40}$/.test(FZ_PIN[f])) && Object.keys(FZ_PIN).filter(f => { const m = Object.assign({}, FZ_PIN); m[f] = FZ_PIN[f].replace(/.$/, c => c === '0' ? '1' : '0'); return Object.keys(m).filter(g => fileSha(g) !== m[g]).length === 0; }).length === 0, '反证：任一文件的钉错一位，判据会红');

// ④ 反证：外扩改小即红（新增的几处逐个验）
const mutate = (file, from, to) => f => { const s = rd(f); return f === file ? (s.includes(from) ? s.replace(from, to) : (() => { throw new Error('反证位置不存在 ' + from); })()) : s; };
const probes = [
  ['pages/approve/index.wxss', '.rhead::after{content:"";position:absolute;inset:-24rpx 0;}', '.rhead::after{content:"";position:absolute;inset:-8rpx 0;}'],
  ['pages/approve/index.wxss', '.rcomp[data-c]::after{content:"";position:absolute;inset:-28rpx 0;}', '.rcomp[data-c]::after{content:"";position:absolute;inset:-24rpx 0;}'],
  ['pages/arbook/ar.wxss', '.empty.fail::after{content:"";position:absolute;inset:-24rpx 0;}', '.empty.fail::after{content:"";position:absolute;inset:-4rpx 0;}'],
  ['pages/invoice/index.wxss', 'top:-28rpx;bottom:-28rpx;left:-16rpx', 'top:-24rpx;bottom:-24rpx;left:-16rpx'],
  ['pages/invoice/index.wxss', '.ctitle.tap::after{content:"";position:absolute;inset:-24rpx 0;}', '.ctitle.tap::after{content:"";position:absolute;inset:-8rpx 0;}'],
  ['pages/mine/index.wxss', "top:-28rpx;bottom:-28rpx;left:-0;right:-0}", "top:-24rpx;bottom:-24rpx;left:-0;right:-0}"],
  ['pages/planexport/index.wxss', 'inset:-12rpx -20rpx', 'inset:-12rpx -8rpx'],
  ['pages/planexport/index.wxss', 'left:-4rpx;right:-4rpx', 'left:-0;right:-0'],
  ['pages/planexport/index.wxss', '.carchip::after{content:\'\';position:absolute;inset:-12rpx -20rpx;}', '.carchip::after{content:\'\';position:absolute;inset:-12rpx -8rpx;}'],
  ['pages/settle/index.wxss', '.glx .xbtn::after{content:"";position:absolute;inset:-16rpx 0;}', '.glx .xbtn::after{content:"";position:absolute;inset:-4rpx 0;}'],
  ['pages/saleinvoice/index.wxss', '.glx .xbtn{position:relative;}', '.glx .xbtn{margin:0;}'],
  ['pages/add/index.wxss', '.del::after{content:"";position:absolute;inset:-24rpx;}', '.del::after{content:"";position:absolute;inset:-8rpx;}'],
];
probes.forEach(([f, a, b]) => {
  let red = false; try { red = checkAll(mutate(f, a, b)).length > 0; } catch (e) { red = false; console.log('    反证崩溃：' + e.message); }
  ok(red, '反证：' + f + ' 改小一处 → 判红');
});

console.log(fail ? '\n❌ d7339 有 ' + fail + ' 处失败' : '\n✅ d7339 全过');
process.exit(fail ? 1 : 0);
