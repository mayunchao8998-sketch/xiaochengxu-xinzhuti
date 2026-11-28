// 问267 改后落地守卫：主按钮定稿黑（11-02 问419 横扫后同向重钉为青瓷染色玻璃）、分段走 问329 共用类、成功/票面/封面卡中性化
// 每项一条断言；每条另做「还原旧写法必须报红」的反证（内存里改，不写盘）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..', 'miniprogram', 'pages');
var rd = function (p) { return fs.readFileSync(path.join(root, p), 'utf8'); };
var bad = 0, n = 0;
function ok(name, cond) { n++; if (!cond) { bad++; } console.log('  ' + (cond ? '✅' : '❌') + ' ' + name); }
// 取某选择器所在整行（忽略注释）
function rule(src, sel) { var out = []; src.split('\n').forEach(function (l) { if (l.indexOf(sel + '{') === 0 || l.indexOf(sel + ' {') === 0) out.push(l); }); return out.join('\n'); }
// 问419 清红二1102 项4：主钮由定稿黑改青瓷染色玻璃（同 8bf01582）。CEL(s, sel)：该选择器起行的规则至少一条为青瓷 G＋cel-ink 字，且没有一条再带黑底（sand-12／#21201C／#3A3935／ondark）
var G = /linear-gradient\(180deg,rgba\(255,255,255,\.45\),rgba\(255,255,255,0\) 55%\),linear-gradient\(160deg,rgba\(176,214,203,\.7\),rgba\(214,230,224,\.85\)\)/;
// 问1044 起主钮底为中性液态玻璃 var(--g1)（或青瓷染色玻璃），字色 var(--cel-ink)（#4A4F4E，下面另钉令牌值）；三选一，黑底仍一律不许
// 按页钉死（问1081-38-17）：不再「三选一任一即过」。各页现行主钮底各是哪一种，在 checks 里逐条写明（G＝青瓷染色玻璃；G1＝中性液态玻璃 var(--g1)；CY＝K 系列青瓷 158deg .34）：
//   settle .apply,.tri3-btn＝G1；settle .apply／.v2 .apply＝G；saleinvoice .cap.main 与 .v29 .cap.main／.apply＝G；prices .cap.main＝CY、.v23 .cap.main＝G；binder .save 与 .v9 .save＝G；import .kbtn＝G。
var FILLS = { G: G, G1: /background:var\(--g1\)/, CY: /linear-gradient\(158deg,rgba\(92,170,172,\.34\)/ };
var SELX = function (sel) { return sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/,\s*/g, ',\\s*'); };   // 选择器列表里逗号后的空格容忍（wxss 已压紧）
var BLK = /var\(--sand-12\)|#21201C|#3A3935|var\(--ondark\)/;
function CEL(s, sel, kind) { var FILL = FILLS[kind]; if (!FILL) throw new Error('CEL 必须指明底的种类 G／G1／CY：' + sel); var re = new RegExp('(^|\\n)' + SELX(sel) + '\\s*\\{([^}]*)\\}', 'g'), m, hit = 0, blk = 0; while ((m = re.exec(s))) { if (FILL.test(m[2]) && /color:var\(--cel-ink\)/.test(m[2])) hit++; if (BLK.test(m[2])) blk++; } return hit > 0 && blk === 0; }
var UNG = function (t, sel) { var re = new RegExp('((^|\\n)' + SELX(sel) + '\\s*\\{[^}]*)background:(?:' + G.source + '|var\\(--g1\\)|linear-gradient\\(158deg,rgba\\(92,170,172,\\.34\\)[^;}]*)'); return t.replace(re, '$1background:var(--sand-12)'); };
var checks = [
  ['1 任务中心分段用 segt/segi', function (w, s) { return /segt/.test(w) && /segi/.test(w) && !/\.seg\s*\.si\.on[^}]*--k/.test(s); }, 'taskcenter/index.wxml', 'taskcenter/index.wxss'],
  ['2 授权页分段用 segt/segi', function (w) { return /segt/.test(w) && /segi/.test(w); }, 'aigrant/index.wxml', 'aigrant/index.wxss'],
  ['3 记忆页页签用 segt/segi', function (w) { return /segt/.test(w) && /segi/.test(w); }, 'aimem/index.wxml', 'aimem/index.wxss'],
  ['5 交易列表分段用 segt/segi', function (w) { return /segt/.test(w) && /segi/.test(w); }, 'aitrade/list.wxml', 'aitrade/list.wxss'],
  ['6 统计页分段用 segt/segi', function (w) { return /segt/.test(w) && /segi/.test(w); }, 'aistats/index.wxml', 'aistats/index.wxss'],
  ['8 结算 记入差异/回填 青瓷（问419）', function (w, s) { return CEL(s, '.apply,.tri3-btn', 'G1') && CEL(s, '.apply, .v2 .apply', 'G'); }, 'settle/index.wxml', 'settle/index.wxss'],
  ['8 开票回填 .cap.main 青瓷（问419）', function (w, s) { return CEL(s, '.cap.main', 'G') && CEL(s, '.v29.v29 .cap.main, .v29.v29 .apply', 'G'); }, 'saleinvoice/index.wxml', 'saleinvoice/index.wxss'],
  ['9 指导价成功横幅无染色、保存键青瓷（问419）', function (w, s) { return /\.okbanner\.tint\{\s*background:transparent/.test(s) && CEL(s, '.cap.main', 'CY') && CEL(s, '.v23.v23 .cap.main, .lite.v23.v23 .cap.main', 'G') && /(^|\n)\.lite\.v23\.v23 \.cap\.main\{\s*background:#D6E6E0/.test(s); }, 'prices/index.wxml', 'prices/index.wxss'],
  ['10 开票票面卡白色中性', function (w, s) { return /问267-10/.test(s) && /\.tbuyer,\.ticket \.nv,\.tbig,\.dtitle\{\s*color:var\(--sand-12\)/.test(s); }, 'saleinvoice/index.wxml', 'saleinvoice/index.wxss'],
  ['12 入口图标中性灰', function (w, s) { return /\.menucard \.mic\{ filter:grayscale/.test(s); }, 'add/index.wxml', 'add/index.wxss'],
  ['13 装订主按钮青瓷（问419）', function (w, s) { return CEL(s, '.save', 'G') && CEL(s, '.v9.v9 .save:not(.wht):not(.dg)', 'G'); }, 'binder/index.wxml', 'binder/index.wxss'],
  ['7 导入页按钮族青瓷（问419）', function (w, s) { return CEL(s, '.kbtn', 'G') && /(^|\n)\.lite \.kbtn\{\s*background:#D6E6E0/.test(s); }, 'import/index.wxml', 'import/index.wxss']
];
console.log('【d5120】问267 落地守卫');
checks.forEach(function (c) { var w = rd(c[2]), s = rd(c[3]); ok(c[0], c[1](w + '\n' + s, s)); });

// 项 1/2/3/5/6 选中态样式值：共用类 .segi.on 必须是 sand-12 字＋白渐变底，不得带青瓷 token；各页 wxss 不得另写青瓷选中态
console.log('\n══ 分段选中态样式值 ══');
var appw = fs.readFileSync(path.join(root, '..', 'app.wxss'), 'utf8');
var onRule = (appw.split('\n').filter(function (l) { return l.indexOf('.segi.on,.segc.on{') === 0; })[0]) || '';
ok('共用 .segi.on 字色 sand-12、字重 600', /color:var\(--sand-12\)/.test(onRule) && /font-weight:600/.test(onRule));
ok('共用 .segi.on 白渐变底', /linear-gradient\(180deg,rgba\(255,255,255,\.98\)/.test(onRule));
ok('app.wxss 令牌 --cel-ink 值＝#4A4F4E（青底字统一深灰，问1061-02）', /--cel-ink:\s*#4A4F4E/i.test(appw));
ok('共用 .segi.on 不含青瓷 token', !/--k|--cel|#5E785E|#486048/.test(onRule));
['taskcenter', 'aigrant', 'aimem', 'aitrade/list', 'aistats'].forEach(function (pg) {
  var wxml = rd(pg + (pg.indexOf('/') > 0 ? '.wxml' : '/index.wxml')), wxss = rd(pg + (pg.indexOf('/') > 0 ? '.wxss' : '/index.wxss'));
  var onsel = wxss.split('\n').filter(function (l) { return /\.(segi|segc|si|tb|tab|pill)[a-z]*\.on/.test(l) && /--k[bsc]|--cel-|#5E785E|#486048/.test(l); });
  ok(pg + ' 页内没有青瓷选中态规则（' + onsel.length + ' 条）', onsel.length === 0);
  ok(pg + ' wxml 选中项挂 segi＋on', /segi[^"']*\{\{[^}]*'on'/.test(wxml));
});
console.log('\n══ 反证：把关键写法改回旧样，目标项必须报红 ══');
var rev = [
  ['1', 'taskcenter/index.wxml', function (t) { return t.replace(/segt/g, 'segx'); }, 0, 'taskcenter/index.wxss'],
  ['8 撤修 tri3-btn 改回黑', 'settle/index.wxss', function (t) { return UNG(t, '.apply,.tri3-btn'); }, 5],
  ['8 撤修 .apply 改回黑', 'settle/index.wxss', function (t) { return UNG(t, '.apply, .v2 .apply'); }, 5],
  ['8 撤修 开票 .cap.main 改回黑', 'saleinvoice/index.wxss', function (t) { return UNG(t, '.cap.main'); }, 6],
  ['9 撤修 指导价 .v23 .cap.main 改回黑', 'prices/index.wxss', function (t) { return UNG(t, '.v23.v23 .cap.main, .lite.v23.v23 .cap.main'); }, 7],
  ['13 撤修 装订 .save 改回黑', 'binder/index.wxss', function (t) { return UNG(t, '.save'); }, 10],
  ['7 撤修 导入 .kbtn 改回黑', 'import/index.wxss', function (t) { return UNG(t, '.kbtn'); }, 11],
  ['13 旧反证 装订 .save 换深绿', 'binder/index.wxss', function (t) { return t.replace(/(\.save\{[^}]*)color:var\(--cel-ink\)/, '$1color:var(--ondark)'); }, 10],
  ['12', 'add/index.wxss', function (t) { return t.replace('filter:grayscale', 'filter:none'); }, 9]   // 问419 项4 顺手：原下标 10 指到装订项、反证落空，改指本项 12（更严）
];
rev.forEach(function (r) {
  var idx = r[3], c = checks[idx], f = c[2], w, s;
  var orig = rd(r[1]);
  var mod = r[2](orig);
  var changed = mod !== orig;
  var w0 = r[1].indexOf('.wxml') > 0 ? mod : rd(c[2]), s0 = r[1].indexOf('.wxss') > 0 ? mod : rd(c[3]);
  if (r[4]) { var o2 = rd(r[4]); w0 = mod; s0 = o2.replace(/segt/g, 'segx'); }
  var res = c[1](w0 + '\n' + s0, s0);
  ok('反证 ' + r[0] + ' 报红（改动生效=' + changed + '）', changed && !res);
});
if (bad) { console.log('\n❌ d5120 有 ' + bad + ' 处不对'); process.exit(1); }
console.log('\n✅ d5120 全绿（' + n + ' 项）');
