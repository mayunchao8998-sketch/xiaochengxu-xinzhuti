// render_jb9 · J09 提醒页实渲：设置页（有规则）、选规格抽屉、aiask 站内提醒卡；普通＋lite。产出 j09-{set,sheet,card}[-lite].png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const base = { state: 'ok', msg: '', role: 'boss', ext: true, authed: true, rev: 1, quiet: '22:00～07:00', isAdmin: false, wOn: true, busy: false,
  rules: [{ specKey: 'S25', name: '三级螺纹 25', belowTon: 50 }], specs: [{ specKey: 'S25', name: '三级螺纹 25' }, { specKey: 'S32', name: '三级螺纹 32' }, { specKey: 'P8', name: '盘螺 8' }, { specKey: 'R12', name: '12×9' }], sheet: false, pick: 'S25', ton: 50 };
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const w = (n, p, d) => { const f = path.join(OUT, n + sfx + '.html'); fs.writeFileSync(f, pageHtml(p, Object.assign({ lite: lite }, d), true)); jobs.push(f, path.join(OUT, n + sfx + '.png')); };
  const J = { title: '周报研判', step: 3, steps: [{n:'取数',s:'done'},{n:'核对',s:'done'},{n:'研判',s:'doing'},{n:'成文',s:'todo'},{n:'交付',s:'todo'}] };
  w('j09-card', 'pages/aiask/index', { on: true, ready: true, msgs: [], live: false, quicks: [], welcome: [], small: false, incog: false, chips: [], job: J, jobRun: false });
  w('j09-run', 'pages/aiask/index', { on: true, ready: true, msgs: [{id:'m1',who:'me',text:'接着做'}], live: false, quicks: [], welcome: [], small: false, incog: false, chips: [], job: J, jobRun: true });
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
process.exit(0);
