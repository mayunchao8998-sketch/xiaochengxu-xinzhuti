// F1 修复路演练公用件（d1640～d1649）：修前红 / 修后绿 / 撤修红
//   · 修后绿：直接测工作区现状
//   · 撤修红：把本次修的那几处字面按「撤回」改回去（mutate），同一段断言必须变红
//   · 修前红：用 BASE（候选 c0400557）原文跑同一段断言（baseText），必须红
const path = require('path'), fs = require('fs'), Module = require('module'), { execSync } = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const BASE = 'c0400557';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const baseText = f => execSync('git show ' + BASE + ':' + f, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
// 三态：pred(srcMap) → true 为「对」；cur 要对，base 与撤修要错
function three(name, files, pred, undo) {
  const cur = {}, base = {}, und = {};
  files.forEach(f => { cur[f] = rd(f); try { base[f] = baseText(f); } catch (e) { base[f] = ''; } });
  files.forEach(f => { und[f] = undo[f] ? undo[f](cur[f]) : cur[f]; });
  Object.keys(undo).forEach(f => { if (und[f] === cur[f]) { ok(false, '撤修没改动到原文（' + f + '）——撤修写错'); } });
  ok(!!pred(cur), name + '：修后绿');
  ok(!pred(und), name + '：撤修红（反证）');
  ok(!pred(base), name + '：修前红（' + BASE + ' 原文）');
}
function loadPage(rel, stubs, text) {
  let cfg = null;
  global.Page = function (c) { cfg = c; };
  global.wx = { showToast() {}, getDeviceInfo() { return { benchmarkLevel: 30 }; }, getStorageSync() { return ''; }, removeStorageSync() {}, getSystemInfoSync() { return {}; } };
  const orig = Module._load;
  Module._load = function (req, parent, isMain) {
    const k = Object.keys(stubs).find(s => req.endsWith(s));
    if (k) return stubs[k];
    return orig.apply(this, arguments);
  };
  const f = path.join(MP, rel);
  try {
    if (text !== undefined) { const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(text, f); }
    else { delete require.cache[f]; require(f); }
  } finally { Module._load = orig; }
  return cfg;
}
function inst(cfg) {
  const p = Object.assign({}, cfg);
  p.data = JSON.parse(JSON.stringify(cfg.data || {}));
  p.setData = function (o) { Object.keys(o).forEach(k => {
    const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/);
    if (m) this.data[m[1]][Number(m[2])][m[3]] = o[k]; else this.data[k] = o[k];
  }); };
  return p;
}
const tick = () => new Promise(r => setTimeout(r, 0));
const done = (id) => { console.log('\n【' + id + '】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过')); process.exit(bad ? 1 : 0); };
// 云函数：可替换字面后加载（撤修用）；临时文件落在云函数目录里（同目录 require 才通），用完即删
function loadApi(subs, tag) {
  const { load } = require('./load');
  if (!subs || !subs.length) return load('cloudfunctions/api/index.js');
  let src = rd('cloudfunctions/api/index.js');
  subs.forEach(([a, b]) => { if (src.indexOf(a) < 0) throw new Error('撤修找不到原文：' + a.slice(0, 60)); src = src.split(a).join(b); });
  const rel = 'cloudfunctions/api/__f1x_' + (tag || 'u') + '.js';
  fs.writeFileSync(path.join(ROOT, rel), src);
  try { return load(rel); } finally { fs.unlinkSync(path.join(ROOT, rel)); }
}
module.exports = { ok, rd, baseText, three, loadPage, inst, tick, done, loadApi, ROOT, MP, BASE, bad: () => bad };
