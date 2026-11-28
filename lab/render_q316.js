const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const { ask, ME, AI, LONG } = require('./_q316fix');
const OUT = process.argv[2] || '/tmp/q316_r'; fs.mkdirSync(OUT, { recursive: true });
// 问316：问AI输入条两行结构。用法：node lab/render_q316.js 输出目录；改前树得「改前」，现树得「改后」
const F = {};
for (const lite of [false, true]) {
  const s = lite ? '-lite' : '';
  F['one' + s] = ask(lite, [ME, AI], { input: '' });
  F['one-typed' + s] = ask(lite, [ME, AI], { input: '本月毛利多少', barMulti: false });
  F['three' + s] = ask(lite, [ME, AI], { input: LONG, barMulti: true });
  F['pills2' + s] = ask(lite, [ME, AI], { input: '', cdRefs: ['山西翔恒商贸有限公司', '提计划 P20261030-07'] });
}
const jobs = [];
for (const k of Object.keys(F)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, ((h) => k.startsWith('three') ? h.replace('class="inp"', 'class="inp" style="height:168px"') : h)(pageHtml('pages/aiask/index', F[k], false, { tpl: true, tplSh: true })).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) { const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 150000, killSignal: 'SIGKILL' }); }
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
