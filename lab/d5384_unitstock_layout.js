// 问384 寄存货全节点界面（长名溢出／长数出页宽／规格名相叠／明细坞压行／热区／planexport 撑破页边）：静态针脚。
// 用法：node lab/d5384_unitstock_layout.js          跑全部针脚，再逐条做反证（改回→必须红）
//       node lab/d5384_unitstock_layout.js --bug     套全部反证改动，应红并以 1 退出
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '..', 'miniprogram', 'pages');
const FILES = {
  mi: 'add-tool/sheets/manualin-sheet/index.wxss', imp: 'import/index.wxss', pe: 'planexport/index.wxss'
};
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(P, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const num = function (s, prop) { const m = s.match(new RegExp('(?:^|[;\\s])' + prop + ':\\s*(\\d+)rpx')); return m ? +m[1] : 0; };
const PINS = [
  ['手动录入：长库房名／供货方名换行不溢出（384-1）', function (f) { const r = rule(f.mi, '.fv'); return /white-space:\s*normal/.test(r) && /word-break:\s*break-all/.test(r) && /min-width:\s*0/.test(rule(f.mi, '.fv')) && /min-height:\s*96rpx/.test(rule(f.mi, '.fr')) ? '' : '.fv 未换行或 .fr 仍定高'; }],
  ['导入：数格长数不拆数、放不下折行（384-2／问395作图核2）', function (f) { return /white-space:\s*nowrap/.test(rule(f.imp, '.sv')) && !/break-all/.test(rule(f.imp, '.sv')) && /flex-wrap:\s*wrap/.test(rule(f.imp, '.srow')) && /min-width:\s*0/.test(rule(f.imp, '.si')) ? '' : '.sv 仍会拆数或 .srow 放不下不折行'; }],
  ['导入：车牌／吨数行可换行（384-2）', function (f) { return /flex-wrap:\s*wrap/.test(rule(f.imp, '.n1')) && /word-break:\s*break-all/.test(rule(f.imp, '.nw')) ? '' : '.n1／.nw 未防出页宽'; }],
  ['导入：长规格名整行显示不相叠（384-3）', function (f) { const r = rule(f.imp, '.n2l'); return /flex-wrap:\s*wrap/.test(rule(f.imp, '.n2')) && !/nowrap/.test(r) && !/text-overflow:\s*ellipsis/.test(r) ? '' : '.n2l 仍单行省略或 .n2 不换行'; }],
  ['热区：导入选择行 ≥88rpx（384-5）', function (f) { return num(rule(f.imp, '.v'), 'min-height') >= 88 ? '' : '.v 低于 88'; }],
  ['热区：planexport 司机／车牌输入 ≥88rpx', function (f) { return num(rule(f.pe, 'input.pfixw'), 'height') >= 88 ? '' : 'pfixw 低于 88'; }],
  ['planexport：提货单不向外撑破页边（384 另）', function (f) { return /\.bp\{\s*margin:\s*0 0 16rpx !important/.test(f.pe) && !/\.bp\{[^}]*-40rpx/.test(f.pe) ? '' : '.bp 仍有负外边距'; }]
];
// 反证改动：锚点必须命中现行原文、replace 前后文本必不同；未命中记入 MISS，整份判红（防样式压缩后反证悄悄失效）
const MISS = [];
const rp = function (f, k, from, to, tag) { const before = f[k]; if (before.indexOf(from) < 0) { MISS.push(tag + '：锚点未命中 ' + from); return; } f[k] = before.replace(from, to); if (f[k] === before) MISS.push(tag + '：replace 前后文本相同'); };
const BUGS = [
  function (f) { rp(f, 'mi', 'white-space:normal; word-break:break-all;', 'white-space:nowrap;', '反证1'); },
  function (f) { rp(f, 'imp', 'white-space:nowrap;font-variant-numeric:tabular-nums;}', 'word-break:break-all;font-variant-numeric:tabular-nums;}', '反证2'); },
  function (f) { rp(f, 'imp', 'flex-wrap: wrap;row-gap:16rpx;', '', '反证3'); },
  function (f) { rp(f, 'imp', '.n1{display:flex;align-items:center;flex-wrap:wrap;', '.n1{display:flex;align-items:center;', '反证4'); },
  function (f) { rp(f, 'imp', 'color:var(--gray);white-space:normal;word-break:break-all;}', 'color:var(--gray);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}', '反证5'); },
  function (f) { rp(f, 'imp', 'min-height:96rpx; display:flex;', 'display:flex;', '反证7'); },
  function (f) { rp(f, 'pe', 'height:88rpx;min-height:88rpx;', 'height:60rpx;', '反证14'); },
  function (f) { rp(f, 'pe', '.bp{margin:0 0 16rpx !important;}', '.bp{margin:0 -40rpx 16rpx !important;}', '反证15'); }
];
const run = function (f) { return PINS.map(function (p) { return [p[0], p[1](f)]; }); };
if (process.argv.indexOf('--bug') >= 0) {
  const f = rd(); BUGS.forEach(function (b) { b(f); });
  if (MISS.length) { console.log('d5384 反证锚点失效：' + MISS.join('；')); process.exit(1); }
  const bad = run(f).filter(function (r) { return r[1]; });
  console.log('反证：' + bad.length + '/' + PINS.length + ' 针变红' + (bad.length ? '：' + bad.map(function (r) { return r[0]; }).join('；') : ''));
  process.exit(bad.length ? 1 : 0);
}
const res = run(rd()); let fail = 0;
res.forEach(function (r) { console.log((r[1] ? '❌ ' : '✅ ') + r[0] + (r[1] ? '：' + r[1] : '')); if (r[1]) fail++; });
if (fail) { console.log('d5384 红 ' + fail + ' 针'); process.exit(1); }
let ok = 0;
BUGS.forEach(function (b, i) { MISS.length = 0; const f = rd(); b(f); if (MISS.length) { console.log('❌ 反证 ' + (i + 1) + ' ' + MISS.join('；')); return; } const bad = run(f).filter(function (r) { return r[1]; }); if (bad.length) ok++; else console.log('❌ 反证 ' + (i + 1) + ' 未变红'); });
if (ok !== BUGS.length) { console.log('d5384 反证不全'); process.exit(1); }
console.log('d5384 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
