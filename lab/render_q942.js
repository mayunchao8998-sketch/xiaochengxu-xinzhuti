// -*- coding: utf-8 -*-
// render_q942 · 问942 各岗位问AI 首屏实渲（桩数据，不连线上）：问题取自云函数 quickList 真实返回（homeq 表驱动），
//   公司领导、分公司领导、运维、业务经理、库管、物采、客户 各 375／320 两档；输出目录只留 png。
// 用法：node lab/render_q942.js <输出目录>
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load'); const { seed } = require('./aieval/seed');
const OUT = process.argv[2] || '/tmp/q942'; fs.mkdirSync(OUT, { recursive: true });
const ai = load('cloudfunctions/ai/index.js');
const WHO = [['boss', 'o-bT', '1-公司领导'], ['boss', 'o-bE', '2-分公司领导'], ['admin', 'o-a', '3-运维'], ['sales', 'o-sA', '4-业务经理'], ['keeper', 'o-k', '5-库管'], ['purchase', 'o-p', '6-物采'], ['guest', 'o-g', '7-客户']];
(async () => {
  const R = [];
  for (const [role, who, nm] of WHO) { as(who); seed(S); const ql = (await ai.main({ action: 'quickList' })) || {}; R.push({ role, nm, sg: ((ql.data || {}).suggest || []).map((x, i) => ({ key: 'c' + i, label: x.label, ask: x.ask, oid: x.oid })) }); }
  const { pageHtml } = require('./e5b_expand'); const { ask } = require('./_q316fix');
  const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'q942-'));
  const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  const jobs = [];
  R.forEach(r => [375, 320].forEach(w => {
    const sg = r.sg, tk = (sg.length > 3 ? sg.concat(sg.slice(0, 3)) : sg).map((x, k) => Object.assign({}, x, { tkk: 't' + k }));
    const data = Object.assign(ask(false, [], { role: r.role, hello: 'Hi，上午好', small: false, chips: sg, chipPool: sg, tkList: tk, tkRows: 3, wEnts: require('../miniprogram/pages/aiask/x735_ents.js').entsOf(r.role === 'boss' ? 'boss' : 'sales', false), fx: {}, narrow: w === 320, capR: Math.round(95 * 750 / w), sbH: 88, navH: 168, dk: false }), {});
    const f = path.join(TMP, r.nm + w + '.html');
    fs.writeFileSync(f, px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true })));
    jobs.push(f + '@750', path.join(OUT, '问942-' + r.nm + '-首屏-' + w + '.png'));
  }));
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1700', E5C_MAX: '3200' }) });
  for (let i = 1; i < jobs.length; i += 2) if (/-320\.png$/.test(jobs[i])) cp.spawnSync('sips', ['--resampleWidth', '640', jobs[i]], { stdio: 'ignore' });
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(0);
})();
