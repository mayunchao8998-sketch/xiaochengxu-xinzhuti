// 2026-10-12 tick 的 _.set 整体写反证：把真实模块在加载时改坏（不写文件），M15（线上卡死复现）必须出现红；finally 恢复加载器。
// 用法：node lab/aitrade/tick-mutations.js   末行：tick反证：通过 N、失败 M
'use strict';
const Module = require('module'), fs = require('fs');
const { cases } = require('./tick.test');
const F = require('./fixtures');
const changes = [
  ['acquire 不整体写', 'tick.js', 'update({ data: store.whole(patch) })', 'update({ data: patch })'],
  ['save 不整体写', 'tick.js', 'update({ data: store.whole(Object.assign({ updatedAt: store.iso(), lease: lease }, release ? { state: \'idle\' } : {}, patch)) })', 'update({ data: Object.assign({ updatedAt: store.iso(), lease: lease }, release ? { state: \'idle\' } : {}, patch) })'],
  ['whole 变成原样返回', 'store.js', 'out[k] = v && typeof v === \'object\'', 'out[k] = false && typeof v === \'object\''],
  ['kind 抛错拖死别的 kind', 'tick.js', "out.push({ kind: k, state: 'failed', reason: 'KIND_THREW' });", 'throw e;'],
  ['kind 抛错不记日志', 'tick.js', "console.error('[aitrade] ' + k + ' kind 抛出', (e && e.code) || '', e && e.message);", ''],
];
(async () => {
  let good = 0;
  for (const [name, file, from, to] of changes) {
    const original = Module._extensions['.js']; let loaded = false, bad = 0;
    Module._extensions['.js'] = function (m, f) {
      if (f !== F.FN_DIR + file) return original(m, f);
      const s = fs.readFileSync(f, 'utf8');
      if (!s.includes(from)) throw new Error('MUTATION_TARGET_MISSING ' + name);
      loaded = true; m._compile(s.replace(from, to), f);
    };
    Object.keys(require.cache).forEach(k => { if (k.indexOf(F.FN_DIR) === 0) delete require.cache[k]; });
    try { await cases.find(c => c.id === 'M15').fn((ok, msg) => { if (!ok) { bad++; console.log('RED', name, msg.slice(0, 120)); } }); }
    catch (e) { bad++; console.log('RED', name, '抛错', String(e && e.message).slice(0, 120)); }
    finally { Module._extensions['.js'] = original; Object.keys(require.cache).forEach(k => { if (k.indexOf(F.FN_DIR) === 0) delete require.cache[k]; }); F.fresh(); }
    console.log('反证', name, '命中', loaded, '红', bad);
    if (loaded && bad > 0) good++;
  }
  console.log('tick反证：通过 ' + good + '、失败 ' + (changes.length - good));
  process.exit(good === changes.length ? 0 : 1);
})();
