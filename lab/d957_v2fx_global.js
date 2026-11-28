// d957 V2 丙「动效十处」全局段（lab/v2fx.py → app.wxss「V2 动效」段）静态核：
//   生成器与 app.wxss 一致；01/02/04/08 的选择器全带页根标记（.vN.vN），客户现货（customer / pg-spot）、stock、闻喜库一律不进；
//   全部动画在 prefers-reduced-motion:no-preference 里；.lite 关位移（--fx）、关光层（--af）、关入场（--an）；
//   客户现货：wxml 相对起点零差异，wxss 只少一条没人引用的 @keyframes charin（stock 有自己那份）。
// 自带反证：D957_MUT=各键 跑一遍必须报红（不带参数跑时自动逐个跑）。
require('./rep_gate');
const fs = require('fs'), cp = require('child_process'), path = require('path');
const R = path.join(__dirname, '..'), rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const MUT = process.env.D957_MUT || '';
const BASE = 'fad9b0d';     // wv3 全局件（V2 丙前半）之后、本批之前
// 2026-10-05 wint 终版合并（用户放行）：stock/role.js/闻喜库「相对起点零差异」改为只判本批交付区间 BASE..TIP（本批止于 822971d，同下面 wxss 那条）；
//   之后已放行的库管 5 收 4（c301a33c）、看板扫光（fbf98515）不算本批；当前文件的冻结另由 d869 判。D957_TIP 可换（反证用）
const TIP = process.env.D957_TIP || '822971d';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else if (!MUT) console.log('✓ ' + m); };
const g = a => cp.execSync('git ' + a, { cwd: R }).toString();

let app = rd('miniprogram/app.wxss');
const A = '/* ==V2 动效 begin', Z = '/* ==V2 动效 end== */';
let blk = app.slice(app.indexOf(A), app.indexOf(Z) + Z.length);
if (MUT === 'nomedia') blk = blk.rg('@media (prefers-reduced-motion:no-preference){', '@media all{');
if (MUT === 'nolite') blk = blk.rg('.lite{--fx:none;}', '');
if (MUT === 'leak') blk = blk.rg('.lite{--fx:none;}', '.lite{--fx:none;}\n.page .card{animation:fxrise 440ms backwards;}');
if (MUT === 'wallet') blk = blk.rg('translateY(var(--o))', 'translateX(var(--o))');
if (MUT === 'cust') blk = blk.rg(Z, '.cu-head:active{transform:scale(.95);}\n' + Z);
ok(app.indexOf(A) > 0 && app.indexOf(Z) > app.indexOf(A), 'app.wxss 有 V2 动效段');
if (!MUT) ok(cp.spawnSync('python3', ['lab/v2fx.py', '--check'], { cwd: R }).status === 0, 'v2fx.py --check：段与生成器一致');
ok(app.indexOf(A) > app.indexOf('==V2 全局 end'), '动效段在 V2 全局段之后（.lite 变量 --af/--an 已定义）');

