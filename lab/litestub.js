// 2026-10-10 Pb 路 P084（Codex 0003 §二第 7 项）：页面降级判定统一走 miniprogram/utils/lite.js 之后，
// 自带 require 桩的旧演练用它：按演练给的机型桩跑**真的** utils/lite.js（不另抄一份判定）。
// 用法：require('./litestub')({ platform: 'android', benchmarkLevel: 50 }) → { lite() }
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'utils', 'lite.js'), 'utf8');
module.exports = function (device) {
  const m = { exports: {} };
  vm.runInNewContext(SRC, { module: m, wx: { getDeviceInfo: () => (typeof device === 'function' ? device() : device) } });
  return m.exports;
};
