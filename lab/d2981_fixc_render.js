// 出图工具（不判分）：node lab/d2981_fixc_render.js <输出目录>；375 宽渲 fixC 批的首载骨架页
const path = require('path'), fs = require('fs');
if (process.argv.length < 3) { console.log('d2981 出图工具：要带 <输出目录>，不带参数不出图'); process.exit(0); }
const root = path.resolve(__dirname, '..'), out = path.resolve(process.argv[2]);
const { pageHtml } = require(path.join(root, 'lab/e5b_expand.js'));
const { prep, renderBatch } = require('./d2433_render_lib.js');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const W = 750, jobs = [
    ['aistats', { allowed: true, loading: true, win: '14' }], ['dayin', { loading: true }], ['aiask', { ready: false, on: true, navH: 44 }], ['climit', { loading: true }], ['import', { kind: 'plan' }]
  ].map(([p, d]) => ({ tag: 'L-' + p, w: W, html: prep(pageHtml('pages/' + p + '/index', d, true), W), png: path.join(out, 'raw-' + p + '.png'), badge: null }));
  await renderBatch(jobs, path.join(out, '_tmp'));
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
