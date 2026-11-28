// 问028 渲染：aiask 导出勾选行（pick）。用法：node lab/render_q028_pick.js 输出目录 前缀（改前/改后）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/q028'; const PRE = process.argv[3] || '改后'; fs.mkdirSync(OUT, { recursive: true });
const items = [
  { id: 'a', code: 'TJ20261012-03', cust: '山西建龙实业有限公司', spec: 'HRB400E Φ25', date: '10-12', tons: '60.000', on: true },
  { id: 'b', code: 'TJ20261014-01', cust: '山西海锐建设有限公司太原分公司', spec: 'HRB400E Φ12 盘螺', date: '10-14', tons: '28.500', on: false }];
const data = { seg: 'ask', segs: [], sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, chips: [], quicks: [], deck: [], deckN: 0, tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, lite: false, input: '', snaps: [], hello: '',
  msgs: [{ id: 'm2', who: 'ai', kind: 'answer', nl: true, text: '勾选要导出的提货单', blocks: [], options: [], cands: [], files: [], tbl: [], done: true, pick: { n: 1, items: items } }], actsId: 'm2' };
const jobs = [];
[[750, '750'], [640, '320pt']].forEach(([w, tag]) => {
  const f = path.join(OUT, PRE + '-' + tag + '.html');
  let h = pageHtml('pages/aiask/index', data, true, { tpl: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  fs.writeFileSync(f, h); jobs.push(f + '@' + w, path.join(OUT, PRE + '-' + tag + '.png'));
});
const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '700' }), timeout: 150000, killSignal: 'SIGTERM' });
jobs.filter((x, j) => j % 2).forEach(x => console.log(fs.existsSync(x) ? 'ok ' + x : '未出图 ' + x));
