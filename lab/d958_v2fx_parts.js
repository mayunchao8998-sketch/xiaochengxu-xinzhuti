// d958 V2 丙「动效十处」组件／页内各件：06 详情状态行、07 半屏壳、09 深色封面光带、10 底栏胶囊（设计 a23b3d6 盘点表）。
//   每件：动画在 prefers-reduced-motion:no-preference 里，.lite 有降级；07 壳的开／收（320ms 后摘节点、lite 直接摘）跑真 js；
//   06 状态真变了才放（首次进页不放；变通过／完成＝fxok，退回＝fxbk）跑真 _applyState。
// 自带反证：D958_MUT=各键 跑一遍必须报红（不带参数跑时自动逐个跑）。
require('./rep_gate');
const fs = require('fs'), cp = require('child_process'), path = require('path');
const R = path.join(__dirname, '..'), MP = path.join(R, 'miniprogram'), rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const MUT = process.env.D958_MUT || '';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else if (!MUT) console.log('✓ ' + m); };
const nc = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
// 取某个 @media 块的内容
function media(css, q) {
  const out = []; let i = 0;
  while ((i = css.indexOf('@media (' + q + ')', i)) >= 0) {
    let d = 0, j = css.indexOf('{', i), st = j;
    for (; j < css.length; j++) { if (css[j] === '{') d++; else if (css[j] === '}') { d--; if (!d) break; } }
    out.push(css.slice(st + 1, j)); i = j;
  }
  return out.join('\n');
}
const NP = 'prefers-reduced-motion:no-preference';
// 去掉所有 no-preference 媒体块后剩下的
function strip(css, q) { let s = css, i; while ((i = s.indexOf('@media (' + q + ')')) >= 0) { let d = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (!d) break; } } s = s.slice(0, i) + s.slice(j + 1); } return s; }
const outsideAnim = css => { const s = strip(nc(css), NP).replace(/animation:rmin 180ms ease both;/g, ''); return /[{;\s]animation:\s*(?!none)[\w-]/.test(s.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')); };

// ── 10 底栏胶囊 ──
let tb = rd('custom-tab-bar/index.wxss');
if (MUT === 'tab') tb = tb.rg('.pillwrap.moving .pillg { animation: fxstretch', '.pillwrap.moving .pillg { animation: nothing');
const tbm = media(nc(tb), NP);
ok(/\.pillwrap\.moving \{ animation: fxslide 420ms cubic-bezier\(\.34,1\.45,\.5,1\); \}/.test(tbm), '10 胶囊滑动 420ms 弹簧（E11b：关键帧 fxslide，每段弹簧），在 no-preference 里');
ok(/\.pillwrap\.moving \.pillg \{ animation: fxstretch 420ms/.test(tbm) && /@keyframes fxstretch \{ 0% \{ transform: scaleX\(1\); \} 38% \{ transform: scaleX\(1\.2\); \}/.test(tb), '10 途中拉长 1.2 倍');
ok(/\.lite \.pillwrap\.moving \{ animation: none; \}/.test(tbm) && /\.lite \.pillwrap\.moving \.pillg \{ animation: none; \}/.test(tbm), '10 .lite 直接切换');
ok(!/\.pillwrap\.moving\s*\{\s*transition/.test(strip(nc(tb), NP)), '10 媒体块外不再有胶囊过渡（减弱动态效果直接切换）');
ok(/class="bar vt \{\{lite \? 'lite' : ''\}\}/.test(rd('custom-tab-bar/index.wxml')), '10 底栏根带 lite');
const app = JSON.parse(rd('app.json'));
ok(app.tabBar && app.tabBar.custom === true, '底栏仍是自定义底栏（页签数和顺序不归本批）');

// ── 07 半屏壳 ──
let sw = rd('components/sheet/index.wxss'), sx = rd('components/sheet/index.wxml'), sj = rd('components/sheet/index.js');
if (MUT === 'sheetjs') sj = sj.rg('if (this.data.lite) { this.setData({ vis: false, out: false }); return; }', '');
if (MUT === 'sheetcss') sw = sw.rg('.sheet{ animation:fxsheetup', '.sheet{ animation:sheetup');
const swm = media(nc(sw), NP);
ok(/\.sheet\{ animation:fxsheetup 460ms cubic-bezier\(\.25,\.9,\.3,1\) both; \}/.test(swm) && /@keyframes fxsheetup\{ 0%\{ transform:translateY\(100%\); \} 72%\{ transform:translateY\(-14rpx\); \}/.test(sw), '07 弹簧升起 460ms、过冲 7px（14rpx）');
ok(/\.sheet\.out\{[^}]*animation:fxsheetdown 320ms cubic-bezier\(\.25,\.9,\.3,1\)/.test(swm) && /\.sheet-mask\.out\{[^}]*animation:fxmaskout 320ms/.test(swm), '07 收起同曲线反向 320ms');
ok(/\.sheet-mask\{ animation:fxmaskin 460ms/.test(swm) && /@keyframes fxmaskin\{ from\{ opacity:0; \} to\{ opacity:1; \} \}/.test(sw), '07 遮罩只做 opacity 淡入');
ok(!/\.sheet-mask\s*\{[^}]*backdrop-filter\s*:\s*blur/.test(sw) && !/\.sheet-mask[^{]*\{[^}]*background\s*:\s*rgba\(36,40,44/.test(sw), '07→问142 半屏遮罩无模糊、无压暗（原 8px 模糊已撤）');
ok(/\.sheet\.lite, \.sheet-mask\.lite\{ animation:none; \}/.test(swm), '07 .lite 直接出现');
ok(!outsideAnim(sw), '07 媒体块外没有动画（减弱动态效果直接显示末态）');
ok(/\.sheet-mask\.out, \.sheet\.out\{ visibility:hidden; pointer-events:none; \}/.test(sw), '07 减弱动态效果下收起直接隐去，收起中不接点击');
ok(/<scroll-view scroll-y class="sheet-sc">/.test(sx) && /\.sheet\{[^}]*padding-bottom:env\(safe-area-inset-bottom\)/.test(sw) && /\.sheet-act\{[^}]*env\(safe-area-inset-bottom\)/.test(sw), '07 壳滚动区与安全区照旧（d478）');
// 2026-10-17 审核：N16（a613a1bb 半屏 pull 款）mask 多一个 tall 类
ok((sx.match(/wx:if="\{\{vis\}\}"/g) || []).length === 2 && /class="sheet-mask \{\{out \? 'out' : ''\}\} \{\{lite \? 'lite' : ''\}\}( \{\{tall \? 'tall' : ''\}\})?"/.test(sx), '07 mask／sheet 由 vis 挂，带 out、lite');
// 跑真 js
function mkSheet(lite, show) {
  let opts; const timers = [];
  new Function('require', 'Component', 'setTimeout', 'clearTimeout', sj)(() => ({ modal() {} }), o => { opts = o; }, (f, ms) => { timers.push({ f, ms }); return timers.length; }, i => { if (timers[i - 1]) timers[i - 1].f = null; });
  const inst = { data: Object.assign({ lite, show }, opts.data), setData(o) { Object.assign(this.data, o); }, triggerEvent() {} };
  Object.assign(inst, opts.methods);
  const set = v => { inst.data.show = v; opts.observers.show.call(inst, v); };
  const tick = () => { const t = timers.splice(0); t.forEach(x => x.f && x.f()); return t.map(x => x.ms); };
  opts.lifetimes.attached.call(inst);
  return { inst, set, tick };
}
{
  const a = mkSheet(false, false);
  a.set(true); const s1 = Object.assign({}, a.inst.data);
  a.set(false); const s2 = Object.assign({}, a.inst.data); const ms = a.tick(); const s3 = Object.assign({}, a.inst.data);
  ok(s1.vis && !s1.out, '07 开：vis=true');
  ok(s2.vis && s2.out && ms[0] === 320 && !s3.vis && !s3.out, '07 收：先挂 out 放 320ms，再摘节点');
  const b = mkSheet(false, false); b.set(true); b.set(false); b.set(true); b.tick();
  ok(b.inst.data.vis && !b.inst.data.out, '07 收起途中又打开：不被摘掉');
  const c = mkSheet(true, false); c.set(true); c.set(false);
  ok(!c.inst.data.vis && !c.inst.data.out, '07 .lite：直接摘，不等 320ms');
  const d = mkSheet(false, true);
  ok(d.inst.data.vis === true, '07 宿主一挂上就 show=true：直接显示');
}

// ── 09 深色封面光带 ──
for (const [f, sel, lite] of [['components/usercard/index.wxss', '.wk::after', '.wk.lite::after']]) {
  let css = rd(f);
  if (MUT === 'shine' && f.indexOf('usercard') > 0) css = css.rg('animation:fxshine 6s ease-in-out 18s 3 both', 'animation:fxshine 6s ease-in-out infinite both');
  const m = media(nc(css), NP);
  ok(m.indexOf(sel + '{') >= 0 && /width:42%;[^}]*rgba\(255,255,255,\.42\)[^}]*animation:fxshine 6s ease-in-out 3 both/.test(m.replace(' 18s 3 both', ' 3 both')) && (f.indexOf('usercard') < 0 || /ease-in-out 18s 3 both/.test(m)), '09 ' + f + '：42% 光带、6 秒一遍、只 3 遍' + (f.indexOf('usercard') >= 0 ? '、工牌封面 18 秒后才扫（P098）' : ''));
  ok(new RegExp(lite.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{\\s*display:none;\\s*animation:none;\\s*\\}').test(m), '09 ' + f + '：.lite 无光带');
  ok(/@keyframes fxshine\{ 0%\{ transform:translateX\(-130%\) skewX\(-16deg\); \} 42%,100%\{ transform:translateX\(330%\) skewX\(-16deg\); \} \}/.test(css), '09 ' + f + '：扫完停在框外');
  ok(!outsideAnim(css), '09 ' + f + '：媒体块外没有光带动画');
}
ok(/\.wk\{\s*position:relative;\s*overflow:hidden;/.test(rd('components/usercard/index.wxss')), '09 光带裁在封面里');

// ── 06 详情状态行 ──
let dw = rd('pages/detail/index.wxss'), dx = rd('pages/detail/index.wxml'), dj = rd('pages/detail/index.js');
if (MUT === 'st06css') dw = dw.rg('62%{ transform:scale(1.25)', '62%{ transform:scale(1)');
if (MUT === 'st06') dj = dj.rg("if (prevCode && prevCode !== st.code)", 'if (prevCode !== st.code)');
const dwm = media(nc(dw), NP);
ok((dx.match(/<view class="st1 \{\{stRow\.fx\}\}"><view class="stdot \{\{stRow\.dot\}\}">/g) || []).length === 4 && !/<view class="st1">/.test(dx), '06 四处状态行都挂 fx');
ok((dx.match(/class="strow"/g) || []).length === 4, '06 class="strow" 原样（d163）');
// 10-05 修件 依据：派活三「.st1.fxok/.fxbk 金色光晕胶囊改成规格 05 §1② 的无底圆点＋文字」——黄／绿／红玻璃层与光扫撤掉，只留圆点弹出；下面改为断言「没有底层、没有光扫」，弹出与 lite 断言原样保留
ok(!/\.st1\.fx(ok|bk)::(before|after)/.test(nc(dw)) && !/fxfa|fxfb|fxsweep6/.test(nc(dw)) && !/\.st1\.fx(ok|bk)\{[^}]*(background|border-radius)/.test(nc(dw)), '06 状态行无底：没有黄／绿／红玻璃层、没有光扫（规格 05 §1②）');
ok(/\.st1\.fxok \.stdot\{ animation:fxpop 900ms cubic-bezier\(\.34,1\.45,\.5,1\)/.test(dwm) && /62%\{ transform:scale\(1\.25\)/.test(dw), '06 通过：点弹出过冲 1.25 落定、900ms');
ok(!/fxbk \.stn|fxbk \.stdot/.test(dwm), '06 退回：不放弹出');
ok(/\.lite \.st1\.fxok \.stdot\{ animation:none; \}/.test(dwm), '06 .lite 直接换色');
ok(!outsideAnim(dw.slice(dw.indexOf('V2 丙 06'))), '06 媒体块外没有动画');
{
  const i = dj.indexOf('  _applyState(d, meU) {'), j = dj.indexOf('\n  },', i);
  const fn = new Function('require', 'stamp', 'return {' + dj.slice(i, j + 4) + '}')((p) => {
    if (/stview/.test(p)) return require(path.join(MP, 'utils/stview.js'));
    if (/holiday/.test(p)) return { workMsBetween: () => 0 };
    if (/permtable/.test(p)) return { actionsFor: () => [] };
    throw new Error(p);
  }, x => x);
  const pg = { data: { logs: [] }, setData(o) { Object.assign(this.data, o); } };
  const run = code => { fn._applyState.call(pg, { st: { code, label: code, done: code === 'completed', hist: [] } }, null); return pg.data.stRow.fx; };
  const r0 = run('pending_approval'), r1 = run('pending_approval'), r2 = run('approved'), r3 = run('approved'), r4 = run('rejected'), r5 = run('keeper_export'), r6 = run('completed');
  ok(!r0 && !r1, '06 首次进页、刷新没变：不放');
  ok(r2 === 'fxok' && !r3, '06 待审批 → 已批准：fxok 一次，再刷新不放');
  ok(r4 === 'fxbk', '06 变成退回：fxbk');
  ok(r5 === '' && r6 === 'fxok', '06 变到进行中不放、变到已完成放 fxok');
  const pg2 = { data: { logs: [] }, setData(o) { Object.assign(this.data, o); } };
  fn._applyState.call(pg2, { st: { code: 'completed', label: '已完成', done: true, hist: [] } }, null);
  ok(!pg2.data.stRow.fx, '06 首次进页就是已完成：不放');
  const pg3 = { data: { logs: [] }, setData(o) { Object.assign(this.data, o); } };
  fn._applyState.call(pg3, { st: { code: 'rejected', label: '已驳回', done: false, hist: [] } }, null);
  ok(!pg3.data.stRow.fx, '06 首次进页就是退回：不放');
}

if (MUT) { console.log(bad ? 'RED' : 'GREEN'); process.exit(0); }
console.log('\n══ 反证 ══');
for (const k of ['tab', 'sheetjs', 'sheetcss', 'shine', 'st06', 'st06css']) {
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D958_MUT: k }), encoding: 'utf8' });
  const red = /RED\s*$/.test((r.stdout || '').trim());
  if (!red) bad++;
  console.log((red ? '✓ ' : '✗ ') + k + ' 改坏后' + (red ? '报红' : '没报红') + (red ? '' : '：' + (r.stdout + r.stderr).trim().split('\n').slice(-2).join(' | ')));
}
console.log(bad ? '✗ d958 有 ' + bad + ' 处' : '✅ d958 全过');
process.exit(bad ? 1 : 0);
