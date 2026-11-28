// -*- coding: utf-8 -*-
// d7430～d7439 共用：计数、反证（改一小段源码的临时副本）、环境。问1029-11。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const AI = path.join(ROOT, 'cloudfunctions/ai');
exports.AI = AI; exports.ROOT = ROOT;
exports.counter = () => {
  const c = { N: 0, M: 0, K: 0 };
  c.ok = (cond, m) => { c.N++; if (cond) c.M++; else c.K++; console.log((cond ? '通过 ' : '失败 ') + m); };
  c.end = () => { console.log('共 ' + c.N + ' 项，通过 ' + c.M + '，失败 ' + c.K); process.exit(c.K ? 1 : 0); };
  return c;
};
// 反证：把 dir/file 里的 from 换成 to，写成同目录临时副本并返回路径（退出即删）；找不到原文就抛
exports.mutCopy = (dir, file, from, to, tag) => {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  if (src.indexOf(from) < 0) throw new Error('反证找不到原文：' + from);
  const tmp = path.join(dir, '__' + (tag || 'mut') + '_' + file);
  fs.writeFileSync(tmp, src.split(from).join(to));
  process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
  return tmp;
};
// 反证：用同一个 lab 带 MUT 环境变量各跑一次，必须每一次都有断言变红（退出码 1）
exports.needRed = (c, file, envName, muts) => {
  muts.forEach(m => {
    const r = cp.spawnSync(process.execPath, [file], { env: Object.assign({}, process.env, { [envName]: m }), encoding: 'utf8', timeout: 280000 });
    const red = r.status === 1 && /失败 /.test(r.stdout || '');
    c.ok(red, '反证 ' + m + '：撤掉对应闸后必须有断言变红（退出码 ' + r.status + '）');
  });
};
const NODE_PATH = () => { process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter); require('module').Module._initPaths(); };
exports.boot = () => { NODE_PATH(); require('./clock_after_launch'); process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1'; };
exports.ROLES = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
// 基线环境（同 index.js 的 toolCfgEnv，d7437 会核两者一致）；需先 boot 并 load 过 index.js（装好 wx-server-sdk 桩）
exports.env = () => {
  const A = require(path.join(AI, 'assistant.js')), TSm = require(path.join(AI, 'toolsel.js'));
  const names = Object.keys(A.TOOLS), guard = {};
  exports.ROLES.forEach(role => { A.agentSystem({ role }, { rawLines: true }).forEach(s => { const m = /^(\d+(?:-\d+)*)\. /.exec(String(s)); if (m) guard[m[1]] = { minLen: guard[m[1]] ? Math.min(guard[m[1]].minLen, s.length) : s.length }; }); });
  const desc = {}, guestDesc = {}; names.forEach(n => { desc[n] = A.TOOLS[n].description; if (A.GUEST_DESC[n]) guestDesc[n] = A.GUEST_DESC[n]; });
  return { toolNames: names, desc, guestDesc, catalog: TSm.CATALOG, cats: Object.keys(TSm.OF_CAT), guard };
};
exports.okDoc = (env, ver, extra) => ({ ver, triage: '选工具补词', note: '问1029-11 演练：E-9999', layers: Object.assign({}, extra || {}) });
