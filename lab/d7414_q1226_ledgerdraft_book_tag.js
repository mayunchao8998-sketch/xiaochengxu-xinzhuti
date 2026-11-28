// d7414 · 问1226-04：出账稿的复制、导出文件名、分享标题、改稿起稿、总结报告复制，都要带账本／单位名（三家各自一份不混）。
// 反证：D7414_MUT=1 把页面源码里的账本名去掉 → 必红。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.resolve(__dirname, '..', 'miniprogram');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
function loadPage(rel, book, extra) {
  const file = path.join(R, rel); let src = fs.readFileSync(file, 'utf8');
  if (process.env.D7414_MUT) src = src.replace(/bookTag\(\) \{[^\n]*\n/, "bookTag() { return ''; },\n").replace("un && un.v ? '单位：' + un.v : ''", "''").replace("if (un0 && un0.v) {", "if (false) {").replace("if (un0 && un0.v) {","if (false) {");
  const box = { clip: null, saved: null, shared: null, seed: null };
  let page = null;
  const wx = { setClipboardData: o => { box.clip = o.data; }, showToast() {}, env: { USER_DATA_PATH: '/u' }, getFileSystemManager: () => ({ writeFileSync() {} }),
    shareFileMessage: o => { box.shared = o; }, setStorageSync: (k, v) => { box.seed = v; }, getStorageSync: () => '' };
  const stubs = { '../../utils/curbook.js': { get: () => book, withBook: (a, d) => d }, '../../utils/bookunits.js': require(path.join(R, 'utils/bookunits.js')),
    './ledgerdraft.js': { view: x => x, copy: t => { box.clip = t; }, exportText: (t, nm) => { box.clip = t; box.shared = { fileName: nm + '.txt' }; } } };
  const req = id => stubs[id] || (/^\.\.?\//.test(id) ? new Proxy(function () {}, { get: (t, k) => k === 'default' ? undefined : function () { return {}; }, apply: () => ({}) }) : require(id));
  const sandbox = { Page: o => { page = o; }, Component: o => { page = o; }, wx, require: req, module: { exports: {} }, console, getApp: () => ({ globalData: {} }), setTimeout, getCurrentPages: () => [] };
  try { vm.runInNewContext(src, sandbox, { filename: file }); } catch (e) { return { err: e }; }
  return { page, box, wx };
}
for (const [book, tag] of [['self', '自营'], ['集采分公司', '集采'], ['物资贸易总部', '本部']]) {
  const L = loadPage('pages/ledgerdraft/index.js', book);
  if (L.err) { ok(false, '加载出账稿页失败：' + L.err.message); continue; }
  const p = L.page, ctx = Object.assign({}, p, { data: { v: { text: '出账稿 · 11/09–11/15 · 先进先出\n收入 1', periodText: '11/09–11/15' }, shLatest: false, shSel: 1 }, setData() {} });
  ctx.copy.call(ctx); ok(String(L.box.clip || '').indexOf('出账稿（' + tag + '）') === 0, tag + '：复制文本抬头带账本名');
  ctx.exportIt.call(ctx); ok(L.box.shared && L.box.shared.fileName.indexOf('出账稿-' + tag + '-') === 0, tag + '：导出文件名带账本名（' + (L.box.shared && L.box.shared.fileName) + '）');
  const sh = ctx.onShareAppMessage.call(ctx); ok(sh && sh.title.indexOf('出账稿（' + tag + '）') === 0, tag + '：分享标题带账本名');
  ctx.editIt.call(ctx); ok(L.box.seed && L.box.seed.segs[0].text.indexOf('出账稿（' + tag + '）') === 0, tag + '：改稿起稿带账本名');
}
// 总结报告复制：带「单位：」
{
  const L = loadPage('pages/report/index.js', 'self');
  if (L.err) ok(false, '加载报表页失败：' + L.err.message);
  else {
    const p = L.page, d = { sumText: '正文', sumHasRep: false, sumInfo: [{ k: '单位', v: '集采分公司' }] };
    p.sumCopy.call(Object.assign({}, p, { data: d })); ok(String(L.box.clip).indexOf('单位：集采分公司') === 0, '总结复制（无结构化）带单位');
    const d2 = { sumText: '正文', sumHasRep: true, sumMode: 'rep', sumTitle: '周总结', sumInfo: [{ k: '单位', v: '物资贸易总部' }], sumOverall: '总', sumCells: [], sumPts: [], sumDecide: [], sumSteps: [], sumTextSecs: [], sumFoot: '' };
    p.sumCopy.call(Object.assign({}, p, { data: d2 })); ok(/周总结\n单位：物资贸易总部/.test(String(L.box.clip)), '总结复制（结构化）带单位');
  }
}
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
