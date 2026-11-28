// d2420 · 间距丙（10-17 全站按苹果间距）：16 个页面目录的 wxss 钉死四项＋遮挡／返回／文字／溢出静态钉子
// 四项扫描由 lab/spacing_scan_sp2b.py 执行（例外表 lab/spacing_exceptions_sp2b.json）；MUT=1..12 做反证（11 删全局 .gcap-b + .gcap-b、12 页内兄弟规则压 8rpx 须报红）（7 相邻按钮间距、8 热区宽度、10 堆叠列表行去掉分隔线须重新报）
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const R = path.join(__dirname, '..'), PG = path.join(R, 'miniprogram/pages');
const SCOPE = ['losspending', 'ledgerdraft', 'sfc', 'binder', 'notices', 'reqverify', 'report', 'agreement', 'vehicle', 'profit', 'request', 'search', 'monthtrial', 'detail', 'stock', 'add', 'plan', 'planexport', 'climit', 'settle'];
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT || '';
// 工作副本：反证时在副本里改，不碰源文件
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2420-')); const TP = path.join(tmp, 'pages');
for (const p of SCOPE) cp.execSync('cp -R "' + path.join(PG, p) + '" "' + TP + '/' + p + '" 2>/dev/null || (mkdir -p "' + TP + '" && cp -R "' + path.join(PG, p) + '" "' + TP + '/' + p + '")');
fs.copyFileSync(path.join(R, 'miniprogram/app.wxss'), path.join(tmp, 'app.wxss'));   // 问1104-23：扫描器合并 app.wxss 全局兄弟选择器规则（PAGES 的上一级）
// 问1104-24：反证闸——替换必须真命中（改后与改前不同），没命中＝锚点过期、反证无效，记红退出，不许静默当通过
const invalid = (why) => { console.log('  ❌ MUT=' + MUT + ' 替换未命中（' + why + '），反证无效，记红'); process.exit(1); };
const edit = (rel, fn) => { const f = path.join(TP, rel); const a = fs.readFileSync(f, 'utf8'); const b = fn(a); if (b === a) invalid(rel); fs.writeFileSync(f, b); };
if (MUT === '1') edit('losspending/index.wxss', t => t.replace('.gt{ display:flex; align-items:center; justify-content:space-between; margin-bottom:16rpx;', '.gt{ display:flex; align-items:center; justify-content:space-between; margin-bottom:30rpx;'));   // 非 8 倍数
if (MUT === '2') edit('sfc/index.wxss', t => t.replace(/(\.page\{[^}]*?padding:16rpx )32rpx/, '$124rpx'));                                                                                  // 页面边距 ≠ 32
if (MUT === '3') edit('notices/index.wxss', t => t.replace('.prr,.nr2{ display:flex; padding:24rpx 0; border-top:.5px solid var(--sand-a4); min-height:88rpx;', '.prr,.nr2{ display:flex; padding:24rpx 0; border-top:.5px solid var(--sand-a4); min-height:60rpx;'));   // 热区 <88（问1104-24 锚点改到现行 .nr2）
if (MUT === '4') edit('sfc/index.wxss', t => t.replace('bottom:calc(24rpx + env(safe-area-inset-bottom))', 'bottom:24rpx'));                                                                  // 底部安全区
if (MUT === '5') edit('sfc/index.wxss', t => t + '\n.big{ overflow:hidden; text-overflow:ellipsis; }\n');                                                                                // 数字类省略号
if (MUT === '6') edit('sfc/index.wxss', t => t.replace(/(\.page\{[^}]*?padding:16rpx 32rpx )calc\(200rpx \+ env\(safe-area-inset-bottom\)\)/, '$10'));                              // 固定条无占位
if (MUT === '8') edit('monthtrial/index.wxss', t => t.replace(/\.marr::after\{[^}]*\}/g, ''));                                                                                         // 热区宽度不足
if (MUT === '10') edit('report/index.wxss', t => t.replace('.lr{display:flex;align-items:center;justify-content:space-between;padding:24rpx 32rpx;border-bottom:1rpx solid var(--sand-a4);', '.lr{display:flex;align-items:center;justify-content:space-between;padding:24rpx 32rpx;'));   // 堆叠列表行去掉分隔线 → lr + lr 必须被 E 报（问1104-24 锚点改到现行 var(--sand-a4)）
if (MUT === '11') { const f = path.join(tmp, 'app.wxss'); const a = fs.readFileSync(f, 'utf8'); const b = a.replace('.gcap-b + .gcap-b{ margin-left:16rpx; }', ''); if (b === a) invalid('app.wxss'); fs.writeFileSync(f, b); }   // 问1104-23：副本删全局 .gcap-b + .gcap-b，losspending×2、monthtrial/diff×1 三对须重新报 gap<16
if (MUT === '13') edit('stock/index.wxss', t => t + '\n.btv{ overflow:hidden; text-overflow:ellipsis; }\n');   // 问1184-04 裁：现行吨数字段（item.tons 绑 .btv）被加省略号须报红
if (MUT === '12') edit('losspending/index.wxss', t => t + '\n.ab.gcap-b + .ab.gcap-b{margin-left:8rpx;}\n');   // 问1104-23：页内兄弟规则压到 8rpx 须报
console.log('\n【d2420】间距丙' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
const r = cp.spawnSync('python3', [path.join(__dirname, 'spacing_scan_sp2b.py')], { env: Object.assign({}, process.env, { SPACING_PAGES: TP }), encoding: 'utf8' });
const lines = r.stdout.split('\n');
console.log(lines.filter(l => /项：|合计/.test(l)).map(l => '    ' + l).join('\n'));
ok(r.status === 0 && /合计违规 0/.test(r.stdout), '五项扫描（非 8 倍数／页边距／热区宽高 88／底部安全区／相邻可点间距 16）违规 0');
// ---- 追加静态钉子 ----
const wx = []; for (const p of SCOPE) (function w(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) w(f); else wx.push(f); } })(path.join(TP, p));
const rules = f => { const t = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); return [...t.matchAll(/([^{}@;]+?)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]); };
const num = n => (/^(\.[\w-]*\s+)*\.(big|cv|nmv|ucv|ambv|dbar-n|lna|dfd|mt|mg)$/.test(n.trim()));
// 1 固定底条的页：同目录 .page 有底部占位（calc(≥128rpx + env）），占位 ≥ 条高(≤200)+16
// 2026-10-24：点开才出的底部抽屉＋整屏遮罩不是常驻固定条，不要求页面留占位；进本表后必须自带底部安全区内边距、遮罩铺满整屏（底边含安全区）、wxml 里都是 wx:if 出现且点遮罩关闭
const DRAWERS = { 'ledgerdraft/index.wxss': { sheet: '.shd', mask: '.sc3', wxml: 'ledgerdraft/index.wxml' } };
const drawerSel = (f, sel) => { const d = DRAWERS[path.relative(TP, f)]; return !!d && sel.split(',').every(x => [d.sheet, d.mask].indexOf(x.trim().replace(/^\.lite\s+/, '')) >= 0); };
for (const [rel, d] of Object.entries(DRAWERS)) {
  const rs = rules(path.join(TP, rel)), body = sel => rs.filter(([s]) => s.split(',').some(x => x.trim() === sel)).map(r => r[1]).join(';');
  const wxml = fs.readFileSync(path.join(TP, d.wxml), 'utf8');
  ok(/padding:[^;]*calc\(\d+rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/.test(body(d.sheet)), rel + ' 抽屉 ' + d.sheet + ' 自带底部安全区内边距');
  const mk = body(d.mask);
  ok(/top:\s*0/.test(mk) && /left:\s*0/.test(mk) && /right:\s*0/.test(mk) && /bottom:[^;]*safe-area-inset-bottom/.test(mk), rel + ' 遮罩 ' + d.mask + ' 铺满整屏、底边含安全区');
  ok((wxml.match(new RegExp('class="' + d.mask.slice(1) + '"[^>]*bindtap="[a-zA-Z]+"', 'g')) || []).length >= 1 && new RegExp('class="(?:[^"]*\\s)?' + d.sheet.slice(1) + '(?:\\s[^"]*)?"').test(wxml), rel + ' 抽屉与遮罩在 wxml 里成对出现，点遮罩关闭');
}
{ // 反证：抽屉类名必须按空格分词精确匹配，shd-x／xshd 之类不算配对
  const pair = (w, sh) => new RegExp('class="(?:[^"]*\\s)?' + sh.slice(1) + '(?:\\s[^"]*)?"').test(w);
  ok(pair('<view class="sxh sxo shd">', '.shd') && pair('<view class="shd">', '.shd') && !pair('<view class="sxh shd-x">', '.shd') && !pair('<view class="xshd sxo">', '.shd'), '反证：抽屉配对按类名分词精确匹配（只有 shd-x／xshd 时判红）');
}
let nfix = 0, nbad = 0;
for (const f of wx.filter(f => f.endsWith('.wxss'))) {
  const rs = rules(f);
  const fixedBottom = rs.filter(([s, b]) => /position:\s*fixed/.test(b) && /bottom:/.test(b) && !/left:\s*-/.test(b) && !drawerSel(f, s));
  if (!fixedBottom.length) continue; nfix++;
  const pg = rs.filter(([s]) => s === '.page' || s === '.n3' || /^\.page\.v\d+$/.test(s)).map(([s, b]) => (b.match(/padding(?:-bottom)?:[^;]*calc\((\d+)rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/) || [])[1]).filter(Boolean).map(Number);   // 问347②：寄存货六页的页根类为 .n3（底部占位 212rpx＋安全区），与 .page 同样要求 ≥152
  const m = Math.max(0, ...pg);
  if (m < 152) { nbad++; console.log('     缺占位：' + path.relative(TP, f) + '（最大 ' + m + 'rpx）'); }
}
ok(nfix >= 6 && nbad === 0, '固定底条的页面都有底部占位（≥152rpx＋安全区）：共 ' + nfix + ' 个文件，缺 ' + nbad);
// 2 自定义导航页都有返回：范围内无 navigationStyle:custom 的页（有则必须有 bindtap 返回）
const cust = wx.filter(f => f.endsWith('.json') && /"navigationStyle"\s*:\s*"custom"/.test(fs.readFileSync(f, 'utf8')));
const noBack = cust.filter(f => !/back|goBack|navigateBack/i.test(fs.readFileSync(f.replace(/\.json$/, '.wxml'), 'utf8')));
ok(noBack.length === 0, '自定义导航页都有返回：范围内自定义导航页 ' + cust.length + ' 个，缺返回 ' + noBack.length);
// 3 数字类不带省略号
const ell = []; for (const f of wx.filter(f => f.endsWith('.wxss'))) for (const [s, b] of rules(f)) if (/text-overflow:\s*ellipsis/.test(b) && s.split(',').some(num)) ell.push(path.relative(TP, f) + ' ' + s);
ok(ell.length === 0, '数字类 class（big/cv/nmv/ucv/ambv/dbar-n/lna/dfd/mt/mg）不带 text-overflow:ellipsis' + (ell.length ? '：' + ell.join('；') : ''));

// 3b 数字格式化结果绑定的节点：凡 js 里由 U.tons／U.pcs／wt( 拼出的字段，wxml 里绑定它的节点，class 都不许带 ellipsis（不只按类名判断）
{
  const jsKeys = f => { const k = new Set(); for (const line of fs.readFileSync(f, 'utf8').split('\n')) for (const seg of line.split(/,\s*(?=\w+\s*:)/)) { const m = seg.match(/^\s*(?:[{(]\s*)*(\w+)\s*:/) || seg.match(/[{(]\s*(\w+)\s*:/); if (m && /U\.tons|U\.pcs|\bwt\(|\btons(?:Of|Fmt|Pieces)?\(/.test(seg)) k.add(m[1]); } return [...k]; };
  const bound = []; let nk = 0;
  for (const f of wx.filter(f => f.endsWith('.wxml'))) {
    const jf = f.replace(/\.wxml$/, '.js'); if (!fs.existsSync(jf)) continue;
    const keys = jsKeys(jf); nk += keys.length; if (!keys.length) continue;
    const wxss = f.replace(/\.wxml$/, '.wxss'); const rs = fs.existsSync(wxss) ? rules(wxss) : [];
    const ell2 = new Set(); for (const [s, b] of rs) if (/text-overflow:\s*ellipsis/.test(b)) for (const sel of s.split(',')) ell2.add(sel.trim().split(/\s+/).pop());
    const tags = fs.readFileSync(f, 'utf8').match(/<[a-z-]+\s[^>]*>[^<]*(?:\{\{[^<]*\}\}[^<]*)?/g) || [];
    for (const tg of tags) { const cls = (tg.match(/class="([^"]*)"/) || [])[1]; if (!cls) continue; const body = tg.replace(/^<[^>]*>/, ''); if (!keys.some(k => new RegExp('\\{\\{[^}]*\\b' + k + '\\b(?!\\s*\\()').test(body))) continue; for (const c of cls.replace(/\{\{[^}]*\}\}/g, ' ').split(/\s+/).filter(Boolean)) if (ell2.has('.' + c)) bound.push(path.relative(TP, f) + ' .' + c); }
  }
  ok(nk >= 3, '识别到的数字格式化字段不少于 3 个（现行函数 tons／tonsOf／tonsFmt／tonsPieces 与旧 U.tons／U.pcs／wt( 都认）：' + nk + ' 个');   // 问1184-04 裁：不设下限＝放宽，不许；格式化换了落点就改认现行函数
  ok(bound.length === 0, '数字格式化字段（tons／tonsOf／tonsFmt／tonsPieces、U.tons／U.pcs／wt(）绑定的节点，class 不带 ellipsis：识别字段 ' + nk + ' 个' + (bound.length ? '；违规：' + [...new Set(bound)].join('；') : ''));
}
// 4 范围内无横向滚动：不出现 overflow-x:scroll/auto 的整页容器
const ox = []; for (const f of wx.filter(f => f.endsWith('.wxss'))) for (const [s, b] of rules(f)) if (/^\.page(\.[\w-]+)*$/.test(s.trim()) && /overflow-x:\s*(scroll|auto)/.test(b)) ox.push(path.relative(TP, f));
ok(ox.length === 0, '页面根不做横向滚动');
// 5 闻喜库零差异
try { cp.execSync('git diff --quiet HEAD~0 -- miniprogram/pages/wxtask', { cwd: R }); ok(true, '闻喜库 pages/wxtask 工作区零改动'); } catch (e) { ok(false, '闻喜库 pages/wxtask 有改动'); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? '\n❌ d2420 红 ' + bad : '\n✅ d2420 全绿'); process.exit(bad ? 1 : 0);
