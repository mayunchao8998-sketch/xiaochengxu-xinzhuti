// -*- coding: utf-8 -*-
'use strict';
// d7389 问1030／问1045：库存导出图抬头第二行按所看的账写（问1226-01：集采分公司／物资贸易总部／山晋国际贸易（海南）有限公司）。
// 真跑 exportStockImage（桩 wx＋画布），读出画到图上的 org 文字；写死单位名、出现「集采建投」、无账本悄悄顶山晋、旧固定全称，一律红。只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const OLD = '山晋国际贸易（海南）有限公司', BAN = '集采建投';

function run(src, book, unit, withBookArg) {
  const Module = require('module'), m = new Module(path.join(MP, 'utils/stockcard.js'));
  m.filename = path.join(MP, 'utils/stockcard.js'); m.paths = Module._nodeModulePaths(path.dirname(m.filename));
  const texts = [];
  const ctx = new Proxy({}, { get: (t, k) => k === 'fillText' ? (s) => texts.push(String(s)) : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : (typeof k === 'string' && k !== 'then' ? () => ctx : undefined), set: () => true });
  const node = { getContext: () => ctx };
  global.wx = { showToast() {}, showLoading() {}, hideLoading() {}, canvasToTempFilePath() {},
    createSelectorQuery: () => ({ in: () => ({ select: () => ({ fields: () => ({ exec: cb => cb([{ node }]) }) }) }) }) };
  const real = Module._load;
  Module._load = function (req, parent, ...r) {
    if (req === './api.js') return { alert() {} };
    if (req === './user.js') return { peekMe: () => ({ orgUnit: unit }) };
    return real.call(this, req, parent, ...r);
  };
  try { m._compile(src, m.filename); m.exports.exportStockImage({}, [{ spec: 'Φ16×12米', weight: 10 }], 'cv', undefined, ...(withBookArg ? [book] : [])); }
  finally { Module._load = real; }
  return texts;
}
const SRC = fs.readFileSync(path.join(MP, 'utils/stockcard.js'), 'utf8');
function check(src, tag) {
  const out = [];
  [['self', '贸易分公司', OLD], [undefined, '贸易分公司', OLD], ['集采分公司', '公司领导', '集采分公司'], ['物资贸易总部', '公司领导', '物资贸易总部'], ['self', '集采分公司', '集采分公司'], ['self', '物资贸易总部', '物资贸易总部']].forEach(([b, u, want]) => {
    let t = []; try { t = run(src, b, u, true); } catch (e) { t = ['ERR ' + e.message]; }
    out.push(t.indexOf(want) >= 0 && !t.some(x => x.indexOf(BAN) >= 0));
  });
  return out;
}
const good = check(SRC, 'real');
['自营账＋贸易单位→山晋国际贸易（海南）有限公司', '不传账本＝显式默认自营→山晋国际贸易（海南）有限公司', '集采账→集采分公司', '本部账→物资贸易总部', '自营账但本人是集采员工→集采分公司', '自营账但本人是本部员工→物资贸易总部'].forEach((n, i) => ok(good[i], n));
ok(!SRC.includes(BAN) && !SRC.includes(OLD), '源码里没有「集采建投」，也没有手写的全称（取自 bookunits／orgunits）');
// 未知账本不顶山晋
let t = run(SRC, '乱写的账', '贸易分公司', true);
ok(t.indexOf('山晋国贸') < 0 && t.indexOf(OLD) < 0, '不认识的账本不悄悄写成山晋');
// 反例变异：必须红
const MUT = [
  ['写死旧全称', s => s.replace('org: orgOf(book),', "org: '" + OLD + "',")],
  ['写死山晋国贸', s => s.replace('org: orgOf(book),', "org: '山晋国贸',")],
  ['集采写成集采建投', s => s.replace("[BU.CS]: BU.CS", "[BU.CS]: '集采建投'")],
  ['忽略账本参数', s => s.replace("return ORG[b && b !== 'self' ?", "return ORG[false ?")]
];
MUT.forEach(([n, f]) => { const s = f(SRC); ok(s !== SRC && check(s, n).some(x => !x), '反例「' + n + '」转红'); });
// 调用方：两处导出入口都传账本
const st = fs.readFileSync(path.join(MP, 'pages/stock/index.js'), 'utf8'), iv = fs.readFileSync(path.join(MP, 'pages/inventory/index.js'), 'utf8');
ok(/exportStockImage\(this[\s\S]*?'stockCv', undefined, this\.data\.bookSel\)/.test(st), '库存首页导出传 bookSel');
ok(/'stockCv', hnames, require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.get\(\)\)/.test(iv), '库存页导出传 curbook 当前账');
console.log(bad ? '✗ d7389 红 ' + bad : '✓ d7389 全绿');
process.exit(bad ? 1 : 0);
