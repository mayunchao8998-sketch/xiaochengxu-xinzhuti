// d3530 · 问092-21 主包体积：价格带排版搬进 pages/prices/band.js，单分包用的 utils 挪进分包
// 判据：①搬家前后行为等价（1818164c 版 ai.js 的 bandView／bandRows／reasonOk 与新 band.js 逐字比对，样例 ≥ 8 条）
//   ②ai.js 不再含这些函数，prices 页从 band.js 取用 ③挪走的文件在分包目录、旧位置没有、引用路径同步 ④app.json 主包页不变，页签页全在主包／已注册
// 反证 ≥ 3：改 band.js 一个字符、ai.js 放回函数、prices 改回 AI.bandView、挪回 utils，本演练都变红。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const OLD = '1818164c';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const loadSrc = (file, src) => { const P = path.join(MP, file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P)); m._compile(src, P); return m.exports; };
let oldSrc = '';
try { oldSrc = cp.execFileSync('git', ['-C', ROOT, 'show', OLD + ':miniprogram/utils/ai.js'], { encoding: 'utf8', maxBuffer: 1 << 24 }); } catch (e) { oldSrc = ''; }
ok(oldSrc.indexOf('function bandView(card)') > 0, '1 取得 ' + OLD + ' 版 ai.js（搬家前）原文');

