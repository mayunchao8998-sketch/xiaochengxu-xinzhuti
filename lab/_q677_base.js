// -*- coding: utf-8 -*-
// 问677 演练公用：撤修反证。环境变量 Q677_REVERT=文件1,文件2 时，这些文件（相对仓库根）按基线提交的内容编译，其余照现行；用来证明「撤掉修法断言必须变红」
'use strict';
const path = require('path'), cp = require('child_process'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const BASE = '9e85f0bf5';   // 问677 动手前的 HEAD
// 问677-集采④：Q677_PATCH=JSON [{file,from,to}]，在现行源码上做文本替换（模拟「撤掉这道程序闸」），from 必须能在源码里找到，否则抛错（防反证空转）
function installPatch() {
  let ps; try { ps = JSON.parse(process.env.Q677_PATCH || '[]'); } catch (e) { ps = []; }
  if (!ps.length) return false;
  const fs = require('fs'), orig = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, filename) {
    const hit = ps.filter(x => path.join(ROOT, x.file) === filename);
    if (!hit.length) return orig(m, filename);
    let src = fs.readFileSync(filename, 'utf8');
    hit.forEach(x => { if (src.indexOf(x.from) < 0) throw new Error('撤修补丁找不到原文：' + x.from); src = src.split(x.from).join(x.to); });
    return m._compile(src, filename);
  };
  return true;
}
function patchProof(patches, selfFile) {
  const r = cp.spawnSync(process.execPath, [selfFile], { env: Object.assign({}, process.env, { Q677_PATCH: JSON.stringify(patches) }), encoding: 'utf8', timeout: 240000 });
  const out = String(r.stdout || '') + String(r.stderr || '');
  return { red: r.status !== 0 && out.indexOf('❌') >= 0 && out.indexOf('撤修补丁找不到') < 0, fails: out.split('\n').filter(l => l.indexOf('❌') >= 0).length };
}
function install() {
  if (installPatch()) return true;
  const list = String(process.env.Q677_REVERT || '').split(',').filter(Boolean).map(f => path.join(ROOT, f));
  if (!list.length) return false;
  const orig = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, filename) {
    if (list.indexOf(filename) >= 0) {
      const src = cp.execFileSync('git', ['show', BASE + ':' + path.relative(ROOT, filename)], { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8');
      return m._compile(src, filename);
    }
    return orig(m, filename);
  };
  return true;
}
// 父进程调用：撤掉 files 的修法重跑本演练，必须有 ❌ 且退出码非 0
function revertProof(files, selfFile) {
  const r = cp.spawnSync(process.execPath, [selfFile], { env: Object.assign({}, process.env, { Q677_REVERT: files.join(',') }), encoding: 'utf8', timeout: 240000 });
  const out = String(r.stdout || '');
  return { red: r.status !== 0 && out.indexOf('❌') >= 0, fails: out.split('\n').filter(l => l.indexOf('❌') >= 0).length, out: out };
}
module.exports = { install, revertProof, patchProof };
