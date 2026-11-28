// d6015 · 问698-7：iob-card 取数失败不让整块消失——没有旧数据显示「暂时取不到」占位（可点重取），有旧数据保留
// 反证：D6015_MUT=1 把失败分支改回置空（块消失）必须红。末行「结果：…」。
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const CARD = path.join(ROOT, 'miniprogram/pages/add-tool/sheets/iob-card/');
let src = fs.readFileSync(CARD + 'index.js', 'utf8');
if (process.env.D6015_MUT === '1') {
  const a = "this.setData({ iob: this.failView(), unit: unit }))";
  if (src.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  src = src.replace(a, "this.setData({ iob: null, unit: '' }))");
}
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let comp = null, CALLS = [];
global.Component = o => { comp = o; };
global.wx = { env: {}, cloud: { callFunction: o => CALLS.shift()(o) } };
const m = new Module(CARD + 'index.js', null); m.filename = CARD + 'index.js'; m.paths = Module._nodeModulePaths(CARD);
const origReq = m.require.bind(m);
m.require = function (p) {
  if (/utils\/user\.js$/.test(p)) return { peekMe: () => ({ role: 'purchase', orgUnit: '集采分公司' }) };
  if (/utils\/proxy\.js$/.test(p)) return { get: () => null };
  if (/utils\/api\.js$/.test(p)) return { modal: () => {} };
  return origReq(p);
};
m._compile(src, CARD + 'index.js');
const mk = () => { const d = { iob: null, unit: '' }; return Object.assign({ data: d, setData(x) { Object.assign(d, x); } }, comp.methods); };
const flush = () => new Promise(r => setTimeout(r, 5));
(async () => {
  console.log('\n【d6015】问698-7 iob-card 取数失败占位');
  let c = mk();
  CALLS = [() => Promise.reject(new Error('net'))]; c.load(); await flush();
  ok(c.data.iob && c.data.iob.fail === true && c.data.unit === '集采分公司', '首次取数抛错：不置空，给占位（fail），单位保留');
  c = mk(); c._ld = 0;
  CALLS = [() => Promise.resolve({ result: { ok: false, msg: 'x' } })]; c.load(); await flush();
  ok(c.data.iob && c.data.iob.fail === true, '首次取数返回 ok:false：同样占位');
  c = mk(); c._ld = 0;
  CALLS = [() => Promise.resolve({ result: { ok: true, batches: [{ id: 'iob_a', title: 'T', ymd: '2026-10-10', inT: 1, outT: 2, amountWan: 3 }] } })]; c.load(); await flush();
  ok(c.data.iob && !c.data.iob.fail && c.data.iob.total === 1, '取数成功：正常显示一批');
  CALLS = [() => Promise.reject(new Error('net'))]; c.load(); await flush();
  ok(c.data.iob && c.data.iob.total === 1 && !c.data.iob.fail, '之后一次失败：保留上次的批，不把块清掉');
  const wxml = fs.readFileSync(CARD + 'index.wxml', 'utf8');
  ok(/wx:if="\{\{iob && iob\.fail\}\}"/.test(wxml) && /暂时取不到/.test(wxml) && /bindtap="load"/.test(wxml), 'wxml 有占位块：暂时取不到，点一下重取');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})();
