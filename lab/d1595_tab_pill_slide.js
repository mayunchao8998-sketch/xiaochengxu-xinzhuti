// d1595 · E11b 路 P099：底栏选中胶囊位移轨迹照定稿 10（slide 420ms 弹簧：0%→38% 到 110%/200% 即路程的 .55，100% 到位；拉长 1.2@38%）。
// 做法：胶囊位移改关键帧 fxslide（起点 --a、终点 --b 为页签序号，JS 在点按时写入），每段套弹簧；不再整段一条弹簧过渡。.lite／减弱动态：无动画。
const L = require('./lib159')('D1595'); const { rd, ok } = L;
console.log('d1595 底栏胶囊位移轨迹');
const s = (L.design.match(/@keyframes slide\{([^\n]*)\}\n/) || ['', ''])[1];
const m = s.match(/0%\{transform:translateX\(0\) scaleX\(1\)\}(\d+)%\{transform:translateX\((\d+)%\) scaleX\(([\d.]+)\)\}100%\{transform:translateX\((\d+)%\)/) || [];
ok(m[1] === '38' && m[2] === '110' && m[3] === '1.2' && m[4] === '200', '定稿 slide：38% 处 110%/200%（.55）、拉长 1.2、100% 到位');
const f = +m[2] / +m[4];
const css = rd('miniprogram/custom-tab-bar/index.wxss');
const k = L.kf(css, 'fxslide');
ok(k.includes('0%{transform:translateX(calc(100%*var(--a,0)));}') && k.includes('100%{transform:translateX(calc(100%*var(--b,0)));}'), 'fxslide 0% 在起点 --a、100% 在终点 --b');
ok(k.includes('38%{transform:translateX(calc(100%*(var(--a,0)+(var(--b,0)-var(--a,0))*' + String(f).replace('0.', '.') + ')));}'), 'fxslide 38% 处走完路程的 ' + f + '（＝110%/200%）');
ok(/\.pillwrap\.moving \{ animation: fxslide 420ms cubic-bezier\(\.34,1\.45,\.5,1\); \}/.test(css), '.moving 挂 fxslide 420ms 弹簧（每段套弹簧）');
ok(!/\.pillwrap\.moving \{ transition: transform/.test(css), '不再整段一条弹簧 transition');
ok(L.kf(css, 'fxstretch') === '@keyframesfxstretch{0%{transform:scaleX(1);}38%{transform:scaleX(1.2);}100%{transform:scaleX(1);}}' && /\.pillwrap\.moving \.pillg \{ animation: fxstretch 420ms cubic-bezier\(\.34,1\.45,\.5,1\); \}/.test(css), '拉长 1.2@38%、420ms 弹簧不变');
ok(/\.lite \.pillwrap\.moving \{ animation: none; \}/.test(css) && /@media \(prefers-reduced-motion:no-preference\)\{\n\.pillwrap\.moving/.test(css), '.lite 无动画；动画只在 no-preference 内');
const wx = rd('miniprogram/custom-tab-bar/index.wxml'), js = rd('miniprogram/custom-tab-bar/index.js');
ok(/class="pillwrap[^"]*"[\s\S]*?style="[^"]*--a:\{\{from\}\};--b:\{\{selected\}\}/.test(wx), 'wxml 只在胶囊 style 上带 --a/--b，不改结构');
ok(/setData\(\{ selected: i, moving: true, from: this\.data\.selected \}\)/.test(js), 'JS 点按时记起点序号 from');
L.done('d1595');
