// render_jb5 · J05 提醒页实渲：提醒页（有规则）、设置页入口行、选规格抽屉、aiask 站内提醒卡；普通＋lite。产出 j05-{set,entry,sheet,card}[-lite].png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
// 开关组件在渲染壳里是空 div，补一层胶囊样式，核图才看得见开关数量和开合
const SWCSS = '<style>[data-wx="switch"]{width:102px;height:62px;border-radius:31px;background:#d7d5d0;position:relative;display:inline-block}[data-wx="switch"]::after{content:"";position:absolute;top:4px;left:4px;width:52px;height:52px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2)}[data-wx="switch"][data-checked="1"]{background:#46594E}[data-wx="switch"][data-checked="1"]::after{left:42px}</style>';
const base = { state: 'ok', msg: '', role: 'boss', ext: true, authed: true, rev: 1, quiet: '22:00～07:00', isAdmin: false, wOn: true, busy: false, pendingOn: true, agedOn: true, agedDays: 60, apwHours: 24,
  rules: [{ specKey: 'S25', name: '三级螺纹 25', belowTon: 50 }], specs: [{ specKey: 'S25', name: '三级螺纹 25' }, { specKey: 'S32', name: '三级螺纹 32' }, { specKey: 'P8', name: '盘螺 8' }, { specKey: 'R12', name: '12×9' }], sheet: false, pick: 'S25', ton: 50 };
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const w = (n, p, d) => { const f = path.join(OUT, n + sfx + '.html'); fs.writeFileSync(f, pageHtml(p, Object.assign({ lite: lite }, d), true).replace('<meta charset="utf-8">', '<meta charset="utf-8">' + SWCSS)); jobs.push(f, path.join(OUT, n + sfx + '.png')); };
  w('j05-set', 'pages/aitrade/remind', Object.assign({}, base, { wDone: true }));
  w('j05-entry', 'pages/aitrade/settings', base);
  w('j05-sheet', 'pages/aitrade/remind', Object.assign({}, base, { sheet: true, wDone: true }));
  w('j05-card', 'pages/aiask/index', { on: true, ready: true, msgs: [], live: false, quicks: [], welcome: [], small: false, incog: false, chips: [], wnote: { id: 'n1', name: '三级螺纹 25', tons: '48.0', belowTon: 50, at: '09:41' } });
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
process.exit(0);