// 段内结构：.lite 一行 → 一个 no-preference 媒体块 → reduce 块 → 两个 keyframes
const body = blk.replace(/\/\*[\s\S]*?\*\//g, '');
const mi = body.indexOf('@media (prefers-reduced-motion:no-preference){');
ok(/\.lite\{--fx:none;\}/.test(body), '.lite 关位移／缩放（--fx:none）');
ok(mi > 0, '动画包在 prefers-reduced-motion:no-preference');
// 媒体块外（除 .lite 一行、reduce 块、keyframes）不许有规则
const outside = body.slice(0, mi).replace('.lite{--fx:none;}', '').trim();
ok(outside === '', '媒体块之前除 .lite 外没有别的规则');
let d = 0, end = -1;
for (let i = body.indexOf('{', mi); i < body.length; i++) { if (body[i] === '{') d++; else if (body[i] === '}') { d--; if (!d) { end = i; break; } } }
const inner = body.slice(body.indexOf('{', mi) + 1, end), after = body.slice(end + 1);
ok(/^\s*@media \(prefers-reduced-motion:reduce\)\{[^{}]*\{animation:none;\}\}\s*@keyframes fxrise\{[^]*\}\}\s*@keyframes fxunstack\{[^]*\}\}\s*$/.test(after), '媒体块之后只有 reduce 块（卡直接显示）和两个 keyframes');
// 所有选择器带页根标记
const sels = [];
inner.replace(/([^{}]+)\{[^{}]*\}/g, (m, s) => { s.split(',').forEach(x => sels.push(x.trim())); return m; });
const unmarked = sels.filter(s => !/^\.v(\d+)\.v\1 /.test(s));
ok(sels.length > 100 && !unmarked.length, '媒体块里 ' + sels.length + ' 个选择器都带页根标记 .vN.vN' + (unmarked.length ? '；没带的：' + unmarked.slice(0, 3).join(' | ') : ''));
// 01 扫光层、02 高光层都受 --af；04、08 入场受 --an；按下缩放受 --fx
ok(/::before\{display:var\(--af,block\);[^}]*translateX\(300%\) skewX\(-18deg\);\}/.test(inner) && /:active::before\{animation:fxsweep 900ms /.test(inner), '01 主按钮扫光 900ms（E11b：按下即起，:active 上的 fxsweep），.lite 关（--af）');
ok(/:active\{transform:var\(--fx,scale\(\.97\)\);transition:transform 120ms cubic-bezier\(\.2,0,0,1\);\}/.test(inner) && /\{transition:transform 440ms cubic-bezier\(\.2,1\.8,\.4,1\);\}/.test(inner), '01 按下 .97 → 弹回 1（问071 两条曲线）');
ok(/\.97\)\);transition:transform 120ms/.test(inner) && /\.985\)\);transition:transform 120ms/.test(inner), '02 次要胶囊 .97、整行 .985，同一条按下曲线（问071）');
ok(/\{animation:var\(--an,fxrise 440ms/.test(inner) && /:nth-child\(n\+7\)[^{]*\{animation-delay:350ms;\}/.test(inner), '04 列表卡入场错 70ms，最多 6 档，.lite 关（--an）');
ok(/\.v7\.v7 \.s-card\{animation:var\(--an,fxunstack 520ms cubic-bezier\(\.34,1\.45,\.5,1\)/.test(inner), '08 待办卡栈（add .s-card，竖排）入场弹簧 520ms，.lite 关');
ok(/\.v7\.v7 \.s-card:nth-child\(2\)\{--o:-120rpx;--sc:\.95;animation-delay:40ms;\}/.test(inner) && /\.v7\.v7 \.s-card:nth-child\(3\)\{--o:-240rpx;--sc:\.9;animation-delay:80ms;\}/.test(inner), '08 后两张先收进第一张身后（上移 120/240rpx（E11b：定稿 60/120px×2）、.95/.90），错 40ms');
ok(/@keyframes fxunstack\{from\{transform:translateY\(var\(--o\)\) scale\(var\(--sc\)\)\}to\{transform:translateY\(0\) scale\(1\)\}\}/.test(after), '08 竖向收拢（translateY），不是横向');
ok(!/\.wcard/.test(blk), '08 不再挂 mine 横排 .wcard');
ok(/@keyframes fxrise\{from\{opacity:0;transform:translateY\(36rpx\)\}/.test(after), '04 上浮 18px＝36rpx');

// 冻结面：客户现货／stock／闻喜库的类不在段里
const cuCls = new Set();
for (const p of ['miniprogram/pages/customer/index.wxml', 'miniprogram/components/pg-spot/index.wxml', 'miniprogram/pages/stock/index.wxml', 'miniprogram/pages/wxtask/index.wxml'])
  rd(p).replace(/class="([^"]*)"/g, (m, c) => { c.replace(/\{\{[\s\S]*?\}\}/g, ' ').split(/\s+/).filter(Boolean).forEach(x => cuCls.add(x)); return m; });
const shared = new Set(['card', 'page', 'lite', 'btn', 'primary', 'sec', 'row', 'v2']);
const hit = [...new Set((blk.match(/\.([A-Za-z_][\w-]*)/g) || []).map(x => x.slice(1)))].filter(c => cuCls.has(c) && !shared.has(c) && !/^v\d+$/.test(c));
// 同名类只在别页命中、靠 .vN.vN 隔开（customer、stock、wxtask 根上没有 vN）
const roots = ['pages/customer/index.wxml', 'components/pg-spot/index.wxml', 'pages/stock/index.wxml', 'pages/wxtask/index.wxml'].map(p => rd('miniprogram/' + p).match(/<view class="([^"]*)"/)[1]);
ok(roots.every(r => !/(^|\s)v\d+(\s|$)/.test(r)), '客户现货、pg-spot、看板、闻喜库根上都没有页根标记 vN（段里的规则够不着）');
const leak = [...blk.matchAll(/(^|[,}\n])\s*(\.(?!v\d)[\w-]+[^{,]*)\{/g)].map(m => m[2]).filter(s => !/^\.lite$/.test(s.trim()));
ok(!leak.length, '段里没有不带页根标记的规则（除 .lite 变量行）' + (leak.length ? '：' + leak.slice(0, 2).join(' | ') : ''));
console.log((hit.length ? '  （同名类 ' + hit.join(' ') + ' 在冻结页也有，已由 .vN.vN 隔开）' : '').trim() || '');

// 客户现货首屏：wxml 零差异；wxss 只少 @keyframes charin
if (!MUT) {
  // 用户 10-12 令授权的唯一差异：客户页 / pg-spot 的 wxml 各多恰好一行 fade-blur 挂载（先断言恰好一处再剔除后逐字对起点）；js 仍零差异
  const FMNT = '<fade-blur bar="{{true}}" anchor="156" after="120" />\n';
  const wxOk = ['miniprogram/pages/customer/index.wxml', 'miniprogram/components/pg-spot/index.wxml'].every(f => { const t = fs.readFileSync(path.join(R, f), 'utf8'); return t.split(FMNT).length === 2 && t.replace(FMNT, '') === g('show ' + BASE + ':' + f); });
  ok(wxOk && g('diff ' + BASE + ' --stat -- miniprogram/pages/customer/index.js miniprogram/components/pg-spot/index.js').trim() === '', '客户现货 wxml（除授权的一行渐进模糊挂载）／js 相对起点零差异');
  // 合进 V2 乙（客户现货换皮，首屏快照不变）后：本件自己的改动只看 BASE..822971d 这一段；当前文件里 charin 不许回来
  ok(!/@keyframes charin\b/.test(rd('miniprogram/pages/customer/index.wxss') + rd('miniprogram/components/pg-spot/index.wxss')), '客户现货 wxss 里 @keyframes charin 已不在');
  const dl = g('diff ' + BASE + ' 822971d -U0 -- miniprogram/pages/customer/index.wxss miniprogram/components/pg-spot/index.wxss').split('\n').filter(l => /^[+-](?![+-])/.test(l));
  ok(dl.length === 2 && dl.every(l => /^-@keyframes charin\{/.test(l)) , '客户现货 wxss 只删了两份 @keyframes charin（' + dl.length + ' 行）');
  const cuNow = rd('miniprogram/pages/customer/index.wxss') + rd('miniprogram/components/pg-spot/index.wxss') + rd('miniprogram/pages/customer/index.wxml') + rd('miniprogram/components/pg-spot/index.wxml');
  ok(!/charin/.test(cuNow), '客户现货里已无人引用 charin');
  ok(/@keyframes charin/.test(rd('miniprogram/pages/stock/index.wxss')), 'stock 的 charin 原样留着（stock 不动）');
  ok(g('diff ' + BASE + ' ' + TIP + ' --stat -- miniprogram/pages/stock miniprogram/utils/role.js miniprogram/pages/wxtask miniprogram/pages/millstock').trim() === '', 'stock、role.js、闻喜库本批（' + BASE + '..' + TIP + '）零差异');
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(g('diff 117d150 --stat -- miniprogram/pages/millstock').trim() === '' && require('./_wx1017.js').zeroOr1017('117d150'), '闻喜库相对 117d150 零差异（wxtask 仅问1017 出货单位两笔那几行除外）');
  // 2026-10-25：docchain 挪进 pages/detail/docchain（主包瘦身），起点改 e1d1b1d3（问113-C/D/I 改过圆角／字号），用内容逐字比对；nodecard 仍对 BASE 零差异，判定不放宽
  ok(g('diff ' + BASE + ' -- miniprogram/components/nodecard').trim() === '' && require('./_docchain_pin.js').diff('e1d1b1d3') === '', 'docchain、nodecard 零差异（没有可删的死样式，nodecard 闻喜库也用）');
}

if (MUT) { console.log(bad ? 'RED' : 'GREEN'); process.exit(0); }
console.log('\n══ 反证 ══');
for (const k of ['nomedia', 'nolite', 'leak', 'cust', 'wallet']) {
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D957_MUT: k }), encoding: 'utf8' });
  const red = /RED\s*$/.test(r.stdout.trim());
  if (!red) bad++;
  console.log((red ? '✓ ' : '✗ ') + k + ' 改坏后' + (red ? '报红' : '没报红'));
}
console.log(bad ? '✗ d957 有 ' + bad + ' 处' : '✅ d957 全过');
process.exit(bad ? 1 : 0);