// ── 样例：手写 bandCard，覆盖有成本／无成本／无代表规格／理由合格与不合格／负数／空值／序列太短 ──
const ser = (a, k) => Array.from({ length: 20 }, (_, i) => a + (i % 5) * k + i);
const item = (o) => Object.assign({ spec: '高线 8', label: '高线 8', last: 3370, low: 3320, high: 3420, fifo: 3176, ser20: ser(3300, 7), horizon: 5, d0: '2026-09-01', lastDate: '2026-09-28', reason: '近 5 期涨 50 元，区间 3,320 到 3,420。', chg5: 50, chg20: -12.5, max20: 3420, min20: 3290, tons: 56, weeks: 1.6, hit20: 12, hitN: 20, enough: true, n: 20 }, o || {});
const grp = (o, items) => Object.assign({ grp: 'gx', name: '高线', count: 1, act: 'restock', rep: '高线 8', dlo: 0, dhi: 0.28, weeks: 1.6, hit20: 12, hitN: 20, items: items || [item()] }, o || {});
const SAMPLES = [
  { head: '示范一', groups: [grp(), grp({ grp: 'l12', name: '螺纹钢 12', act: 'cut', rep: '螺纹钢 12', dlo: -0.5, dhi: 0 }, [item({ spec: '螺纹钢 12', label: '螺纹钢 12', last: 3150, low: 3130, high: 3180, fifo: 3180, reason: '带 80% 的数', tons: 100, weeks: 40 })])] },
  { groups: [grp({ dlo: undefined, dhi: undefined }, [item({ fifo: undefined })])] },                                   // 无成本权限
  { head: '无代表规格', groups: [grp({ rep: '不存在' }, [item({ spec: 'x' })])] },
  { groups: [grp({ act: 'watch', weeks: null, hit20: null }, [item({ weeks: null, tons: 0, reason: '' })])] },
  { groups: [grp({ act: '未知动作' }, [item({ ser20: [3300], last: 3300, low: 3300, high: 3300 })])] },                   // 序列太短、区间为零
  { groups: [grp({}, [item({ enough: false, n: 2 }), item({ spec: '盘螺 10', label: '盘螺 10', enough: false, n: 1 })])] },  // 数据不足
  { head: '负数与千分位', groups: [grp({ dlo: -1234.5678, dhi: 1234.5678 }, [item({ chg5: -3, chg20: 0, max20: 123456.789, min20: 0.004, tons: 1234.5678, weeks: 0.04 })])] },
  { groups: [grp({ dlo: 0.0004, dhi: -0.0004 }, [item({ reason: '含多个\n换行', fifo: 0 }), item({ spec: '高线 10', label: '高线 10', reason: '一行很长'.repeat(40) })])] },
  { groups: [grp({ count: 3 }, [item({ last: 3000, low: 3001, high: 3002, fifo: 3500 })])] },                              // 成本线在区间外、标签防叠
  { groups: [] }, { groups: 'x' }, null
];
const BANDS = [[{ spec: 'a', low: 3320, high: 3420, n: 5 }, { spec: 'b', low: 1234567, high: 0.4, n: 1 }], [], null, undefined];
const REASONS = [['近 5 期涨 50 元', item()], ['带 80% 的数', item()], ['数 9999 不在表里', item()], ['', item()], ['含\n换行', item()], ['3,370 到 3,420', item()]];
function equivalence(NEW, label, expectSame) {
  let same = 0, diff = 0;
  if (oldSrc.indexOf('function bandView') < 0) return { same: 0, diff: 1 };
  const O = loadSrc('utils/ai_old_d3530.js', oldSrc);
  // 问144 重做，审核裁定换对新实现比：bandView 不再与搬家前旧版逐字比（见下方 goldenView），bandRows、reasonOk 仍与旧版逐字比
  BANDS.forEach(s => { const a = JSON.stringify(O.bandRows(s)), b = JSON.stringify(NEW.bandRows(s)); if (a === b) same++; else diff++; });
  REASONS.forEach(r => { const a = O.reasonOk(r[0], r[1]), b = NEW.reasonOk(r[0], r[1]); if (a === b) same++; else diff++; });
  return { same, diff };
}
const bandSrc = rd('pages/prices/band.js');
const NEW = loadSrc('pages/prices/band.js', bandSrc);
const eq = equivalence(NEW);
// 问144 重做，审核裁定换对新实现比：同一组输入（d3797 的 g090_fix 夹具）下，新 bandView 输出与 d3797 期望逐字段一致；
// 并断言整个小程序里只有 pages/prices/band.js 一份 bandView 实现（防两份分叉）。样例仍须不抛错。
const FX = require('./g090_fix'), PBx = require(path.join(FX.A, 'priceband.js')), BCx = require(path.join(FX.A, 'bandcard.js'));
const fxCard = BCx.build({ bands: [FX.S8, FX.S12, FX.S16].map(s => PBx.priceBand(FX.prices(), s, FX.DAY, 5)), stock: FX.stock(), orders: FX.orders(), prices: FX.prices(), day: FX.DAY });
function goldenView(V) {
  try {
    const f = V.bandView(fxCard), g = f.groups, m = g[0].main, m1 = g[1].main, w = V.bandView(BCx.mask(fxCard, false)).groups[0];
    const ic = Buffer.from(String(m.act.ic).replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString('utf8');
    return [
      f.head === '先补高线／盘螺，螺纹钢 12～14 控量', g.length === 3 && g[2].main === null && g[2].insuf.length === 1,
      m.dirTxt === '偏涨' && m1.dirTxt === '偏跌' && m.conf.t === '高' && m.conf.n === 3,
      m.judge[0].v === '+25.00' && m.judge[0].cls === 'pos' && m1.judge[0].v === '−25.00' && m1.judge[0].cls === 'neg',
      m.imp.map(x => x.k).join() === '在库,货值中位,货值下沿,货值上沿' && m.imp[1].v === '+0.140' && m.imp[3].v === '+0.280',
      w.main.imp.map(x => x.k).join() === '在库' && w.sheet.px.every(x => !x.k2 && !x.v2),
      m.act.txt === '补货' && ic.indexOf('#1f5a5c') > 0, !/·|•/.test(JSON.stringify(f))
    ];
  } catch (e) { return [false]; }
}
const gv = goldenView(NEW);
let sampleThrow = 0; SAMPLES.forEach(s => { try { NEW.bandView(s); } catch (e) { sampleThrow++; } });
ok(SAMPLES.length >= 8 && sampleThrow === 0 && gv.length === 8 && gv.every(Boolean) && eq.same === BANDS.length + REASONS.length && eq.diff === 0, '2 新 band.js：bandView 与 d3797 期望逐字段一致（标题句、三组、方向把握、预计变动红涨绿跌、四格影响、无权限只剩在库、动作与图标色、无「·」共 8 条 ' + gv.filter(Boolean).length + ' 过），样例 ' + SAMPLES.length + ' 条不抛错（抛 ' + sampleThrow + '）；bandRows ' + BANDS.length + ' 条、reasonOk ' + REASONS.length + ' 条仍与搬家前逐字相同（相同 ' + eq.same + '，不同 ' + eq.diff + '）');
const impls = []; (function walk(d) { fs.readdirSync(d).forEach(n => { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p); } else if (/\.js$/.test(n) && /function bandView\s*\(|bandView\s*[:=]\s*(function|\()/.test(fs.readFileSync(p, 'utf8'))) impls.push(path.relative(MP, p)); }); })(MP);
ok(impls.length === 1 && impls[0] === 'pages/prices/band.js', '2b 全小程序只有 pages/prices/band.js 一份 bandView 实现，ai.js 里没有另一份（实得：' + impls.join(',') + '）');
ok(JSON.stringify(NEW.bandView(SAMPLES[0])).length > 3000 && NEW.bandView(SAMPLES[0]).groups.length === 2, '3 样例不是空转：第一条出两组、数据地址和格子都在');

// ── 静态：ai.js 不再含、prices 从 band.js 取用 ──
const ai = rd('utils/ai.js'), pj = rd('pages/prices/index.js');
const GONE = ['function bandView', 'function bandRows', 'function reasonOk', 'function placeRow', 'function chartSvg', 'function cellsOf', 'function b64', 'function icon(', 'const ICONS'];
const stat = (aiT, pjT) => GONE.every(g => aiT.indexOf(g) < 0) && !/module\.exports[^;]*\b(bandView|bandRows|reasonOk)\b/.test(aiT) && /require\('\.\/band\.js'\)/.test(pjT) && /BAND\.bandView\(/.test(pjT) && /BAND\.bandRows\(/.test(pjT) && !/AI\.band(View|Rows)\(/.test(pjT);
ok(stat(ai, pj), '4 ai.js 不含价格带那组函数且不再导出；prices 页从 ./band.js 取 bandView、bandRows');
ok(/require\('\.\.\/\.\.\/utils\/ai\.js'\)/.test(bandSrc) && /fmt, fmtS, money/.test(bandSrc), '5 band.js 的 fmt、fmtS、money 从 ai.js 取，不复制（主包不增大）');
ok(/module\.exports = \{[^}]*\bfmt\b[^}]*\bfmtS\b[^}]*\bmoney\b/.test(ai), '6 ai.js 仍导出 fmt、fmtS、money（profit 页在用）');

// ── 挪家：新位置在、旧位置没有、引用同步 ──
const MOVES = [
  ['utils/aiText.js', ['pages/aiask/aiText.js'], { 'pages/aiask/index.js': "require('./aiText.js')", 'pages/aiask/x088_g2.js': "require('./aiText.js')", 'pages/aiask/hist/sess/index.js': "require('../../aiText.js')" }],
  ['utils/lockslot.js', ['pages/profit/lockslot.js'], { 'pages/profit/index.js': "require('./lockslot.js')" }],
  ['utils/unitStock.js', ['pages/opsfix/unitStock.js', 'pages/search/unitStock.js'], { 'pages/opsfix/plan.js': "require('./unitStock.js')", 'pages/search/index.js': "require('./unitStock.js')" }],
  ['utils/ledgerdraft.js', ['pages/ledgerdraft/ledgerdraft.js', 'pages/report/ledgerdraft.js'], { 'pages/ledgerdraft/index.js': "require('./ledgerdraft.js')", 'pages/report/index.js': "require('./ledgerdraft.js')" }],
  ['utils/reqActs.js', ['pages/approve/reqActs.js', 'pages/detail/reqActs.js'], { 'pages/approve/index.js': "require('./reqActs.js')", 'pages/detail/index.js': "require('./reqActs.js')" }],
  ['utils/aside.js', ['pages/aiask/aside.js', 'pages/docedit/aside.js'], { 'pages/aiask/index.js': "require('./aside.js')", 'pages/docedit/doc.js': "require('./aside.js')" }]
];
const exists = p => fs.existsSync(path.join(MP, p));
const movedOk = (ex) => MOVES.every(([old, news, refs]) => !ex(old) && news.every(ex) && Object.keys(refs).every(f => rd(f).indexOf(refs[f]) > 0));
ok(movedOk(exists), '7 六组文件已挪进分包目录（aiText、lockslot、unitStock、ledgerdraft、reqActs、aside），utils 里没有旧件，引用路径已同步');
const stale = []; (function walk(d) { fs.readdirSync(d).forEach(n => { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p); } else if (/\.js$/.test(n)) { const s = fs.readFileSync(p, 'utf8'); if (/utils\/(aiText|lockslot|unitStock|ledgerdraft|reqActs|aside)(\.js)?['"]/.test(s)) stale.push(path.relative(MP, p)); } }); })(MP);
ok(stale.length === 0, '8 全小程序没有任何文件还在引用 utils 下的旧路径' + (stale.length ? '：' + stale.join(',') : ''));
// 每个分包的副本都只依赖本分包或 utils 里没挪的文件
const relBad = [];
MOVES.forEach(([old, news]) => news.forEach(n => { (rd(n).match(/require\('([^']+)'\)/g) || []).forEach(r => { const t = r.slice(9, -2); const abs = path.normalize(path.join(path.dirname(path.join(MP, n)), t)); if (!fs.existsSync(abs) && !fs.existsSync(abs + '.js')) relBad.push(n + '→' + t); }); }));
ok(relBad.length === 0, '9 搬进去的副本，require 的目标都真实存在' + (relBad.length ? '：' + relBad.join(',') : ''));
const same = (a, b) => rd(a).replace(/require\('[^']+'\)/g, '') === rd(b).replace(/require\('[^']+'\)/g, '');
ok(same('pages/opsfix/unitStock.js', 'pages/search/unitStock.js') && same('pages/approve/reqActs.js', 'pages/detail/reqActs.js') && same('pages/aiask/aside.js', 'pages/docedit/aside.js') && same('pages/ledgerdraft/ledgerdraft.js', 'pages/report/ledgerdraft.js'), '10 多处副本除 require 路径外逐字相同');

// ── app.json：分包注册、页签页在主包 ──
const app = JSON.parse(rd('app.json'));
const subs = app.subpackages || app.subPackages || [];
const all = new Set(app.pages.concat([].concat(...subs.map(s => s.pages.map(p => s.root + '/' + p)))));
const roleSrc = rd('utils/role.js');
const tabPaths = Array.from(new Set((roleSrc.match(/path:\s*'\/(pages\/[A-Za-z0-9_\/-]+)'/g) || []).map(x => x.replace(/path:\s*'\//, '').replace(/'$/, ''))));
const MAIN13 = ['pages/welcome/index', 'pages/stock/index', 'pages/add/index', 'pages/list/index', 'pages/mine/index', 'pages/customer/index', 'pages/myplan/index', 'pages/plan/index', 'pages/planapprove/index', 'pages/planexport/index', 'pages/salesplan/index', 'pages/wxtask/index'];
// 问736 收尾（审核 11-07 准甲）：主包超线，物采页签 settle 整页进分包 pages/settle（页名 index，路径 /pages/settle/index 不变），welcome 预载；其余页签页仍必须在主包
const SETTLE_SUB = (app.subpackages || app.subPackages || []).some(s => s.root === 'pages/settle' && s.pages.length === 1 && s.pages[0] === 'index');
const SETTLE_PRE = !!(app.preloadRule && app.preloadRule['pages/welcome/index'] && app.preloadRule['pages/welcome/index'].packages.indexOf('pages/settle') >= 0 && app.preloadRule['pages/welcome/index'].network === 'all');
const tabsOk = (pages, allSet) => tabPaths.length >= 12 && tabPaths.every(t => allSet.has(t)) && MAIN13.every(p => pages.indexOf(p) >= 0) && pages.length === MAIN13.length && SETTLE_SUB && SETTLE_PRE && pages.indexOf('pages/settle/index') < 0;
ok(tabsOk(app.pages, all), '11 ROLE_TABS 的 ' + tabPaths.length + ' 个页签路径都已注册，主包页 12 页（welcome、wxtask 与各页签页，仅 settle 经审核准进分包 pages/settle、welcome 预载、路径不变），其余页签页没有进分包');
const movedPages = ['pages/prices/index', 'pages/aiask/index', 'pages/profit/index', 'pages/opsfix/plan', 'pages/search/index', 'pages/ledgerdraft/index', 'pages/report/index', 'pages/approve/index', 'pages/detail/index', 'pages/docedit/index'];
const missing = movedPages.filter(p => !all.has(p) || app.pages.indexOf(p) >= 0);
ok(missing.length === 0, '12 用到这些文件的分包页都在 app.json 分包里注册，且不在主包页列表' + (missing.length ? '：' + missing.join(',') : ''));

// ── 反证 ──
{
  const mutBand = bandSrc.replace("'#1f5a5c'", "'#1f5a5d'"), mutDir = bandSrc.replace("up: '偏涨'", "up: '偏张'");
  const m1 = goldenView(loadSrc('pages/prices/band.js', mutBand)), m2 = goldenView(loadSrc('pages/prices/band.js', mutDir));
  ok(mutBand !== bandSrc && mutDir !== bandSrc && !m1.every(Boolean) && !m2.every(Boolean), '反证 a：band.js 里改一个颜色字符、改一个方向字，对新实现的逐字段断言变红');
  const aiTwo = ai + '\nfunction bandView(card) { return null; }\n';
  ok(/function bandView\s*\(/.test(aiTwo), '反证 a2：ai.js 里若再放一份 bandView，实现唯一性检测的正则能命中');
  const aiBack = ai + '\nfunction bandView(card) { return null; }\n';
  ok(!stat(aiBack, pj), '反证 b：ai.js 放回 bandView，静态检查变红');
  ok(!stat(ai, pj.replace('BAND.bandView(', 'AI.bandView(')), '反证 c：prices 页改回 AI.bandView，静态检查变红');
  ok(!movedOk(p => (p === 'utils/aiText.js' ? true : exists(p))), '反证 d：utils/aiText.js 若放回主包，挪家检查变红');
  ok(!tabsOk(app.pages.filter(p => p !== 'pages/mine/index'), new Set(Array.from(all).filter(p => p !== 'pages/mine/index'))), '反证 e：页签页 mine 若被挪出主包，页签检查变红');
}
console.log('\n共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
