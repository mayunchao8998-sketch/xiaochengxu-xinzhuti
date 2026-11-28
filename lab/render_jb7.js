// render_jb7 · J07 无痕提问实渲：① 输入栏幽灵开关（关）② 无痕开启（暗灰、顶部「无痕」、对话）；普通＋lite。产出 j07-{off,on}[-lite].png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const common = { on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [] };
const ai = { id: 'a1', who: 'ai', kind: 'answer', text: 'FAKE_张一 10 月提货：', blocks: [{ t: 'p', segs: [{ s: 'FAKE_张一 10 月提货：' }] }], options: [], tbl: [], grid: [{ k: '车数', v: '4' }, { k: '合计（吨）', v: '48.0' }], rows: [], files: {}, pick: null, cfm: null, form: null, sh: null, wk: null, long: false, done: true, foot: true, used: '出库单', readAt: '09:41' };
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const w = (n, d) => { const f = path.join(OUT, n + sfx + '.html'); fs.writeFileSync(f, pageHtml('pages/aiask/index', Object.assign({ lite }, common, d), true)); jobs.push(f, path.join(OUT, n + sfx + '.png')); };
  w('j07-off', { msgs: [], incog: false });
  w('j07-on', { incog: true, msgs: [{ id: 'u1', who: 'me', text: 'FAKE_张一 这月提了多少' }, ai] });
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
process.exit(0);
