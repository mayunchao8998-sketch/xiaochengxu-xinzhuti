// -*- coding: utf-8 -*-
// 问1093-16：新增／改工具描述后的「专考矩阵前后差」（离线、不调模型）。
//   对开发题集每道题 × 每个岗位：本轮会展开给模型的工具说明里，期望工具（expect.tools）有没有因这次改动被挤出去。
//   基线稳定＝改前期望工具展开着的（题×岗位）对数；对转错＝改前展开、改后没展开的对数（须为 0）。
//   命令行：node lab/aieval/tools/visdiff.js <改前 cloudfunctions/ai 目录> [<改后目录，缺省＝本仓>] [--json 输出文件]
'use strict';
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, '..', '..', 'node_modules'), path.join(__dirname, '..', '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
require(path.join(__dirname, '..', '..', 'aitrade', 'fixtures'));
const ROOT = path.join(__dirname, '..', '..', '..');
const HERE = path.join(__dirname, '..');
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
const cases = () => {
  const arr = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'));
  ['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => { try { arr.push.apply(arr, require(path.join(HERE, f))); } catch (e) { /* 题集加载不了就略过 */ } });
  return arr.filter(c => c && c.q && c.expect && Array.isArray(c.expect.tools) && c.expect.tools.length);
};
function vis(dir) {
  const A = require(path.join(dir, 'assistant.js')), TS = require(path.join(dir, 'toolsel.js'));
  const out = {};
  cases().forEach(c => ROLES.forEach(role => {
    const me = { role, name: '测试', orgUnit: '', status: 'active' };
    let all; try { all = A.toolsFor(role, me); } catch (e) { return; }
    const names = all.map(t => t.name), want = c.expect.tools.filter(n => names.indexOf(n) >= 0);
    if (!want.length) return;
    let T; try { T = TS.create(role, all, c.q, [], {}); T.view(); } catch (e) { return; }
    const shown = T.vis;
    out[c.id + '|' + role] = want.some(n => shown.has(n));
  }));
  return out;
}
module.exports = { vis };
if (require.main === module) {
  const args = process.argv.slice(2).filter(x => x !== '--json'), ji = process.argv.indexOf('--json');
  const jf = ji >= 0 ? process.argv[ji + 1] : '';
  const before = path.resolve(args[0]), after = path.resolve(args[1] && args[1] !== jf ? args[1] : path.join(ROOT, 'cloudfunctions', 'ai'));
  const b = vis(before), cache = Object.keys(require.cache).filter(k => k.indexOf(before) === 0); cache.forEach(k => delete require.cache[k]);
  const a = vis(after);
  const keys = Object.keys(b), stable = keys.filter(k => b[k]), wrong = stable.filter(k => !a[k]), fixed = Object.keys(a).filter(k => a[k] && !b[k]);
  const res = { 题岗对数: keys.length, 基线稳定: stable.length, 对转错: wrong.length, 错转对: fixed.length, 转错清单: wrong.slice(0, 20) };
  console.log(JSON.stringify(res, null, 1));
  if (jf) fs.writeFileSync(jf, JSON.stringify(res, null, 1) + '\n');
  process.exit(wrong.length ? 1 : 0);
}
