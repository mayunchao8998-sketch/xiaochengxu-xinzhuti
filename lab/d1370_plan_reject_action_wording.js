// d1370 · 2026-10-10 E3 路：用语正式化最小一片——计划被退回、驳回时的出路按钮「改这张单」→「修改单据」
// 原文：docs/派活-用语正式化与轮到你了-20261001.md 第二节替换表「改这张单 → 修改单据」；替换表 1～4 行（myplan、salesplan 的 index.js 与生成的 logic.js）。
//   a 两页的 buildChain 在「被退回 / 被驳回」时 action 是「修改单据」
//   b 四个文件（两页 index.js、两份生成的 logic.js）都不再含「改这张单」
//   c 只换显示字：action 只作按钮字，没有任何地方拿它当键比较（wxml、js 里不出现 action === '…'）
//   反证：把源码里的「修改单据」换回「改这张单」，a、b 必须红（撤修）
const fs = require('fs'), path = require('path'), vm = require('vm');
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };
function grab(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return null;
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) { j = k; break; } } }
  const keys = (src.match(/var CHAIN_KEYS = (\[[^\]]*\])/) || [])[1];
  const sandbox = {}; vm.createContext(sandbox);
  vm.runInContext('var CHAIN_KEYS = ' + keys + ';\n' + src.slice(i, j + 1) + '\nresult = ' + name + ';', sandbox);
  return sandbox.result;
}
function check(tx) {   // tx：文件名 → 源码文本；返回 [id, 通过?, 说明] 列表
  const out = [];
  const bm = grab(tx['pages/myplan/index.js'], 'buildChainMy'), bs = grab(tx['pages/salesplan/index.js'], 'buildChain');
  out.push(['a1', !!bm && !!bs && bm({ st: 'rejected' }).action === '修改单据', '客户 myplan 被退回：action＝修改单据']);
  out.push(['a2', !!bs && bs({ status: 'rejected' }).action === '修改单据', '业务经理 salesplan 被驳回：action＝修改单据']);
  const files = ['pages/myplan/index.js', 'pages/list-tool/logic-myplan.js', 'pages/salesplan/index.js', 'pages/pickup-tool/logic-salesplan.js'];
  out.push(['b', files.every(f => tx[f] && tx[f].indexOf('改这张单') < 0 && tx[f].indexOf('修改单据') >= 0), '四个文件都没有「改这张单」且都有「修改单据」']);
  const keyUse = /\.action\s*[=!]==?\s*['"](改这张单|修改单据)/.test(Object.keys(tx).map(k => tx[k]).join('\n'));
  out.push(['c', !keyUse, '这个字只作显示，页面里没有拿它当键比较']);
  return out;
}
const FILES = ['pages/myplan/index.js', 'pages/list-tool/logic-myplan.js', 'pages/salesplan/index.js', 'pages/pickup-tool/logic-salesplan.js', 'pages/myplan/index.wxml', 'pages/salesplan/index.wxml'];
const tx = {}; FILES.forEach(f => { tx[f] = R(f); });
let bad = 0;
check(tx).forEach(r => { console.log((r[1] ? '  ✅ ' : '  ❌ ') + r[0] + ' ' + r[2]); if (!r[1]) bad++; });
// 撤修：换回旧字，a1、a2、b 必须红
const mut = {}; FILES.forEach(f => { mut[f] = tx[f].split('修改单据').join('改这张单'); });
const mr = check(mut), red = id => mr.find(x => x[0] === id && !x[1]);
['a1', 'a2', 'b'].forEach(id => { const k = !!red(id); console.log((k ? '  ✅ ' : '  ❌ ') + '反证 ' + id + ' 换回旧字必红'); if (!k) bad++; });
console.log(bad ? '❌ d1370 有 ' + bad + ' 处不对' : '✅ d1370 全过（4 条＋3 条反证）');
process.exit(bad ? 1 : 0);
