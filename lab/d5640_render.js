// 问450 渲染对比：node lab/d5640_render.js <输出目录> <标签 before|after>
// 用真页面逻辑（mkPage 加载 pages/mine/index.js 与 aimem/moretools.js，按运维切视角取真旗标）展开 wxml，headless Chrome 渲 375pt。
const fs = require('fs'), path = require('path'), Module = require('module');
const { mkPage } = require('./mpload');
const out = path.resolve(process.argv[2]); const tag = process.argv[3] || 'x'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
global.wx.navigateBack = () => {};
const CACHE = {};
const MTF = path.join(__dirname, '..', 'miniprogram', 'utils', 'mineTools.js');
function boot(viewAs) {
  let lastModal = null;
  const pg = mkPage('pages/mine/index.js', { cache: CACHE, call: async () => ({}), modal(o) { lastModal = o; }, alert() {} });
  Object.assign(pg.data, { me: { role: 'admin', orgUnit: '', name: '测' }, isAdmin: true, role: '_' });
  pg.getTabBar = () => null; pg.loadPurchaseView = () => {};
  pg.pickRole({ currentTarget: { dataset: { r: viewAs } } });
  if (lastModal && lastModal.success) lastModal.success({ confirm: true });
  return pg;
}
const jobs = [];
for (const [nm, r] of [['运维预览业务经理', 'sales'], ['运维预览公司领导', 'boss'], ['运维预览物采', 'purchase']]) {
  const pg = boot(r);
  jobs.push({ tag: 'mine-' + nm, w: 750, html: prep(pageHtml('pages/mine/index', Object.assign({}, pg.data), true), 750), png: path.join(out, tag + '-我的-' + nm + '.png') });
  const mp = mkPage('pages/aimem/moretools.js', { cache: CACHE }); mp.onLoad();
  jobs.push({ tag: 'more-' + nm, w: 750, html: prep(pageHtml('pages/aimem/moretools', Object.assign({}, mp.data), true), 750), png: path.join(out, tag + '-更多工具-' + nm + '.png') });
}
renderBatch(jobs, path.join(out, '_tmp')).then(() => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('done', tag); }).catch(e => { console.log('ERR', e.stack); process.exit(1); });
