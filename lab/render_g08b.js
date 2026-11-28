// -*- coding: utf-8 -*-
// 问085 乙3 核图补：G08 ② 领导待我确认页（pages/losspending）实渲，含 lite。用法：node lab/render_g08b.js 输出目录
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const OUT = process.argv[2] || '/tmp/g08b'; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand'); const { mkPage } = require('./mpload');
console.log = log0;
const me = { _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', orgUnit: '公司领导' };
const rows = [{ id: 'L', code: 'JS-FAKE-0412', party: 'FAKE_华澳', by: '张一', weight: 30, bookFen: -270000, minPrice: 998.9, text: '账面亏 2,700 元，整体亏 2,244 元，至少卖到 1,010.9 元/吨', kind: '' }];
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const jobs = [];
  for (const lite of [false, true]) {
    const p = mkPage('pages/losspending/index.js', { me, call: async () => rows, modal() {}, alert() {} }); await wait(80);
    const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/losspending/index.js'), 'utf8'); const view = new Function(src.slice(src.indexOf('function yuan'), src.indexOf('Page({')) + '; return view;')();
    p.setData({ lite, loading: false, list: rows.map(view) });
    const h = path.join(OUT, 'G08-2' + (lite ? '-lite' : '') + '.html');
    fs.writeFileSync(h, pageHtml('pages/losspending/index', Object.assign({}, p.data, { lite, loading: false }), false)); jobs.push(h, h.replace(/\.html$/, '.png'));
    console.log('list=', JSON.stringify(p.data.list.map(x => x.cells.map(c => c.k + ':' + c.v))));
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1100' }) });
  console.log('ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
