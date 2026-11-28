// -*- coding: utf-8 -*-
// 问 AI 首屏智能体（躯干、胳膊、头三层）实渲：常规尺寸与 hero.sm 小尺寸各一张，普通＋lite。用法：node lab/render_arm.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/arm'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const AT = require('../miniprogram/pages/aiask/aitoday.js');
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const base = { seg: 'ask', segs: AT.segsOf('sales').map(k => ({ k, t: ({ today: '今天先办', mine: '我的数', ask: '问 AI' })[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, chips: [], quicks: [{ key: 'myPlans', label: '提计划' }, { key: 'stock', label: '查库存' }, { key: 'week', label: '拍单据' }, { key: 'arrivals', label: '待开票' }], deck: [], deckN: 0, tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', live: false, incog: false, input: '', snaps: [], hello: '', actsId: '', msgs: [], job: null, jobRun: false };
  for (const [nm, small] of [['arm-normal', false], ['arm-sm', true]]) {
    const f = path.join(OUT, nm + sfx + '.html');
    fs.writeFileSync(f, pageHtml('pages/aiask/index', Object.assign({ lite }, base, { small }), false, { tpl: true }));
    jobs.push(f, f.replace(/\.html$/, '.png'));
  }
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
